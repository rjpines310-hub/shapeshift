import { Router } from 'express';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import prisma from '../config/database';
import { h, parse, notFound, conflict, badRequest } from '../lib/http';
import { authenticate, requireMember } from '../middleware/auth';
import { bookClass, cancelBooking, currentMembership, requireActiveMembership, assertTrainerFree, notify, fullName, audit } from '../lib/domain';
import { fitnessRouter } from './fitness';
import { trainerInclude } from './public';
import { assertReferenceUnused, notifyStaffOfPayment, paymentFields, paymentInclude, referenceError, requireReference, sessionPrice, voidPendingSessionPayments } from '../lib/payments';

const router = Router();
router.use(authenticate, requireMember);

const mp = (req: Express.Request) => req.user!.memberProfileId!;

router.get(
  '/overview',
  h(async (req, res) => {
    const id = mp(req);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const [membership, pending, bookings, sessions, visitsThisMonth, lastVisit, activePlan, goals] = await Promise.all([
      currentMembership(id),
      prisma.membership.findFirst({ where: { memberProfileId: id, status: 'PENDING' }, include: { membershipPlan: true, payments: true } }),
      prisma.classBooking.findMany({
        where: { memberProfileId: id, status: { in: ['BOOKED', 'WAITLISTED'] }, class: { schedule: { gte: now } } },
        include: { class: { include: { trainer: { include: trainerInclude } } } },
        orderBy: { class: { schedule: 'asc' } },
        take: 5,
      }),
      prisma.trainingSession.findMany({
        where: { memberProfileId: id, status: 'SCHEDULED', schedule: { gte: now } },
        include: { trainer: { include: trainerInclude } },
        orderBy: { schedule: 'asc' },
        take: 5,
      }),
      prisma.attendance.count({ where: { memberProfileId: id, checkInTime: { gte: monthStart } } }),
      prisma.attendance.findFirst({ where: { memberProfileId: id }, orderBy: { checkInTime: 'desc' } }),
      prisma.workoutPlan.findFirst({ where: { memberProfileId: id, isActive: true }, include: { exercises: { orderBy: { order: 'asc' } } }, orderBy: { updatedAt: 'desc' } }),
      prisma.fitnessGoal.findMany({ where: { memberProfileId: id, status: 'ACTIVE' }, take: 3, orderBy: { createdAt: 'desc' } }),
    ]);
    res.json({ membership, pending, bookings, sessions, visitsThisMonth, lastVisit, activePlan, goals });
  }),
);

// ---------- memberships & payments ----------

