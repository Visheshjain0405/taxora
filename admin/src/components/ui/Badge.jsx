const VARIANTS = {
  blue: 'bg-blue-50 text-blue-700 ring-blue-600/15',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-600/15',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  amber: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  purple: 'bg-purple-50 text-purple-700 ring-purple-600/15',
  cyan: 'bg-cyan-50 text-cyan-700 ring-cyan-600/15',
  rose: 'bg-rose-50 text-rose-700 ring-rose-600/15',
  slate: 'bg-slate-100 text-slate-700 ring-slate-500/15',
};

export function Badge({ children, variant = 'slate', dot = false, className = '' }) {
  const styles = VARIANTS[variant] || VARIANTS.slate;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${styles} ${className}`}
    >
      {dot && (
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            variant === 'emerald'
              ? 'bg-emerald-500'
              : variant === 'rose'
              ? 'bg-rose-500'
              : variant === 'amber'
              ? 'bg-amber-500'
              : 'bg-blue-500'
          }`}
        />
      )}
      {children}
    </span>
  );
}
