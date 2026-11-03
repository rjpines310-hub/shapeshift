import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CalendarPlus, UserCheck } from 'lucide-react';
import MemberPicker, { type PickedMember } from '../../components/MemberPicker';
import { Avatar, Badge, Button, EmptyState, ErrorState, Input, Modal, PageHeader, Select, SkeletonRows, Tabs, Textarea, Toggle } from '../../components/ui';
import { confirmAction } from '../../components/confirm';
import { useAuth } from '../../context/AuthContext';
import { api, errorMessage } from '../../lib/api';
import { useApi, useAction } from '../../lib/useApi';
import { dateTime, fullName, money, sessionPrice, toLocalInput } from '../../lib/format';
import type { Trainer, TrainingSession } from '../../lib/types';
import { paymentMethods } from './Members';

function NewSession({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { user } = useAuth();
  const myTrainerId = user?.staffProfile?.trainer?.id;
  const trainers = useApi<Trainer[]>(myTrainerId && user?.role === 'TRAINER' ? null : '/admin/trainers');
  const def = new Date(Date.now() + 86400000);
  def.setHours(9, 0, 0, 0);
  const [member, setMember] = useState<PickedMember | null>(null);
  const [form, setForm] = useState({ trainerId: user?.role === 'TRAINER' ? (myTrainerId ?? '') : '', schedule: toLocalInput(def), duration: '60', notes: '' });
  const [pay, setPay] = useState({ method: 'CASH', reference: '', markPaid: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const isTrainerUser = user?.role === 'TRAINER';
  // Trainers don't load the trainer list, so the price (and payment entry) is only shown to the front desk.
  const trainer = (trainers.data ?? []).find((t) => t.id === form.trainerId);
  const price = trainer ? sessionPrice(trainer.sessionRate, Number(form.duration)) : 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!member) return setError('Choose a member');
    if (!form.trainerId) return setError('Choose a trainer');
    const when = new Date(form.schedule);
    if (when <= new Date()) return setError('Choose a future date and time');
    if (price > 0 && pay.method !== 'CASH' && pay.markPaid && pay.reference.trim().length < 4) return setError('Enter the payment reference number');
    setBusy(true);
    setError('');
    try {
      const payment = price > 0 ? { method: pay.method, reference: pay.reference.trim() || undefined, markPaid: pay.markPaid } : {};
      await api.post('/admin/sessions', { ...form, memberProfileId: member.id, schedule: when.toISOString(), ...payment });
      toast.success(price > 0 && !pay.markPaid ? 'Session scheduled — payment is pending' : 'Session scheduled — the member was notified');
      onSaved();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Schedule PT session"
      footer={
        <>
          <Button variant="dark" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="session-form" loading={busy}>
            Schedule
          </Button>
        </>
      }
    >
      <form id="session-form" onSubmit={submit} className="space-y-4">
        {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <MemberPicker value={member} onChange={setMember} autoFocus />
        {user?.role !== 'TRAINER' && (
          <Select label="Trainer" value={form.trainerId} onChange={set('trainerId')}>
            <option value="">Choose trainer…</option>
            {(trainers.data ?? [])
              .filter((t) => t.isActive)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {fullName(t.staffProfile?.user)}
                </option>
              ))}
          </Select>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Input label="Date & time" type="datetime-local" value={form.schedule} onChange={set('schedule')} />
          <Select label="Duration" value={form.duration} onChange={set('duration')}>
            {[30, 45, 60, 90, 120].map((d) => (
              <option key={d} value={d}>
                {d} min
              </option>
            ))}
          </Select>
        </div>
        <Textarea label="Notes" value={form.notes} onChange={set('notes')} />
        {isTrainerUser ? (
          <p className="text-xs text-muted">If you charge for sessions, the member pays at the front desk and staff record it under Payments.</p>
        ) : price > 0 ? (
          <div className="space-y-3 rounded-lg border border-brand/40 bg-brand-soft p-4">
            <div className="flex items-center justify-between">
              <p className="font-display text-lg font-bold uppercase">Session price</p>
              <p className="font-display text-2xl font-extrabold text-brand-deep">{money(price)}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Select label="Payment method" value={pay.method} onChange={(e) => setPay((p) => ({ ...p, method: e.target.value }))}>
                {paymentMethods
                  .filter(([v]) => v !== 'ONLINE')
                  .map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
              </Select>
              {pay.method !== 'CASH' && <Input label="Reference number" value={pay.reference} onChange={(e) => setPay((p) => ({ ...p, reference: e.target.value }))} autoComplete="off" />}
            </div>
            <Toggle checked={pay.markPaid} onChange={(v) => setPay((p) => ({ ...p, markPaid: v }))} label="Payment received now" />
            {!pay.markPaid && <p className="text-xs text-muted">The payment stays pending until it is confirmed under Payments.</p>}
          </div>
        ) : (
          trainer && <p className="text-xs text-muted">This trainer's sessions are free.</p>
        )}
      </form>
    </Modal>
  );
}

export default function Sessions() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'upcoming' | 'all'>('upcoming');
  const { data, loading, error, reload } = useApi<TrainingSession[]>(`/admin/sessions${tab === 'upcoming' ? '?upcoming=true&status=SCHEDULED' : ''}`);
  const [creating, setCreating] = useState(false);
  const { busy, run } = useAction();

  const update = (s: TrainingSession, status: TrainingSession['status']) =>
    run(s.id, async () => {
      if (status === 'CANCELLED' && !(await confirmAction({ title: 'Cancel session?', text: `The member will be notified.`, confirmText: 'Cancel session', danger: true }))) return;
      try {
        await api.patch(`/admin/sessions/${s.id}`, { status });
        toast.success('Session updated');
        void reload();
      } catch (err) {
        toast.error(errorMessage(err));
      }
    });

  return (
    <div>
      <PageHeader
        title="PT Sessions"
        subtitle={user?.role === 'TRAINER' ? 'Your one-on-one clients.' : 'All personal training sessions.'}
        actions={
          <Button onClick={() => setCreating(true)}>
            <CalendarPlus className="h-4 w-4" /> Schedule session
          </Button>
        }
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'upcoming', label: 'Upcoming' },
          { value: 'all', label: 'All sessions' },
        ]}
      />
      {loading && <SkeletonRows rows={5} />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.length && <EmptyState icon={UserCheck} title="No sessions">Sessions booked by members or staff appear here.</EmptyState>}
      {data && !!data.length && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Member</th>
                {user?.role !== 'TRAINER' && <th>Trainer</th>}
                <th>Notes</th>
                <th>Payment</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.map((s) => (
                <tr key={s.id}>
                  <td className="whitespace-nowrap">
                    {dateTime(s.schedule)}
                    <p className="text-xs text-muted">{s.duration} min</p>
                  </td>
                  <td>
                    <Link to={`/admin/members/${s.memberProfileId}`} className="flex items-center gap-2 hover:text-brand-deep">
                      <Avatar user={s.memberProfile?.user} size="h-8 w-8" />
                      <span className="whitespace-nowrap">{fullName(s.memberProfile?.user)}</span>
                    </Link>
                  </td>
                  {user?.role !== 'TRAINER' && <td className="whitespace-nowrap">{fullName(s.trainer.staffProfile.user)}</td>}
                  <td className="max-w-56 truncate text-muted" title={s.notes ?? ''}>
                    {s.notes || '—'}
                  </td>
                  <td className="whitespace-nowrap">
                    {Number(s.price) > 0 ? (
                      <>
                        <p className="font-semibold">{money(s.price)}</p>
                        {s.payments?.[0] && <Badge status={s.payments[0].status} />}
                      </>
                    ) : (
                      <span className="text-muted">Free</span>
                    )}
                  </td>
                  <td>
                    <Badge status={s.status} />
                  </td>
                  <td className="text-right whitespace-nowrap">
                    {s.status === 'SCHEDULED' && (
                      <div className="flex justify-end gap-1">
                        <Button size="sm" loading={busy === s.id} onClick={() => update(s, 'COMPLETED')}>
                          Done
                        </Button>
                        <Button size="sm" variant="dark" disabled={busy === s.id} onClick={() => update(s, 'NO_SHOW')}>
                          No-show
                        </Button>
                        <Button size="sm" variant="ghost" disabled={busy === s.id} onClick={() => update(s, 'CANCELLED')}>
                          Cancel
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && <NewSession onClose={() => setCreating(false)} onSaved={reload} />}
    </div>
  );
}
