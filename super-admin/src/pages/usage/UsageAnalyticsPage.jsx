import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  FolderCheck,
  HardDrive,
  Inbox,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PageContainer } from '../../components/common/PageContainer';
import { PageHeader } from '../../components/common/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { ChartCard } from '../../components/common/ChartCard';
import { DataTable } from '../../components/common/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { LoadingState } from '../../components/common/LoadingState';
import { EmptyState } from '../../components/common/EmptyState';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Dropdown } from '../../components/common/Dropdown';
import { FirmUsageDetailsModal } from '../../components/analytics/FirmUsageDetailsModal';
import { superAdminAnalyticsService } from '../../services/superAdminAnalyticsService';
import { formatBytes, formatDate } from '../../utils/formatters';

const DATE_PRESET_OPTIONS = [
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
  { value: 'year', label: 'Current Year' },
  { value: 'all', label: 'All Time' },
  { value: 'custom', label: 'Custom Range' },
];

const FIRM_STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'ACTIVE', label: 'ACTIVE' },
  { value: 'TRIAL', label: 'TRIAL' },
  { value: 'SUSPENDED', label: 'SUSPENDED' },
  { value: 'DISABLED', label: 'DISABLED' },
];

const FIRM_SORT_OPTIONS = [
  { value: 'storageBytes:desc', label: 'Storage: High to Low' },
  { value: 'documentCount:desc', label: 'Documents: High to Low' },
  { value: 'clientCount:desc', label: 'Clients: High to Low' },
  { value: 'requestCount:desc', label: 'Requests: High to Low' },
  { value: 'lastActivityAt:desc', label: 'Latest Activity' },
  { value: 'firmName:asc', label: 'Firm Name (A-Z)' },
];

