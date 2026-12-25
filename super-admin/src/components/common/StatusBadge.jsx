const STATUS_STYLES = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  sent: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  operational: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  trial: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  invited: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  pending: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  not_configured: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  suspended: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  disabled: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  failed: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  new: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  under_review: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  planned: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  in_progress: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  completed: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  declined: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  contacted: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  low: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  medium: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  high: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  critical: 'bg-rose-50 text-rose-700 ring-rose-600/20',
};

export function StatusBadge({ status }) {
  const key = String(status || '').trim().toLowerCase();
  const style = STATUS_STYLES[key] || 'bg-slate-100 text-slate-700 ring-slate-500/20';

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style}`}
    >
      {status}
    </span>
  );
}
