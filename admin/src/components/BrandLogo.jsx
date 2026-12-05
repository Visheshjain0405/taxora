export function BrandLogo({ showTagline = false, compact = false }) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 via-blue-950 to-blue-700 shadow-sm ring-1 ring-blue-900/20">
        <svg
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-5 w-5"
          aria-hidden="true"
        >
          {/* Shield / Vault outline */}
          <path
            d="M14 3.5L22.5 7V13.5C22.5 18.8 18.85 23.3 14 24.8C9.15 23.3 5.5 18.8 5.5 13.5V7L14 3.5Z"
            stroke="white"
            strokeWidth="1.75"
            strokeLinejoin="round"
            opacity="0.92"
          />
          {/* Stylized 'T' + Ledger bar */}
          <path
            d="M9.5 10.5H18.5M14 10.5V19"
            stroke="#60A5FA"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="14" cy="19" r="1.2" fill="white" />
        </svg>
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              Taxora
            </span>
            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-700 ring-1 ring-blue-600/15">
              Admin
            </span>
          </div>
          {showTagline && (
            <p className="truncate text-[11px] font-medium text-slate-500">
              Your Financial Documents. One Secure Place.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
