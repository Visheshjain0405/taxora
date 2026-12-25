export function BrandLogo({ showTagline = false, dark = false }) {
  return (
    <div className="inline-flex items-center gap-2.5">
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${dark ? 'bg-white' : 'bg-slate-900'} shadow-xs`}>
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 6h16v3.5h-6V19h-4V9.5H4V6z" fill={dark ? '#0f1c31' : '#3B82F6'} />
        </svg>
      </div>
      <div className="leading-tight">
        <span className={`text-lg font-bold tracking-tight ${dark ? 'text-white' : 'text-slate-900'}`}>
          Taxora
        </span>
        {showTagline && (
          <p className={`text-[11px] font-medium ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
            Your Financial Documents. One Secure Place.
          </p>
        )}
      </div>
    </div>
  );
}
