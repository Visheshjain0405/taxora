import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  FolderLock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../../components/BrandLogo';

const TRUST_HIGHLIGHTS = [
  {
    icon: FolderLock,
    title: 'Private Cloud Document Vault',
    description: 'Firm-isolated client records stored securely with short-lived signed access.',
  },
  {
    icon: Sparkles,
    title: 'AI-Assisted Document Intake',
    description: 'Smart classification & client matching with mandatory CA Admin approval.',
  },
  {
    icon: ShieldCheck,
    title: 'Audit-Ready Compliance',
    description: 'Structured FY/AY organization, document requests, and full activity trails.',
  },
];

export function LoginPage() {
  const { login, setupRequired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from?.pathname || '/';
  const setupMessage = location.state?.setupSuccess || '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      await login({ email: email.trim(), password });
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Left Brand Panel (Desktop) */}
      <aside className="relative hidden w-5/12 flex-col justify-between overflow-hidden bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 p-10 text-white lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, rgba(156,176,207,0.35) 0%, transparent 50%), radial-gradient(circle at 80% 80%, rgba(72,102,155,0.35) 0%, transparent 50%)',
          }}
        />

        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20 backdrop-blur-xs">
              <svg
                viewBox="0 0 28 28"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="h-5 w-5"
                aria-hidden="true"
              >
                <path
                  d="M14 3.5L22.5 7V13.5C22.5 18.8 18.85 23.3 14 24.8C9.15 23.3 5.5 18.8 5.5 13.5V7L14 3.5Z"
                  stroke="white"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
                <path
                  d="M9.5 10.5H18.5M14 10.5V19"
                  stroke="#9cb0cf"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <circle cx="14" cy="19" r="1.2" fill="white" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-xl font-bold tracking-tight text-white">
                  Taxora
                </span>
                <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-100 ring-1 ring-white/15">
                  Practice Console
                </span>
              </div>
            </div>
          </div>

          <div className="mt-12 max-w-md">
            <p className="text-xs font-semibold uppercase tracking-widest text-blue-200">
              Built for Chartered Accountants
            </p>
            <h2 className="font-display mt-3 text-3xl font-semibold leading-tight tracking-tight text-white">
              Your Financial Documents. One Secure Place.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-blue-100/85">
              Manage client records, tax filings, document requests, and AI-assisted bulk
              intake from one unified practice workspace.
            </p>
          </div>

          <div className="mt-10 space-y-5">
            {TRUST_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3.5">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                    <Icon className="h-4 w-4 text-blue-200" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-blue-100/75">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-6 text-xs text-blue-200/80">
          <span>Firm-Isolated Workspace</span>
          <span>HTTP-Only JWT · CSRF Protected</span>
        </div>
      </aside>

      {/* Right Sign-In Form Panel */}
      <main className="flex flex-1 flex-col justify-center px-4 py-12 sm:px-6 lg:px-12 xl:px-20">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden">
            <BrandLogo showTagline />
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-8 shadow-sm sm:p-9">
            <div className="mb-7">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/80">
                <Lock className="h-3 w-3" />
                CA Firm Administrator &amp; Staff
              </div>
              <h1 className="font-display mt-3 text-2xl font-bold tracking-tight text-slate-900">
                Sign in to Admin Console
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Enter your practice credentials to access your firm&apos;s document vault.
              </p>
            </div>

            {setupMessage && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{setupMessage}</span>
              </div>
            )}

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700">
                  Work Email Address
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@yourfirm.in"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-semibold text-blue-600 transition hover:text-blue-700 hover:underline"
                  >
                    Forgot Password?
                  </Link>
                </div>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pr-10 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign In to Workspace
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            {setupRequired && (
              <div className="mt-6 border-t border-slate-100 pt-4 text-center">
                <p className="text-xs text-slate-500">
                  No administrator account configured yet.{' '}
                  <Link
                    to="/setup"
                    className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    Run initial setup
                  </Link>
                </p>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-col items-center gap-2 text-center text-xs text-slate-500">
            <p>
              Are you a client?{' '}
              <Link
                to="/client/login"
                className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
              >
                Sign in to Client Portal
              </Link>
            </p>
            <p className="text-[11px] text-slate-400">
              Protected by HTTP-only JWT sessions &amp; CSRF verification.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
