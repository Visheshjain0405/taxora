import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { authService } from '../../services/authService';
import { BrandLogo } from '../../components/BrandLogo';

function getPasswordStrength(password) {
  if (!password) return { label: '', color: 'bg-slate-200', width: 'w-0' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { label: 'Weak', color: 'bg-rose-500', width: 'w-1/4' };
  if (score === 2) return { label: 'Fair', color: 'bg-amber-500', width: 'w-2/4' };
  if (score === 3) return { label: 'Good', color: 'bg-blue-500', width: 'w-3/4' };
  return { label: 'Strong', color: 'bg-emerald-500', width: 'w-full' };
}

export function AdminActivatePage() {
  const { token } = useParams();
  const navigate = useNavigate();

  const [invitation, setInvitation] = useState(null);
  const [validating, setValidating] = useState(true);
  const [invalidError, setInvalidError] = useState('');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [activated, setActivated] = useState(false);

  useEffect(() => {
    let active = true;
    setValidating(true);
    setInvalidError('');

    if (!token || !token.trim()) {
      setInvalidError('Invalid invitation link.');
      setValidating(false);
      return () => {
        active = false;
      };
    }

    authService
      .getAdminInvitation(token)
      .then((res) => {
        if (active) setInvitation(res);
      })
      .catch((err) => {
        if (active) {
          setInvalidError(
            err.message || 'This administrator invitation link is invalid or has expired.'
          );
        }
      })
      .finally(() => {
        if (active) setValidating(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const strength = getPasswordStrength(password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');

    if (password.length < 8) {
      setSubmitError('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await authService.acceptAdminInvitation({
        token,
        password,
        confirmPassword,
      });
      setPassword('');
      setConfirmPassword('');
      setActivated(true);
    } catch (err) {
      setSubmitError(
        err.message || 'Unable to activate your administrator account. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="flex justify-center">
          <BrandLogo showTagline />
        </div>

        <div className="mt-8 rounded-2xl border border-slate-200/90 bg-white p-8 shadow-sm">
          {validating ? (
            <div className="flex flex-col items-center py-8 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
              <p className="mt-3 text-sm font-medium text-slate-600">
                Validating your administrator invitation...
              </p>
            </div>
          ) : invalidError ? (
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h1 className="mt-4 font-display text-lg font-bold text-slate-900">
                Invitation Unavailable
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">{invalidError}</p>
              <Link
                to="/login"
                className="mt-6 inline-flex items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Go to Admin Login
              </Link>
            </div>
          ) : activated ? (
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="mt-4 font-display text-lg font-bold text-slate-900">
                Account Activated
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                Your CA Administrator account for{' '}
                <span className="font-semibold text-slate-900">
                  {invitation?.firmName || 'your firm'}
                </span>{' '}
                is ready. You can now sign in with your email and new password.
              </p>
              <button
                type="button"
                onClick={() =>
                  navigate('/login', {
                    replace: true,
                    state: {
                      setupSuccess:
                        'Your firm administrator account is active. Sign in with your new password.',
                    },
                  })
                }
                className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Continue to Admin Sign In
              </button>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>CA Firm Administrator Setup</span>
                </div>
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Activate Your Admin Account
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Set a secure password to activate your firm workspace on Taxora.
                </p>
              </div>

              <div className="mb-5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                <div className="flex items-start gap-2.5">
                  <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <div className="min-w-0 text-xs">
                    <p className="font-semibold text-slate-900">
                      {invitation?.firmName}
                      {invitation?.firmCode ? ` (${invitation.firmCode})` : ''}
                    </p>
                    <p className="mt-1 text-slate-600">
                      Admin: <span className="font-medium text-slate-800">{invitation?.adminName}</span>
                    </p>
                    <p className="truncate text-slate-500">{invitation?.email}</p>
                  </div>
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-activate-password"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    New Password
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
                    <input
                      id="admin-activate-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      autoComplete="new-password"
                      required
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {password && (
                    <div className="mt-2 space-y-1">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full transition-all ${strength.color} ${strength.width}`} />
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Strength: <span className="font-medium text-slate-700">{strength.label}</span>
                        {' · '}Use at least 8 characters with letters, numbers, and symbols.
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="admin-activate-confirm"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Confirm Password
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
                    <input
                      id="admin-activate-confirm"
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      required
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-2.5 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'Activating Account...' : 'Activate Admin Account'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
