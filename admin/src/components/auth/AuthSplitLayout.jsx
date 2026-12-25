import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, CheckCircle2, Eye, EyeOff } from 'lucide-react';

/*
 * Shared two-panel layout for sign-in screens: a dark brand panel on the left
 * (desktop only) and a clean white form area on the right.
 */

export const AUTH_INPUT_CLASS =
  'w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-100';

export const AUTH_BUTTON_CLASS =
  'group inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60';

export function LogoMark({ dark = false }) {
  return (
    <div
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${dark ? 'bg-white' : 'bg-blue-950'}`}
    >
      <svg viewBox="0 0 28 28" fill="none" className="h-5 w-5" aria-hidden="true">
        <path
          d="M14 3.5L22.5 7V13.5C22.5 18.8 18.85 23.3 14 24.8C9.15 23.3 5.5 18.8 5.5 13.5V7L14 3.5Z"
          stroke={dark ? '#0f1c31' : 'white'}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M9.5 10.5H18.5M14 10.5V19"
          stroke={dark ? '#48669b' : '#9cb0cf'}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <circle cx="14" cy="19" r="1.2" fill={dark ? '#0f1c31' : 'white'} />
      </svg>
    </div>
  );
}

/** Dark card used for the small product previews on the left panel. */
export function PreviewCard({ subtitle, title, badge, children }) {
  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] text-slate-400">{subtitle}</p>
          <p className="mt-0.5 truncate text-sm font-medium text-white">{title}</p>
        </div>
        {badge && (
          <span className="shrink-0 rounded-md border border-white/15 px-2 py-1 text-[11px] font-medium text-slate-200">
            {badge}
          </span>
        )}
      </div>
      <ul className="divide-y divide-white/[0.06]">{children}</ul>
    </div>
  );
}

export function PreviewRow({ index = 0, children }) {
  return (
    <li
      className="auth-row flex items-center gap-3 px-4 py-2.5 text-xs"
      style={{ animationDelay: `${0.25 + index * 0.12}s` }}
    >
      {children}
    </li>
  );
}

export function AuthAlert({ tone = 'error', children }) {
  const success = tone === 'success';
  const Icon = success ? CheckCircle2 : AlertCircle;
  return (
    <div
      role={success ? 'status' : 'alert'}
      className={`mt-6 flex items-start gap-2.5 rounded-lg border p-3 text-sm ${
        success ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'
      }`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

/** Text input with a leading icon. */
export function AuthInput({ id, label, icon: Icon, aside, ...inputProps }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={id} className="block text-sm font-medium text-slate-800">
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">
        {Icon && (
          <Icon
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            strokeWidth={1.75}
          />
        )}
        <input id={id} {...inputProps} className={`${AUTH_INPUT_CLASS} pr-3.5`} />
      </div>
    </div>
  );
}

/** Password input with a leading icon and a show/hide toggle. */
export function AuthPasswordInput({ id, label, icon: Icon, aside, ...inputProps }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={id} className="block text-sm font-medium text-slate-800">
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">
        {Icon && (
          <Icon
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            strokeWidth={1.75}
          />
        )}
        <input id={id} type={show ? 'text' : 'password'} {...inputProps} className={`${AUTH_INPUT_CLASS} pr-11`} />
        <button
          type="button"
          onClick={() => setShow((prev) => !prev)}
          className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:text-slate-700"
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

/**
 * @param {string} tag            Small label next to the logo ("Practice console", "Client portal").
 * @param {string} eyebrow        Line above the headline on the left panel.
 * @param {string} headline       Left panel headline.
 * @param {string[]} points       Short check-list on the left panel.
 * @param {ReactNode} preview     Product preview card on the left panel.
 * @param {string[]} footer       Two short notes at the bottom of the left panel.
 * @param {{prompt, label, to}} switchLink  Link to the other sign-in (top right).
 */
export function AuthSplitLayout({ tag, eyebrow, headline, points = [], preview, footer = [], switchLink, children }) {
  return (
    <div className="flex min-h-screen bg-white">
      <style>{`
        @keyframes auth-row-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        .auth-row { animation: auth-row-in 0.5s ease-out both; }
        @media (prefers-reduced-motion: reduce) { .auth-row { animation: none; } }
      `}</style>

      {/* Left: brand panel */}
      <aside className="relative hidden w-[46%] bg-slate-950 p-10 text-white lg:flex xl:p-14">
        <div className="mx-auto flex w-full max-w-lg flex-col justify-between">
        <div className="flex items-center gap-3">
          <LogoMark dark />
          <span className="text-lg font-semibold tracking-tight">Taxora</span>
          {tag && (
            <span className="rounded border border-white/15 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-300">
              {tag}
            </span>
          )}
        </div>

        <div className="my-12">
          <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">
            <span className="h-px w-8 bg-blue-300/60" aria-hidden="true" />
            {eyebrow}
          </p>
          <h2 className="mt-4 font-sans text-3xl font-semibold leading-[1.15] tracking-tight text-white xl:text-4xl">
            {headline}
          </h2>
          {points.length > 0 && (
            <ul className="mt-6 space-y-2.5">
              {points.map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-sm text-slate-300">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" strokeWidth={2.25} />
                  {point}
                </li>
              ))}
            </ul>
          )}
          {preview && <div className="mt-10">{preview}</div>}
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-slate-500">
          {footer.map((note) => (
            <span key={note}>{note}</span>
          ))}
        </div>
        </div>
      </aside>

      {/* Right: form */}
      <main className="flex flex-1 flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:invisible">
            <LogoMark />
            <span className="text-base font-semibold tracking-tight text-slate-900">Taxora</span>
          </div>
          {switchLink && (
            <p className="text-sm text-slate-500">
              <span className="hidden sm:inline">{switchLink.prompt} </span>
              <Link to={switchLink.to} className="font-medium text-slate-900 underline-offset-4 hover:underline">
                {switchLink.label}
              </Link>
            </p>
          )}
        </div>

        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-sm">{children}</div>
        </div>

        <p className="text-center text-xs text-slate-400">
          © {new Date().getFullYear()} Taxora. All rights reserved.
        </p>
      </main>
    </div>
  );
}

export function AuthHeading({ title, subtitle }) {
  return (
    <>
      <h1 className="font-sans text-2xl font-semibold tracking-tight text-slate-900 sm:text-[1.75rem]">{title}</h1>
      {subtitle && <p className="mt-2 text-sm text-slate-500">{subtitle}</p>}
    </>
  );
}
