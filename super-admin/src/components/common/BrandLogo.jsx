export function BrandLogo({ collapsed = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
        <span className="font-display text-base font-bold tracking-tight">T</span>
      </div>
      {!collapsed && (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-base font-bold tracking-tight text-slate-900">
              Taxora
            </span>
            <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700 ring-1 ring-blue-600/15">
              Super Admin
            </span>
          </div>
          <p className="truncate text-[11px] text-slate-500">Platform Control</p>
        </div>
      )}
    </div>
  );
}
