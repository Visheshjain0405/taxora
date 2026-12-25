import {
  Building2,
  AlertTriangle,
  ShieldAlert,
} from 'lucide-react';

const ACTIVITY_ICON_MAP = {
  firm_created: { icon: Building2, style: 'bg-blue-50 text-blue-600' },
  storage_threshold: { icon: AlertTriangle, style: 'bg-amber-50 text-amber-600' },
  firm_suspended: { icon: ShieldAlert, style: 'bg-rose-50 text-rose-600' },
};

export function RecentActivityList({ items = [] }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900">Recent Activity</h3>
          <p className="mt-0.5 text-xs text-slate-500">Illustrative platform events (demo data)</p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
          Demo
        </span>
      </div>

      <ul className="divide-y divide-slate-100">
        {items.map((item) => {
          const config = ACTIVITY_ICON_MAP[item.type] || ACTIVITY_ICON_MAP.firm_created;
          const Icon = config.icon;
          return (
            <li key={item.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${config.style}`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                  <span className="text-[11px] text-slate-400">{item.timestamp}</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">{item.description}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
