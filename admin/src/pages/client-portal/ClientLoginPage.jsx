import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Clock, FileText, Lock, Mail } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  AUTH_BUTTON_CLASS,
  AuthAlert,
  AuthHeading,
  AuthInput,
  AuthPasswordInput,
  AuthSplitLayout,
  PreviewCard,
  PreviewRow,
} from '../../components/auth/AuthSplitLayout';

const REQUEST_ROWS = [
  { name: 'Form 16 from employer', done: true },
  { name: 'Bank statement · FY 2024-25', done: true },
  { name: 'Rent receipts', done: false },
  { name: 'Investment proofs (80C)', done: false },
];

function ClientPreview() {
  return (
    <PreviewCard subtitle="Requested by your CA" title="ITR filing · AY 2025-26" badge="2 of 4 uploaded">
      {REQUEST_ROWS.map((row, i) => (
        <PreviewRow key={row.name} index={i}>
          <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" strokeWidth={1.75} />
          <span className="min-w-0 flex-1 truncate text-slate-200">{row.name}</span>
          {row.done ? (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-400/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
              <Check className="h-3 w-3" strokeWidth={2.5} />
              Uploaded
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
              <Clock className="h-3 w-3" strokeWidth={2.25} />
              Pending
            </span>
          )}
        </PreviewRow>
      ))}
    </PreviewCard>
  );
}

export function ClientLoginPage() {
  const { clientLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const activatedMsg = location.state?.activatedMessage || '';
  const from = location.state?.from?.pathname || '/client/portal';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await clientLogin({ email: email.trim(), password });
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      tag="Client portal"
      eyebrow="For clients of your CA"
      headline="Share documents with your CA, securely."
      points={[
        'See exactly which documents your CA needs',
        'Upload straight against each request',
        'View your shared files anytime',
      ]}
      preview={<ClientPreview />}
      footer={['Private to you and your CA firm', 'Expiring secure links']}
      switchLink={{ prompt: 'CA firm staff?', label: 'Firm sign-in', to: '/login' }}
    >
      <AuthHeading title="Sign in to your portal" subtitle="Use the email your CA firm invited you with." />

      {activatedMsg && <AuthAlert tone="success">{activatedMsg}</AuthAlert>}
      {error && <AuthAlert>{error}</AuthAlert>}

      <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
        <AuthInput
          id="client-email"
          label="Email"
          icon={Mail}
          type="email"
          autoComplete="email"
          autoFocus
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
        <AuthPasswordInput
          id="client-password"
          label="Password"
          icon={Lock}
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          aside={
            <Link
              to="/forgot-password?portal=client"
              className="text-sm font-medium text-blue-700 hover:text-blue-900 hover:underline"
            >
              Forgot password?
            </Link>
          }
        />
        <button type="submit" disabled={submitting} className={AUTH_BUTTON_CLASS}>
          {submitting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              Signing in…
            </>
          ) : (
            <>
              Sign in
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </form>

      <p className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-500">
        Don&apos;t have an account? Ask your CA firm to send you an invitation.
      </p>
    </AuthSplitLayout>
  );
}