router.get(
  '/memberships',
  h(async (req, res) => {
    res.json(
      await prisma.membership.findMany({
        where: { memberProfileId: mp(req) },
        include: { membershipPlan: true, payments: { orderBy: { createdAt: 'desc' } } },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }),
);

const purchaseSchema = z.object({ planId: z.string().uuid('Choose a plan'), ...paymentFields }).refine(requireReference, referenceError);

router.post(
  '/memberships/purchase',
  h(async (req, res) => {
    const { planId, method, reference } = parse(purchaseSchema, req.body);
    const id = mp(req);
    const plan = await prisma.membershipPlan.findFirst({ where: { id: planId, isActive: true } });
    if (!plan) throw notFound('This plan is no longer available');
    const pending = await prisma.membership.count({ where: { memberProfileId: id, status: 'PENDING' } });
    if (pending) throw conflict('You already have a purchase awaiting payment confirmation. Cancel it first to choose a different plan.');
    await assertReferenceUnused(reference);
    const renewal = !!(await currentMembership(id));
    const now = new Date();
    const membership = await prisma.membership.create({
      data: {
        memberProfileId: id,
        membershipPlanId: plan.id,
        status: 'PENDING',
        startDate: now,
        endDate: now, // set when the payment is confirmed
        payments: {
          create: {
            amount: plan.price,
            method,
            status: 'PENDING',
            transactionId: reference || null,
            notes: `${renewal ? 'Renewal' : 'Purchase'} via member portal`,
          },
        },
      },
      include: { membershipPlan: true, payments: true },
    });
    const me = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    await notifyStaffOfPayment(`${fullName(me)} — ${plan.name} via ${method.replace('_', ' ')}`);
    await audit(req.user!.id, 'membership.purchase', { plan: plan.name, method, renewal }, req.ip);
    res.status(201).json(membership);
  }),
);

router.post(
  '/memberships/:id/cancel',
  h(async (req, res) => {
    const m = await prisma.membership.findFirst({ where: { id: req.params.id, memberProfileId: mp(req) } });
    if (!m) throw notFound('Membership not found');
    if (m.status !== 'PENDING') throw badRequest('Only purchases awaiting payment can be cancelled here. Contact the front desk for active memberships.');
    await prisma.$transaction([
      prisma.membership.update({ where: { id: m.id }, data: { status: 'CANCELLED' } }),
      prisma.payment.updateMany({ where: { membershipId: m.id, status: 'PENDING' }, data: { status: 'FAILED', notes: 'Cancelled by member' } }),
    ]);
    res.json({ ok: true });
  }),
);

router.get(
  '/payments',
  h(async (req, res) => {
    res.json(
      await prisma.payment.findMany({
        where: { OR: [{ membership: { memberProfileId: mp(req) } }, { trainingSession: { memberProfileId: mp(req) } }] },
        include: paymentInclude,
        orderBy: { createdAt: 'desc' },
      }),
    );
  }),
);

// ---------- classes ----------

router.get(
  '/bookings',
  h(async (req, res) => {
    res.json(
      await prisma.classBooking.findMany({
        where: { memberProfileId: mp(req) },
        include: { class: { include: { trainer: { include: trainerInclude } } } },
        orderBy: { class: { schedule: 'desc' } },
        take: 100,
      }),
    );
  }),
);

router.post(
  '/classes/:id/book',
  h(async (req, res) => {
    res.status(201).json(await bookClass(req.params.id, mp(req)));
  }),
);

router.post(
  '/bookings/:id/cancel',
  h(async (req, res) => {
    res.json(await cancelBooking(req.params.id, { memberProfileId: mp(req) }));
  }),
);

// ---------- personal training ----------

router.get(
  '/sessions',
  h(async (req, res) => {
    res.json(
      await prisma.trainingSession.findMany({
        where: { memberProfileId: mp(req) },
        include: { trainer: { include: trainerInclude }, payments: { orderBy: { createdAt: 'desc' } } },
        orderBy: { schedule: 'desc' },
      }),
    );
  }),
);

router.post(
  '/sessions',
  h(async (req, res) => {
    const data = parse(
      z.object({
        trainerId: z.string().uuid('Choose a trainer'),
        schedule: z.coerce.date().refine((d) => d > new Date(), 'Choose a future date and time'),
        duration: z.coerce.number().int().refine((n) => [30, 45, 60, 90].includes(n), 'Choose a valid duration'),
        notes: z.string().trim().max(1000).optional(),
        // Only needed when the trainer charges for sessions.
        method: paymentFields.method.optional(),
        reference: paymentFields.reference,
      }),
      req.body,
    );
    const { method, reference, ...booking } = data;
    const id = mp(req);
    await requireActiveMembership(id);
    const trainer = await prisma.trainer.findFirst({ where: { id: data.trainerId, isActive: true }, include: trainerInclude });
    if (!trainer) throw notFound('Trainer not found');
    const hour = data.schedule.getHours();
    if (hour < 5 || hour >= 22) throw badRequest('Sessions can be booked between 5:00 AM and 10:00 PM');
    await assertTrainerFree(trainer.id, data.schedule, data.duration);
    const price = sessionPrice(trainer.sessionRate, data.duration);
    if (price > 0) {
      if (!method) throw badRequest('Choose how you will pay for this session');
      if (!requireReference({ method, reference })) throw badRequest(referenceError.message);
      await assertReferenceUnused(reference);
    }
    const session = await prisma.trainingSession.create({
      data: {
        ...booking,
        memberProfileId: id,
        price,
        ...(price > 0 && method
          ? { payments: { create: { amount: price, method, status: 'PENDING', transactionId: reference || null, notes: 'PT session booked via member portal' } } }
          : {}),
      },
      include: { trainer: { include: trainerInclude }, payments: true },
    });
    const me = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    if (price > 0 && method) await notifyStaffOfPayment(`${fullName(me)} — ${data.duration}-min PT session with ${fullName(trainer.staffProfile.user)} via ${method.replace('_', ' ')}`);
    await notify(trainer.staffProfile.user.id, 'New PT session booked', `${fullName(me)} booked a ${data.duration}-min session on ${data.schedule.toLocaleString()}.`, 'SESSION');
    await notify(req.user!.id, 'Session booked', `Your session with ${fullName(trainer.staffProfile.user)} is set for ${data.schedule.toLocaleString()}.`, 'SESSION');
    res.status(201).json(session);
  }),
);

router.post(
  '/sessions/:id/cancel',
  h(async (req, res) => {
    const s = await prisma.trainingSession.findFirst({ where: { id: req.params.id, memberProfileId: mp(req) }, include: { trainer: { include: trainerInclude } } });
    if (!s) throw notFound('Session not found');
    if (s.status !== 'SCHEDULED') throw badRequest('This session can no longer be cancelled');
    if (s.schedule < new Date()) throw badRequest('Past sessions cannot be cancelled');
    const [updated] = await prisma.$transaction([
      prisma.trainingSession.update({ where: { id: s.id }, data: { status: 'CANCELLED' } }),
      voidPendingSessionPayments(s.id, 'Session cancelled by member'),
    ]);
    const me = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    if (await prisma.payment.count({ where: { trainingSessionId: s.id, status: 'PAID' } })) {
      await notifyStaffOfPayment(`${fullName(me)} cancelled a paid PT session on ${s.schedule.toLocaleString()} — review it for a refund.`, 'Paid session cancelled');
    }
    await notify(s.trainer.staffProfile.user.id, 'PT session cancelled', `${fullName(me)} cancelled the session on ${s.schedule.toLocaleString()}.`, 'SESSION');
    res.json(updated);
  }),
);

// ---------- attendance & QR ----------

router.get(
  '/attendance',
  h(async (req, res) => {
    res.json(await prisma.attendance.findMany({ where: { memberProfileId: mp(req) }, orderBy: { checkInTime: 'desc' }, take: 100 }));
  }),
);

router.get(
  '/qr',
  h(async (req, res) => {
    const p = await prisma.memberProfile.findUniqueOrThrow({ where: { id: mp(req) } });
    res.json({ qrToken: p.qrToken, membership: await currentMembership(p.id) });
  }),
);

router.post(
  '/qr/regenerate',
  h(async (req, res) => {
    const p = await prisma.memberProfile.update({ where: { id: mp(req) }, data: { qrToken: randomUUID() } });
    await audit(req.user!.id, 'member.qr_regenerate', undefined, req.ip);
    res.json({ qrToken: p.qrToken });
  }),
);

router.use(
  '/',
  fitnessRouter(async (req) => req.user!.memberProfileId!),
);

export default router;
