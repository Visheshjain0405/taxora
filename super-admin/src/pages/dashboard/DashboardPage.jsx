import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Building2,
  CreditCard,
  FileText,
  HardDrive,
  IndianRupee,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { PageContainer } from '../../components/common/PageContainer';
import { PageHeader } from '../../components/common/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { ChartCard } from '../../components/common/ChartCard';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingState } from '../../components/common/LoadingState';
import { EmptyState } from '../../components/common/EmptyState';
import { Button } from '../../components/common/Button';
import { superAdminDashboardService } from '../../services/superAdminDashboardService';
import { superAdminEarlyAccessService } from '../../services/superAdminEarlyAccessService';
import { formatDate } from '../../utils/formatters';

function NotConfiguredBlock({ title, reason }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-10 text-center">
      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-600/20">
        NOT_CONFIGURED
      </span>
      <p className="mt-2.5 text-sm font-semibold text-slate-800">{title}</p>
      <p className="mt-1 max-w-sm text-xs text-slate-500">
        {reason || 'This metric will become available once the corresponding module is implemented.'}
      </p>
    </div>
  );
}

export function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [overview, setOverview] = useState(null);
  const [firmGrowth, setFirmGrowth] = useState(null);
  const [revenue, setRevenue] = useState(null);
  const [storageTrend, setStorageTrend] = useState(null);
  const [recentFirms, setRecentFirms] = useState(null);
  const [recentActivity, setRecentActivity] = useState(null);
  const [enquiryOverview, setEnquiryOverview] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, fg, rev, st, rf, ra, ea] = await Promise.all([
        superAdminDashboardService.getOverview(),
        superAdminDashboardService.getFirmGrowth(),
        superAdminDashboardService.getRevenue(),
        superAdminDashboardService.getStorage(),
        superAdminDashboardService.getRecentFirms({ page: 1, limit: 5 }),
        superAdminDashboardService.getRecentActivity({ page: 1, limit: 8 }),
        superAdminEarlyAccessService.getOverview().catch(() => null),
      ]);
      setOverview(ov);
      setFirmGrowth(fg);
      setRevenue(rev);
      setStorageTrend(st);
      setRecentFirms(rf);
      setRecentActivity(ra);
      setEnquiryOverview(ea?.overview || null);
    } catch (err) {
      setError(err.message || 'Failed to load Super Admin dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const storageMetric = overview?.metrics?.storage;
  const firmsMetric = overview?.metrics?.firms;
  const paymentsMetric = overview?.metrics?.payments;

  const hasStorageHistory =
    storageTrend?.available &&
    Array.isArray(storageTrend?.data) &&
    storageTrend.data.some((d) => d.documentCount > 0 || d.totalBytes > 0);

  return (
    <PageContainer>
      <PageHeader
        title="Platform Overview"
        description="Live backend-driven platform status, storage metadata, and security activity."
        badge={overview?.platformStatus || 'Super Admin'}
        actions={
          <Button variant="secondary" size="sm" onClick={loadDashboard} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
        }
      />

      {loading ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <LoadingState rows={2} />
            <LoadingState rows={2} />
            <LoadingState rows={2} />
            <LoadingState rows={2} />
          </div>
          <LoadingState rows={4} />
        </div>
      ) : error ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">Unable to load dashboard</p>
              <p className="mt-0.5 text-xs">{error}</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={loadDashboard}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Storage Used"
              value={storageMetric?.available ? `${storageMetric.totalGB} GB` : 'Not Configured'}
              helper={
                storageMetric?.available
                  ? `${storageMetric.totalUploadedDocuments} uploaded docs (${storageMetric.storageProvider})`
                  : storageMetric?.reason
              }
              trend="DB Metadata"
              icon={HardDrive}
            />
            <StatCard
              label="Uploaded Documents"
              value={
                storageMetric?.available
                  ? String(storageMetric.totalUploadedDocuments)
                  : 'Not Configured'
              }
              helper="Across active & archived uploads"
              trend={storageMetric?.status || 'AVAILABLE'}
              trendType="positive"
              icon={FileText}
            />
            <StatCard
              label="CA Firms"
              value={firmsMetric?.available ? String(firmsMetric.value) : 'Not Configured'}
              helper={firmsMetric?.reason}
              trend={firmsMetric?.status || 'NOT_CONFIGURED'}
              trendType="warning"
              icon={Building2}
            />
            <StatCard
              label="Access Model"
              value="Free Early Access"
              helper="Unlimited firms, clients & documents"
              trend="EARLY ACCESS"
              trendType="positive"
              icon={IndianRupee}
            />
          </div>

          {enquiryOverview && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <StatCard
                label="Total Enquiries"
                value={String(enquiryOverview.total ?? 0)}
                helper={`${enquiryOverview.currentMonth ?? 0} this month`}
                icon={Building2}
              />
              <StatCard label="New Enquiries" value={String(enquiryOverview.new ?? 0)} icon={Activity} />
              <StatCard
                label="Contacted"
                value={String(enquiryOverview.contacted ?? 0)}
                icon={ShieldCheck}
              />
              <StatCard
                label="Approved"
                value={String(enquiryOverview.approved ?? 0)}
                trendType="positive"
                icon={CreditCard}
              />
              <StatCard
                label="Declined"
                value={String(enquiryOverview.declined ?? 0)}
                icon={AlertCircle}
              />
            </div>
          )}

          {/* Charts Row */}
          <div className="grid gap-6 lg:grid-cols-3">
            <ChartCard
              title="Storage Uploads (Last 6 Months)"
              subtitle="Document metadata MB uploaded per UTC month"
              badge={storageTrend?.measurementSource || 'DATABASE_METADATA'}
            >
              {hasStorageHistory ? (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={storageTrend.data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} unit=" MB" />
                      <Tooltip formatter={(v) => `${v} MB`} />
                      <Bar dataKey="totalMB" name="Uploaded (MB)" fill="#2563eb" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState
                  icon={HardDrive}
                  title="No uploaded documents yet"
                  description="Storage trend will populate automatically as documents are uploaded."
                />
              )}
            </ChartCard>

            <ChartCard
              title="Firm Growth (Last 6 Months)"
              subtitle="Tenant firm onboarding trend"
              badge={firmGrowth?.status || 'NOT_CONFIGURED'}
            >
              <NotConfiguredBlock title="Firm Growth Unavailable" reason={firmGrowth?.reason} />
            </ChartCard>

            <ChartCard
              title="Monthly Revenue"
              subtitle="Recorded payment totals"
              badge={revenue?.status || 'NOT_CONFIGURED'}
            >
              <NotConfiguredBlock title="Revenue Unavailable" reason={revenue?.reason} />
            </ChartCard>
          </div>

          {/* Operator Session + Recent Activity + Recent Firms */}
          <div className="grid gap-6 lg:grid-cols-5">
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Authenticated Operator
                    </h3>
                    <p className="text-xs text-slate-500">Verified Super Admin session</p>
                  </div>
                </div>
                <StatusBadge status={overview?.superAdmin?.status || 'ACTIVE'} />
              </div>

              <dl className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Name</dt>
                  <dd className="font-semibold text-slate-900">{overview?.superAdmin?.name}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Email</dt>
                  <dd className="text-slate-700">{overview?.superAdmin?.email}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Last Login</dt>
                  <dd className="text-slate-700">{formatDate(overview?.superAdmin?.lastLoginAt)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Aggregated At</dt>
                  <dd className="text-slate-700">{formatDate(storageMetric?.aggregatedAt)}</dd>
                </div>
              </dl>
            </section>

            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-3">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Recent Platform Activity
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Platform-scoped security &amp; authentication events
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  {recentActivity?.pagination?.total || 0} total
                </span>
              </div>

              {recentActivity?.items?.length ? (
                <ul className="divide-y divide-slate-100">
                  {recentActivity.items.map((item) => (
                    <li key={item.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                        <Activity className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <p className="text-xs font-semibold text-slate-900">{item.action}</p>
                          <span className="text-[11px] text-slate-400">
                            {formatDate(item.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.actorName} ({item.actorEmail || item.actorRole})
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  icon={Activity}
                  title="No platform activity recorded yet"
                  description="Super Admin login and security events will appear here."
                />
              )}
            </section>
          </div>

          {/* Recent Firms */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">Recent CA Firms</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Tenant firm directory (requires Firm model)
                </p>
              </div>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-600/20">
                {recentFirms?.status || 'NOT_CONFIGURED'}
              </span>
            </div>
            <NotConfiguredBlock title="Recent Firms Unavailable" reason={recentFirms?.reason} />
          </section>
        </>
      )}
    </PageContainer>
  );
}
