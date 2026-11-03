import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import prisma from '../config/database';
import { conflict } from './http';
import { notify } from './domain';

export const memberPaymentMethods = ['CASH', 'GCASH', 'MAYA', 'BANK_TRANSFER'] as const;

/** Method + reference fields for a member paying online; cash is settled at the front desk. */
export const paymentFields = {
  method: z.enum(memberPaymentMethods),
  reference: z.string().trim().max(100).optional(),
};

export const requireReference = (d: { method: string; reference?: string }) => d.method === 'CASH' || !!(d.reference && d.reference.length >= 4);
export const referenceError = { message: 'Enter the reference number from your payment', path: ['reference'] };

/** Price of a PT session: the trainer's 60-minute rate, prorated by duration and rounded to centavos. */
export const sessionPrice = (rate: Prisma.Decimal | number, minutes: number) => Math.round(((Number(rate) * minutes) / 60) * 100) / 100;

export const assertReferenceUnused = async (reference?: string | null) => {
  if (reference && (await prisma.payment.findUnique({ where: { transactionId: reference } }))) throw conflict('This reference number has already been used');
};

/** Tell admins and the front desk about a payment that needs them (by default: one waiting to be verified). */
export const notifyStaffOfPayment = async (summary: string, title = 'Payment awaiting verification') => {
  const staff = await prisma.user.findMany({ where: { role: { in: ['ADMIN', 'RECEPTIONIST'] }, status: 'ACTIVE' }, select: { id: true } });
  await Promise.all(staff.map((s) => notify(s.id, title, summary, 'PAYMENT')));
};

/** Cancelling a session voids any payment still waiting for verification. Paid ones stay for staff to refund. */
export const voidPendingSessionPayments = (trainingSessionId: string, note: string, db: Prisma.TransactionClient = prisma) =>
  db.payment.updateMany({ where: { trainingSessionId, status: 'PENDING' }, data: { status: 'FAILED', notes: note } });

/** Includes that let any payment row say what it was for. */
export const paymentInclude = {
  membership: { include: { membershipPlan: true } },
  trainingSession: { include: { trainer: { include: { staffProfile: { include: { user: { select: { firstName: true, lastName: true } } } } } } } },
} satisfies Prisma.PaymentInclude;

/** Short description of a payment, e.g. "Monthly membership" or "60-min PT session". */
export const paymentFor = (p: { membership?: { membershipPlan: { name: string } } | null; trainingSession?: { duration: number } | null }) =>
  p.membership ? `${p.membership.membershipPlan.name} membership` : p.trainingSession ? `${p.trainingSession.duration}-min PT session` : 'Payment';
