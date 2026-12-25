import { PageContainer } from './PageContainer';
import { PageHeader } from './PageHeader';

export function PlaceholderPage({
  title,
  description,
  icon: Icon,
  plannedFeatures = [],
}) {
  return (
    <PageContainer>
      <PageHeader title={title} description={description} badge="Phase 14.1 Placeholder" />

      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          {Icon && (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <Icon className="h-6 w-6" />
            </div>
          )}
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {title} Module — Coming Soon
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">{description}</p>
            </div>

            {plannedFeatures.length > 0 && (
              <div className="pt-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Planned Capabilities
                </p>
                <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  {plannedFeatures.map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-700"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
