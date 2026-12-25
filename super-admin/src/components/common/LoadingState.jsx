export function LoadingState({ rows = 4, label = 'Loading...' }) {
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5" aria-label={label}>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="h-10 animate-pulse rounded-xl bg-slate-100" />
      ))}
    </div>
  );
}
