export function StatCard({ label, value, helper, trend, trendType = 'neutral', icon: Icon }) {
  const trendColor =
    trendType === 'positive'
      ? 'text-emerald-600 bg-emerald-50'
      : trendType === 'warning'
        ? 'text-amber-700 bg-amber-50'
        : 'text-slate-600 bg-slate-100';

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:border-slate-300/80">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
        </div>
        {Icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>

      {(helper || trend) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          {helper && <span className="text-xs text-slate-500">{helper}</span>}
          {trend && (
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${trendColor}`}>
              {trend}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
