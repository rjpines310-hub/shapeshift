import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ExternalLink, ImageUp, Save, Trash2 } from 'lucide-react';
import Logo from '../../components/Logo';
import { Button, ErrorState, Input, PageHeader, PageLoader, Textarea } from '../../components/ui';
import { useSettings } from '../../context/SettingsContext';
import { api, assetUrl, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import type { Settings } from '../../lib/types';

const fields = [
  'gymName', 'tagline', 'heroTitle', 'heroHighlight', 'heroSubtitle', 'about', 'address', 'phone', 'email', 'openingHours', 'facebookUrl', 'instagramUrl',
  'gcashName', 'gcashNumber', 'mayaName', 'mayaNumber', 'bankName', 'bankAccountName', 'bankAccountNumber',
] as const;
type Form = Record<(typeof fields)[number], string>;

type QrKind = 'gcash' | 'maya' | 'bank';
const qrKey = { gcash: 'gcashQr', maya: 'mayaQr', bank: 'bankQr' } as const;

/** Preview of one account's checkout QR code, with upload/replace and remove. Saves immediately, without touching unsaved text edits. */
function QrUpload({ kind, title, url, onChanged }: { kind: QrKind; title: string; url?: string | null; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState(url);
  const send = async (file: File | null) => {
    if (file && file.size > 3 * 1024 * 1024) return toast.error('Image must be under 3 MB');
    setBusy(true);
    try {
      const fd = new FormData();
      if (file) fd.append('image', file);
      const { data } = await api.post<Settings>(`/admin/settings/qr/${kind}`, fd);
      setCurrent(data[qrKey[kind]]);
      toast.success(file ? `${title} QR code updated` : `${title} QR code removed`);
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const src = assetUrl(current);
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-24 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-white">
        {src ? <img src={src} alt={`${title} QR code`} className="h-full w-full object-contain" /> : <span className="px-1 text-center text-xs text-muted">No QR</span>}
      </div>
      <div className="flex flex-col gap-1.5">
        <label className={`btn btn-dark btn-sm cursor-pointer ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          <ImageUp className="h-4 w-4" /> {src ? 'Replace QR' : 'Upload QR'}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => (void send(e.target.files?.[0] ?? null), (e.target.value = ''))} />
        </label>
        {src && (
          <button type="button" onClick={() => void send(null)} disabled={busy} className="btn btn-ghost btn-sm">
            <Trash2 className="h-4 w-4" /> Remove
          </button>
        )}
      </div>
    </div>
  );
}

export default function Content() {
  const { reload: reloadPublic } = useSettings();
  const { data, loading, error, reload } = useApi<Settings>('/admin/settings');
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) setForm(Object.fromEntries(fields.map((f) => [f, data[f] ?? ''])) as Form);
  }, [data]);

  if (loading || (!form && !error)) return <PageLoader />;
  if (error || !form) return <ErrorState message={error ?? 'Could not load settings'} onRetry={reload} />;

  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm((f) => f && { ...f, [k]: e.target.value });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.gymName.trim()) return toast.error('Gym name is required');
    setBusy(true);
    try {
      await api.put('/admin/settings', form);
      await reloadPublic();
      toast.success('Website updated');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save}>
      <PageHeader
        title="Website Content"
        subtitle="Text and contact details shown across the public website."
        actions={
          <>
            <Link to="/" target="_blank" className="btn btn-dark">
              <ExternalLink className="h-4 w-4" /> View site
            </Link>
            <Button type="submit" loading={busy}>
              <Save className="h-4 w-4" /> Publish changes
            </Button>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <section className="card space-y-4 p-6">
            <h2 className="text-2xl font-extrabold uppercase italic">Homepage hero</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Headline (line 1)" value={form.heroTitle} onChange={set('heroTitle')} placeholder="SHIFT YOUR" maxLength={60} />
              <Input label="Headline (line 2, orange)" value={form.heroHighlight} onChange={set('heroHighlight')} placeholder="SHAPE." maxLength={40} />
            </div>
            <Textarea label="Subheading" value={form.heroSubtitle} onChange={set('heroSubtitle')} rows={2} maxLength={300} />
            <Input label="Tagline" value={form.tagline} onChange={set('tagline')} hint="Shown above the hero headline and in the footer" maxLength={150} />
          </section>
          <section className="card space-y-4 p-6">
            <h2 className="text-2xl font-extrabold uppercase italic">About page</h2>
            <Input label="Gym name" value={form.gymName} onChange={set('gymName')} />
            <Textarea label="Our story" value={form.about} onChange={set('about')} rows={7} hint="Separate paragraphs with a blank line" />
          </section>
        </div>
        <div className="space-y-6">
          <section className="card space-y-4 p-6">
            <h2 className="text-2xl font-extrabold uppercase italic">Contact & hours</h2>
            <Textarea label="Address" value={form.address} onChange={set('address')} rows={2} />
            <Input label="Phone" value={form.phone} onChange={set('phone')} hint="Also shown to members as the GCash/Maya number" />
            <Input label="Email" type="email" value={form.email} onChange={set('email')} />
            <Textarea label="Opening hours (one line per row)" value={form.openingHours} onChange={set('openingHours')} rows={3} />
          </section>
          <section className="card space-y-5 p-6">
            <div>
              <h2 className="text-2xl font-extrabold uppercase italic">Payment accounts</h2>
              <p className="text-sm text-muted">Shown with the QR code when a member pays for a plan or PT session by e-wallet or bank transfer. QR changes save right away.</p>
            </div>
            {(
              [
                { kind: 'gcash', title: 'GCash', name: 'gcashName', number: 'gcashNumber' },
                { kind: 'maya', title: 'Maya', name: 'mayaName', number: 'mayaNumber' },
                { kind: 'bank', title: 'Bank transfer', name: 'bankAccountName', number: 'bankAccountNumber' },
              ] as const
            ).map((a) => (
              <div key={a.kind} className="grid gap-4 border-t border-line pt-4 first-of-type:border-0 first-of-type:pt-0 md:grid-cols-[1fr_auto]">
                <div className="grid gap-3 sm:grid-cols-2">
                  <p className="font-display text-lg font-bold uppercase sm:col-span-2">{a.title}</p>
                  {a.kind === 'bank' && <Input label="Bank" value={form.bankName} onChange={set('bankName')} placeholder="e.g. BDO" className="sm:col-span-2" />}
                  <Input label="Account name" value={form[a.name]} onChange={set(a.name)} placeholder={form.gymName} />
                  <Input label={a.kind === 'bank' ? 'Account number' : 'Mobile number'} value={form[a.number]} onChange={set(a.number)} placeholder={a.kind === 'bank' ? '0012 3456 7890' : '0917 123 4567'} />
                </div>
                <QrUpload kind={a.kind} title={a.title} url={data?.[qrKey[a.kind]]} onChanged={() => void reloadPublic()} />
              </div>
            ))}
          </section>
          <section className="card space-y-4 p-6">
            <h2 className="text-2xl font-extrabold uppercase italic">Social links</h2>
            <Input label="Facebook URL" value={form.facebookUrl} onChange={set('facebookUrl')} placeholder="https://facebook.com/…" />
            <Input label="Instagram URL" value={form.instagramUrl} onChange={set('instagramUrl')} placeholder="https://instagram.com/…" />
          </section>
          <section className="card p-6">
            <h2 className="mb-3 text-2xl font-extrabold uppercase italic">Brand</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center justify-center rounded-lg border border-line bg-paper p-4">
                <Logo className="h-14" />
              </div>
              <div className="flex items-center justify-center rounded-lg bg-ink p-4">
                <Logo on="dark" className="h-14" />
              </div>
            </div>
            <p className="mt-2 text-xs text-muted">The ShapeShift logo is applied automatically across the site, portals and favicon.</p>
          </section>
        </div>
      </div>
    </form>
  );
}
