import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import AuthShell from '../components/AuthShell';
import { Button, Input } from '../components/ui';
import { homeFor, useAuth } from '../context/AuthContext';
import { errorMessage } from '../lib/api';
import type { Me } from '../lib/types';

/** Only follow `next` if it points inside the area this user may access. */
export const safeNext = (next: string | null, user: Me) => {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return homeFor(user);
  if (next.startsWith('/admin') && user.role === 'MEMBER') return homeFor(user);
  if (next.startsWith('/member') && user.role !== 'MEMBER') return homeFor(user);
  return next;
};

const Login = () => {
  const { user, login, loading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && user) return <Navigate to={safeNext(params.get('next'), user)} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter your email and password');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const me = await login(email.trim(), password);
      toast.success(`Welcome back, ${me.firstName}!`);
      navigate(safeNext(params.get('next'), me), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle={
        <>
          New to ShapeShift?{' '}
          <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(params.get('next')!)}` : ''}`} className="font-semibold text-brand-deep hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && (
          <div className="anim-scale-in rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-700" role="alert">
            {error}
          </div>
        )}
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        <div className="relative">
          <Input label="Password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-9 right-3 text-muted hover:text-fg" aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>
        <Button type="submit" loading={busy} size="lg" className="btn-shine w-full">
          <LogIn className="h-5 w-5" /> Log in
        </Button>
        <p className="text-center text-sm text-muted">Forgot your password? Ask the front desk to reset it for you.</p>
      </form>
    </AuthShell>
  );
};

export default Login;