export function UsageAnalyticsPage() {
  const [preset, setPreset] = useState('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [appliedDateFilter, setAppliedDateFilter] = useState({ preset: '30d' });
  const [dateError, setDateError] = useState('');

  const [loadingMain, setLoadingMain] = useState(true);
  const [mainError, setMainError] = useState('');
  const [overview, setOverview] = useState(null);
  const [storageData, setStorageData] = useState(null);
  const [docData, setDocData] = useState(null);
  const [reqData, setReqData] = useState(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortOption, setSortOption] = useState('storageBytes:desc');
  const [firmPage, setFirmPage] = useState(1);
  const [firmsLoading, setFirmsLoading] = useState(true);
  const [firmsError, setFirmsError] = useState('');
  const [firmsList, setFirmsList] = useState([]);
  const [firmPagination, setFirmPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  const [activityPage, setActivityPage] = useState(1);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityData, setActivityData] = useState(null);

  const [selectedFirmId, setSelectedFirmId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setFirmPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadAnalyticsOverview = useCallback(async () => {
    setLoadingMain(true);
    setMainError('');
    try {
      const [ov, st, docs, reqs] = await Promise.all([
        superAdminAnalyticsService.getOverview(appliedDateFilter),
        superAdminAnalyticsService.getStorageAnalytics(8),
        superAdminAnalyticsService.getDocumentAnalytics(appliedDateFilter),
        superAdminAnalyticsService.getRequestAnalytics(appliedDateFilter),
      ]);
      setOverview(ov);
      setStorageData(st);
      setDocData(docs);
      setReqData(reqs);
    } catch (err) {
      setMainError(err.message || 'Unable to load platform usage analytics.');
    } finally {
      setLoadingMain(false);
    }
  }, [appliedDateFilter]);

  const loadFirmsUsage = useCallback(async () => {
    setFirmsLoading(true);
    setFirmsError('');
    const [sortBy, sortOrder] = sortOption.split(':');
    try {
      const res = await superAdminAnalyticsService.getFirmsUsage({
        page: firmPage,
        limit: 10,
        search: debouncedSearch,
        status: statusFilter,
        sortBy,
        sortOrder,
      });
      setFirmsList(res.firms || []);
      setFirmPagination(res.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      setFirmsError(err.message || 'Unable to load firm-wise usage.');
    } finally {
      setFirmsLoading(false);
    }
  }, [firmPage, debouncedSearch, statusFilter, sortOption]);

  const loadActivity = useCallback(async () => {
    setActivityLoading(true);
    try {
      const res = await superAdminAnalyticsService.getActivityAnalytics({
        page: activityPage,
        limit: 10,
        dateFilter: appliedDateFilter,
      });
      setActivityData(res);
    } catch {
      setActivityData(null);
    } finally {
      setActivityLoading(false);
    }
  }, [activityPage, appliedDateFilter]);

  useEffect(() => {
    loadAnalyticsOverview();
  }, [loadAnalyticsOverview]);

  useEffect(() => {
    loadFirmsUsage();
  }, [loadFirmsUsage]);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  const handlePresetChange = (nextPreset) => {
    setPreset(nextPreset);
    setDateError('');
    if (nextPreset !== 'custom') {
      setAppliedDateFilter({ preset: nextPreset });
      setActivityPage(1);
    }
  };

  const handleApplyCustomRange = () => {
    if (!customStart || !customEnd) {
      setDateError('Select both start and end dates.');
      return;
    }
    if (new Date(customStart) > new Date(customEnd)) {
      setDateError('Start date cannot be after end date.');
      return;
    }
    setDateError('');
    setAppliedDateFilter({
      preset: 'custom',
      startDate: customStart,
      endDate: customEnd,
    });
    setActivityPage(1);
  };

  const allTime = overview?.allTimeTotals;
  const period = overview?.periodTotals;

  const monthlyTrendData = (docData?.monthlyTrend || []).map((row) => ({
    ...row,
    storageMB: Number(((row.storageBytes || 0) / (1024 * 1024)).toFixed(2)),
  }));
  const hasDocTrend = monthlyTrendData.some((d) => d.documentCount > 0 || d.storageBytes > 0);

  const topStorageFirms = (storageData?.topFirms || []).map((row) => ({
    ...row,
    storageMB: Number(((row.storageBytes || 0) / (1024 * 1024)).toFixed(2)),
  }));
  const hasStorageUsage = topStorageFirms.some((f) => f.storageBytes > 0);

  const firmColumns = [
    {
      key: 'firmName',
      label: 'Firm',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.firmName}</p>
          <p className="font-mono text-xs text-slate-500">{row.firmCode}</p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'clientCount',
      label: 'Clients',
      render: (row) => <span className="font-medium text-slate-800">{row.clientCount}</span>,
    },
    {
      key: 'documentCount',
      label: 'Documents',
      render: (row) => <span className="font-medium text-slate-800">{row.documentCount}</span>,
    },
    {
      key: 'requestsSubmissions',
      label: 'Requests / Submissions',
      render: (row) => (
        <span className="text-xs text-slate-600">
          <strong className="text-slate-800">{row.requestCount}</strong> req ·{' '}
          <strong className="text-slate-800">{row.submissionCount}</strong> sub
        </span>
      ),
    },
    {
      key: 'storageBytes',
      label: 'Storage (DB)',
      render: (row) => (
        <span className="font-semibold text-slate-900">{formatBytes(row.storageBytes)}</span>
      ),
    },
    {
      key: 'lastActivityAt',
      label: 'Latest Activity',
      render: (row) => (
        <span className="text-xs text-slate-500">
          {row.lastActivityAt ? formatDate(row.lastActivityAt) : '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Details',
      render: (row) => (
        <Button variant="secondary" size="sm" onClick={() => setSelectedFirmId(row.id)}>
          <Eye className="h-3.5 w-3.5" />
          View Usage
        </Button>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Firm Usage Analytics"
        description="Read-only adoption, document storage metadata, request workflow, and firm activity metrics across Taxora."
        badge="Read-Only · Free Early Access"
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              loadAnalyticsOverview();
              loadFirmsUsage();
              loadActivity();
            }}
            disabled={loadingMain}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingMain ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      {/* Date Filter Bar */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Calendar className="h-4 w-4 text-blue-600" />
            <span>Period Activity Filter:</span>
          </div>
          <Dropdown
            id="analytics-date-preset"
            value={preset}
            onChange={handlePresetChange}
            options={DATE_PRESET_OPTIONS}
          />
          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label="Start date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                aria-label="End date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
              <Button variant="primary" size="sm" onClick={handleApplyCustomRange}>
                Apply
              </Button>
            </div>
          )}
          {dateError && <span className="text-xs text-rose-600">{dateError}</span>}
        </div>
        <p className="text-[11px] text-slate-500">
          All-time totals remain unaffected by period filters. Storage reflects MongoDB document
          metadata.
        </p>
      </div>

      {loadingMain ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <LoadingState rows={2} />
            <LoadingState rows={2} />
            <LoadingState rows={2} />
            <LoadingState rows={2} />
          </div>
          <LoadingState rows={4} />
        </div>
      ) : mainError ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">Unable to load analytics</p>
              <p className="mt-0.5 text-xs">{mainError}</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={loadAnalyticsOverview}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          {/* Platform Overview KPI Cards */}
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Registered CA Firms"
              value={String(allTime?.totalFirms ?? 0)}
              helper={`${allTime?.activeFirms ?? 0} active · ${allTime?.trialFirms ?? 0} trial · ${allTime?.inactiveFirms ?? 0} suspended/disabled`}
              trend="All-Time"
              icon={Building2}
            />
            <StatCard
              label="Total Clients"
              value={String(allTime?.totalClients ?? 0)}
              helper={`+${period?.clientsCreated ?? 0} created in selected period`}
              trend="All-Time"
              trendType="positive"
              icon={Users}
            />
            <StatCard
              label="Uploaded Documents"
              value={String(allTime?.totalDocuments ?? 0)}
              helper={`+${period?.documentsUploaded ?? 0} uploaded in selected period`}
              trend="DB Metadata"
              icon={FileText}
            />
            <StatCard
              label="Recorded Document Storage"
              value={formatBytes(allTime?.totalStoredBytes ?? 0)}
              helper={`${formatBytes(period?.uploadedBytes ?? 0)} in period (${allTime?.storageProvider || 'BACKBLAZE_B2'})`}
              trend="DB Metadata"
              icon={HardDrive}
            />
          </div>

          {/* Requests & Submissions Summary */}
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Document Requests"
              value={String(reqData?.requests?.total ?? 0)}
              helper={`${reqData?.period?.requestsCreated ?? 0} created in selected period`}
              icon={Inbox}
            />
            <StatCard
              label="Pending & Awaiting Client"
              value={String(reqData?.requests?.awaitingClientAction ?? 0)}
              helper={`${reqData?.requests?.pending ?? 0} pending · ${reqData?.requests?.overdue ?? 0} overdue`}
              trendType="warning"
              icon={AlertCircle}
            />
            <StatCard
              label="Completed Requests"
              value={String(reqData?.requests?.completed ?? 0)}
              helper={`${reqData?.requests?.underReview ?? 0} under review · ${reqData?.requests?.cancelled ?? 0} cancelled`}
              trendType="positive"
              icon={FolderCheck}
            />
            <StatCard
              label="Client Submissions"
              value={String(reqData?.submissions?.total ?? 0)}
              helper={`${reqData?.submissions?.approved ?? 0} approved · ${reqData?.submissions?.rejected ?? 0} rejected`}
              icon={BarChart3}
            />
          </div>

          {/* Charts Row */}
          <div className="mb-6 grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Monthly Document Upload Trend"
              subtitle="Uploaded documents per UTC month (last 6 months)"
              badge="DATABASE_METADATA"
            >
              {hasDocTrend ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={monthlyTrendData}
                      margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="documentCount"
                        name="Documents Uploaded"
                        fill="#2563eb"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState
                  icon={FileText}
                  title="No document uploads yet"
                  description="Upload trends will appear here once CA firms upload documents."
                />
              )}
            </ChartCard>

            <ChartCard
              title="Top Firms by Recorded Storage"
              subtitle="Recorded document metadata size in MB per firm (Backblaze B2)"
              badge="DATABASE_METADATA"
            >
              {hasStorageUsage ? (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={topStorageFirms}
                      margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="firmCode"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        unit=" MB"
                      />
                      <Tooltip formatter={(v) => `${v} MB`} />
                      <Bar
                        dataKey="storageMB"
                        name="Recorded Storage (MB)"
                        fill="#0f172a"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState
                  icon={HardDrive}
                  title="No storage consumption recorded"
                  description="Storage distribution across CA firms will populate once documents are uploaded."
                />
              )}
            </ChartCard>
          </div>

          {/* Category Distribution & Storage Distribution */}
          <div className="mb-6 grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Document Category Distribution (Selected Period)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Total uploaded in period: {docData?.periodDocuments ?? 0} documents
              </p>
              {docData?.categoryDistribution?.length > 0 ? (
                <ul className="mt-4 space-y-2.5">
                  {docData.categoryDistribution.map((cat) => (
                    <li
                      key={cat.category}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2 text-xs"
                    >
                      <span className="font-semibold text-slate-800">{cat.category}</span>
                      <span className="text-slate-600">
                        <strong className="text-slate-900">{cat.count}</strong> docs ·{' '}
                        {formatBytes(cat.storageBytes)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-xs text-slate-500">
                  No documents uploaded in the selected period.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Firm Storage Distribution
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Share of total recorded document storage across top firms
              </p>
              {storageData?.topFirms?.length > 0 ? (
                <ul className="mt-4 space-y-2.5">
                  {storageData.topFirms.map((firm) => (
                    <li
                      key={firm.firmId}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">{firm.firmName}</span>
                        <span className="ml-2 font-mono text-[11px] text-slate-500">
                          {firm.firmCode}
                        </span>
                      </div>
                      <span className="text-slate-600">
                        <strong className="text-slate-900">
                          {formatBytes(firm.storageBytes)}
                        </strong>{' '}
                        ({firm.percentageOfTotal}%) · {firm.documentCount} docs
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-xs text-slate-500">No firms registered yet.</p>
              )}
            </div>
          </div>
        </>
      )}

      {/* Firm-Wise Usage Table */}
      <div className="mb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">Firm-Wise Usage</h2>
            <p className="text-xs text-slate-500">
              All-time client, document, request, submission, and recorded storage totals per firm.
            </p>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:grid-cols-3">
          <Input
            id="analytics-firm-search"
            icon={Search}
            placeholder="Search firm name or code..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <Dropdown
            id="analytics-firm-status"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setFirmPage(1);
            }}
            options={FIRM_STATUS_OPTIONS}
          />
          <Dropdown
            id="analytics-firm-sort"
            value={sortOption}
            onChange={(val) => {
              setSortOption(val);
              setFirmPage(1);
            }}
            options={FIRM_SORT_OPTIONS}
          />
        </div>

        {firmsError && !firmsLoading ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/60 px-6 py-10 text-center">
            <AlertCircle className="h-7 w-7 text-rose-500" />
            <p className="mt-2 text-sm font-semibold text-slate-900">{firmsError}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={loadFirmsUsage}>
              Retry
            </Button>
          </div>
        ) : (
          <>
            <DataTable
              columns={firmColumns}
              data={firmsList}
              loading={firmsLoading}
              emptyMessage="No CA firms match the current search or status filter."
            />
            {firmPagination.totalPages > 1 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 text-xs text-slate-600">
                <span>
                  Page <strong className="text-slate-900">{firmPagination.page}</strong> of{' '}
                  <strong className="text-slate-900">{firmPagination.totalPages}</strong> (
                  {firmPagination.total} firms)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={firmPagination.page <= 1 || firmsLoading}
                    onClick={() => setFirmPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={firmPagination.page >= firmPagination.totalPages || firmsLoading}
                    onClick={() =>
                      setFirmPage((p) => Math.min(firmPagination.totalPages, p + 1))
                    }
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Firm Activity Analytics */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4.5 w-4.5 text-blue-600" />
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Recent Firm Activity (Selected Period)
              </h3>
              <p className="text-xs text-slate-500">
                Uploads: {activityData?.breakdown?.documentUploads ?? 0} · Clients:{' '}
                {activityData?.breakdown?.clientsCreated ?? 0} · Requests:{' '}
                {activityData?.breakdown?.requestsCreated ?? 0} · Submissions:{' '}
                {activityData?.breakdown?.submissionsRecorded ?? 0}
              </p>
            </div>
          </div>
        </div>

        {activityLoading ? (
          <LoadingState rows={3} />
        ) : activityData?.items?.length > 0 ? (
          <>
            <ul className="divide-y divide-slate-100">
              {activityData.items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-slate-700">{item.firmCode}</span>
                    <span className="mx-2 text-slate-300">|</span>
                    <span className="font-medium text-slate-900">{item.action}</span>
                    <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {item.actorRole}
                    </span>
                  </div>
                  <span className="text-slate-500">{formatDate(item.createdAt)}</span>
                </li>
              ))}
            </ul>
            {activityData.pagination?.totalPages > 1 && (
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                <span>
                  Page {activityData.pagination.page} of {activityData.pagination.totalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={activityData.pagination.page <= 1}
                    onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={activityData.pagination.page >= activityData.pagination.totalPages}
                    onClick={() => setActivityPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="text-xs text-slate-500">
            No firm activity recorded in the selected date range.
          </p>
        )}
      </div>

      <FirmUsageDetailsModal
        firmId={selectedFirmId}
        dateFilter={appliedDateFilter}
        onClose={() => setSelectedFirmId(null)}
      />
    </PageContainer>
  );
}
