import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  iconClassName = 'bg-blue-50 text-blue-600',
  to,
  trend,
}) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
          <p className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
        </div>
        {Icon && (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconClassName}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
        <span className="truncate">
          {trend && <span className="mr-1.5 font-semibold text-emerald-600">{trend}</span>}
          {subtext}
        </span>
        {to && (
          <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-600" />
        )}
      </div>
    </>
  );

  if (to) {
    return (
      <Link
        to={to}
        className="group block rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-blue-200 hover:shadow-md"
      >
        {content}
      </Link>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">{content}</div>
  );
}
