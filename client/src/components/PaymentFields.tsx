import { Banknote, Copy, Receipt, Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';
import { Input } from './ui';
import { useSettings } from '../context/SettingsContext';
import { assetUrl } from '../lib/api';
import { label, money } from '../lib/format';
import type { PaymentMethod, Settings } from '../lib/types';

export type MemberPaymentMethod = Exclude<PaymentMethod, 'ONLINE'>;

export const memberPaymentMethods: { value: MemberPaymentMethod; label: string; icon: typeof Banknote }[] = [
  { value: 'CASH', label: 'Cash at front desk', icon: Banknote },
  { value: 'GCASH', label: 'GCash', icon: Smartphone },
  { value: 'MAYA', label: 'Maya', icon: Smartphone },
  { value: 'BANK_TRANSFER', label: 'Bank transfer', icon: Receipt },
];

/** The gym's receiving account for a method, as set in Admin → Website Content. */
export const accountFor = (s: Settings, method: MemberPaymentMethod) => {
  if (method === 'GCASH') return { provider: 'GCash', name: s.gcashName, number: s.gcashNumber, qr: s.gcashQr };
  if (method === 'MAYA') return { provider: 'Maya', name: s.mayaName, number: s.mayaNumber, qr: s.mayaQr };
  if (method === 'BANK_TRANSFER') return { provider: s.bankName || 'Bank', name: s.bankAccountName, number: s.bankAccountNumber, qr: s.bankQr };
  return null;
};

const copy = (text: string) =>
  navigator.clipboard
    .writeText(text.replace(/\s/g, ''))
    .then(() => toast.success('Account number copied'))
    .catch(() => undefined);

interface Props {
  amount: number | string;
  method: MemberPaymentMethod;
  onMethod: (m: MemberPaymentMethod) => void;
  reference: string;
  onReference: (v: string) => void;
  /** What happens after paying cash at the desk, e.g. "staff will activate it immediately". */
  cashNote: string;
  /** What staff do once an online payment is verified, e.g. "activate your plan". */
  verifyNote: string;
}

/** Payment method picker plus, for e-wallets and bank transfer, the gym's QR code, account details and a reference field. */
export function PaymentFields({ amount, method, onMethod, reference, onReference, cashNote, verifyNote }: Props) {
  const { settings } = useSettings();
  const account = accountFor(settings, method);
  const qr = assetUrl(account?.qr);

  return (
    <>
      <fieldset>
        <legend className="label">Payment method</legend>
        <div className="grid grid-cols-2 gap-2">
          {memberPaymentMethods.map((m) => (
            <label
              key={m.value}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-3 text-sm transition-colors ${method === m.value ? 'border-brand bg-brand-soft text-fg' : 'border-line text-muted hover:border-fg/30'}`}
            >
              <input type="radio" name="method" value={m.value} checked={method === m.value} onChange={() => onMethod(m.value)} className="sr-only" />
              <m.icon className={`h-4 w-4 ${method === m.value ? 'text-brand-deep' : ''}`} /> {m.label}
            </label>
          ))}
        </div>
      </fieldset>

      {!account ? (
        <p className="rounded-lg bg-paper-3 p-3 text-sm text-fg/80">
          Pay {money(amount)} at the front desk and {cashNote}.
        </p>
      ) : (
        <>
          <div className="rounded-lg border border-line bg-paper-2 p-4">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              {qr ? (
                <a href={qr} target="_blank" rel="noreferrer" className="shrink-0" title="Open QR code full size">
                  <img src={qr} alt={`${account.provider} QR code for ${account.name || settings.gymName}`} className="h-44 w-auto rounded-md border border-line bg-white" />
                </a>
              ) : null}
              <div className="min-w-0 flex-1 space-y-2 text-sm">
                <p className="text-fg/80">
                  {qr ? 'Scan the QR code or send' : 'Send'} <strong className="text-brand-deep">{money(amount)}</strong> via {label(method)} to:
                </p>
                {account.number ? (
                  <dl className="space-y-1">
                    <div>
                      <dt className="text-xs tracking-wider text-muted uppercase">{account.provider}</dt>
                      <dd className="font-semibold">{account.name || settings.gymName}</dd>
                    </div>
                    <div className="flex items-center gap-2">
                      <dd className="font-display text-xl font-bold tracking-wide">{account.number}</dd>
                      <button type="button" onClick={() => copy(account.number!)} className="rounded p-1 text-muted hover:bg-fg/5 hover:text-fg" aria-label="Copy account number">
                        <Copy className="h-4 w-4" />
                      </button>
                    </div>
                  </dl>
                ) : (
                  <p className="font-semibold">{settings.phone ? `${settings.phone} (${settings.gymName})` : 'the account posted at the front desk'}</p>
                )}
                <p className="text-muted">Then enter the reference number from your receipt. Staff will verify it and {verifyNote}.</p>
              </div>
            </div>
          </div>
          <Input label="Reference number *" value={reference} onChange={(e) => onReference(e.target.value)} placeholder="e.g. 1234 567 890" autoComplete="off" />
        </>
      )}
    </>
  );
}
