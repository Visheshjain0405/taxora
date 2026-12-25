import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Inbox,
  Layers,
  MessageSquare,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { PageContainer } from '../../components/common/PageContainer';
import { PageHeader } from '../../components/common/PageHeader';
import { StatCard } from '../../components/common/StatCard';
import { DataTable } from '../../components/common/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Dropdown } from '../../components/common/Dropdown';
import { EmptyState } from '../../components/common/EmptyState';
import { FeedbackDetailsModal } from '../../components/feedback/FeedbackDetailsModal';
import { superAdminFeedbackService } from '../../services/superAdminFeedbackService';
import { superAdminFirmsService } from '../../services/superAdminFirmsService';
import { formatDate } from '../../utils/formatters';

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'NEW', label: 'New' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'PLANNED', label: 'Planned' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'DECLINED', label: 'Declined' },
];

const CATEGORY_OPTIONS = [
  { value: 'ALL', label: 'All Categories' },
  { value: 'BUG_REPORT', label: 'Bug Report' },
  { value: 'FEATURE_REQUEST', label: 'Feature Request' },
  { value: 'IMPROVEMENT', label: 'Improvement' },
  { value: 'GENERAL_FEEDBACK', label: 'General Feedback' },
];

const PRIORITY_OPTIONS = [
  { value: 'ALL', label: 'All Priorities' },
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
];

const SORT_OPTIONS = [
  { value: 'createdAt:desc', label: 'Newest First' },
  { value: 'updatedAt:desc', label: 'Recently Updated' },
  { value: 'priority:desc', label: 'Priority' },
  { value: 'status:asc', label: 'Status' },
];

export function FeedbackManagementPage() {
  const [overview, setOverview] = useState(null);
  const [firmOptions, setFirmOptions] = useState([{ value: 'ALL', label: 'All Firms' }]);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [firmFilter, setFirmFilter] = useState('ALL');
  const [sortOption, setSortOption] = useState('createdAt:desc');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadOverviewAndFirms = useCallback(async () => {
    try {
      const [ovRes, firmsRes] = await Promise.all([
        superAdminFeedbackService.getOverview(),
        superAdminFirmsService.listFirms({ page: 1, limit: 100 }).catch(() => ({ items: [] })),
      ]);
      setOverview(ovRes.overview || null);
      const firms = firmsRes?.items || [];
      setFirmOptions([
        { value: 'ALL', label: 'All Firms' },
        ...firms.map((f) => ({ value: f.id, label: `${f.firmName} (${f.firmCode})` })),
      ]);
    } catch {
      // Handled gracefully
    }
  }, []);

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    setError('');
    const [sortBy, sortOrder] = sortOption.split(':');
    try {
      const res = await superAdminFeedbackService.listFeedback({
        page,
        limit: 10,
        search: debouncedSearch,
        status: statusFilter,
        category: categoryFilter,
        priority: priorityFilter,
        firmId: firmFilter,
        sortBy,
        sortOrder,
      });
      setItems(res.feedback || []);
      setPagination(res.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Unable to load feedback submissions.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, categoryFilter, priorityFilter, firmFilter, sortOption]);

  useEffect(() => {
    loadOverviewAndFirms();
  }, [loadOverviewAndFirms]);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  const columns = [
    {
      key: 'title',
      label: 'Feedback',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.title}</p>
          <p className="text-xs text-slate-500">{row.category}</p>
        </div>
      ),
    },
    {
      key: 'firm',
      label: 'Firm',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-800">{row.firm?.firmName || '—'}</p>
          <p className="font-mono text-xs text-slate-500">{row.firm?.firmCode || ''}</p>
        </div>
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      render: (row) => <StatusBadge status={row.priority} />,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'createdAt',
      label: 'Submitted',
      render: (row) => <span className="text-xs text-slate-500">{formatDate(row.createdAt)}</span>,
    },
    {
      key: 'updatedAt',
      label: 'Last Updated',
      render: (row) => <span className="text-xs text-slate-500">{formatDate(row.updatedAt)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <Button variant="secondary" size="sm" onClick={() => setSelectedId(row.id)}>
          <Eye className="h-3.5 w-3.5" />
          Manage
        </Button>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Feedback & Feature Requests"
        description="Centrally review bug reports, product improvements, and feature requests from early-access CA firms."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              loadOverviewAndFirms();
              loadFeedback();
            }}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      {/* Overview Cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Feedback"
          value={String(overview?.total ?? 0)}
          helper={`${overview?.new ?? 0} new awaiting triage`}
          icon={MessageSquare}
        />
        <StatCard
          label="Under Review & Planned"
          value={String((overview?.underReview ?? 0) + (overview?.planned ?? 0))}
          helper={`${overview?.underReview ?? 0} reviewing · ${overview?.planned ?? 0} planned`}
          icon={Clock}
        />
        <StatCard
          label="In Progress"
          value={String(overview?.inProgress ?? 0)}
          helper="Currently being built"
          icon={Sparkles}
        />
        <StatCard
          label="Completed / Declined"
          value={String(overview?.completed ?? 0)}
          helper={`${overview?.declined ?? 0} declined`}
          trendType="positive"
          icon={CheckCircle2}
        />
      </div>

      {/* Filters */}
      <div className="mb-5 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-6">
        <Input
          id="sa-fb-search"
          icon={Search}
          placeholder="Search feedback..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
        <Dropdown
          id="sa-fb-status-filter"
          value={statusFilter}
          onChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
          options={STATUS_OPTIONS}
        />
        <Dropdown
          id="sa-fb-category-filter"
          value={categoryFilter}
          onChange={(v) => {
            setCategoryFilter(v);
            setPage(1);
          }}
          options={CATEGORY_OPTIONS}
        />
        <Dropdown
          id="sa-fb-priority-filter"
          value={priorityFilter}
          onChange={(v) => {
            setPriorityFilter(v);
            setPage(1);
          }}
          options={PRIORITY_OPTIONS}
        />
        <Dropdown
          id="sa-fb-firm-filter"
          value={firmFilter}
          onChange={(v) => {
            setFirmFilter(v);
            setPage(1);
          }}
          options={firmOptions}
        />
        <Dropdown
          id="sa-fb-sort"
          value={sortOption}
          onChange={(v) => {
            setSortOption(v);
            setPage(1);
          }}
          options={SORT_OPTIONS}
        />
      </div>

      {/* Table */}
      {error && !loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/60 px-6 py-12 text-center">
          <AlertCircle className="h-8 w-8 text-rose-500" />
          <p className="mt-2 text-sm font-semibold text-slate-900">{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={loadFeedback}>
            Retry
          </Button>
        </div>
      ) : !loading && items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No feedback submissions found"
          description="Try clearing filters or wait for CA firms to submit early-access feedback."
        />
      ) : (
        <>
          <DataTable columns={columns} data={items} loading={loading} />
          {pagination.totalPages > 1 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 text-xs text-slate-600">
              <span>
                Page <strong className="text-slate-900">{pagination.page}</strong> of{' '}
                <strong className="text-slate-900">{pagination.totalPages}</strong> (
                {pagination.total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages || loading}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <FeedbackDetailsModal
        feedbackId={selectedId}
        onClose={() => setSelectedId(null)}
        onUpdated={() => {
          loadOverviewAndFirms();
          loadFeedback();
        }}
      />
    </PageContainer>
  );
}

