import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Inbox,
  PhoneCall,
  RefreshCw,
  Search,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { PageContainer } from '../components/common/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { StatCard } from '../components/common/StatCard';
import { DataTable } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Dropdown } from '../components/common/Dropdown';
import { EmptyState } from '../components/common/EmptyState';
import { EarlyAccessDetailsModal } from '../components/early-access/EarlyAccessDetailsModal';
import { superAdminEarlyAccessService } from '../services/superAdminEarlyAccessService';
import { formatDate } from '../utils/formatters';

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'NEW', label: 'New' },
  { value: 'CONTACTED', label: 'Contacted' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'DECLINED', label: 'Declined' },
];

const SORT_OPTIONS = [
  { value: 'desc', label: 'Newest First' },
  { value: 'asc', label: 'Oldest First' },
];

export function EarlyAccessManagementPage() {
  const [overview, setOverview] = useState(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');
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

  const loadOverview = useCallback(async () => {
    try {
      const res = await superAdminEarlyAccessService.getOverview();
      setOverview(res.overview || null);
    } catch {
      // Handled gracefully
    }
  }, []);

  const loadEnquiries = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await superAdminEarlyAccessService.listEnquiries({
        page,
        limit: 10,
        search: debouncedSearch,
        status: statusFilter,
        startDate,
        endDate,
        sortOrder,
      });
      setItems(res.enquiries || []);
      setPagination(res.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Unable to load early access enquiries.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, startDate, endDate, sortOrder]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadEnquiries();
  }, [loadEnquiries]);

  const columns = [
    {
      key: 'firmName',
      label: 'CA Firm',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.firmName}</p>
          <p className="text-xs text-slate-500">{row.contactPerson}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      label: 'Email & Phone',
      render: (row) => (
        <div className="text-xs">
          <p className="text-slate-800">{row.email}</p>
          <p className="text-slate-500">{row.phone}</p>
        </div>
      ),
    },
    {
      key: 'city',
      label: 'City',
      render: (row) => <span className="text-xs text-slate-700">{row.city}</span>,
    },
    {
      key: 'teamSize',
      label: 'Team Size',
      render: (row) => (
        <span className="text-xs text-slate-700">
          {row.teamSize !== null && row.teamSize !== undefined ? row.teamSize : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'createdAt',
      label: 'Submitted Date',
      render: (row) => <span className="text-xs text-slate-500">{formatDate(row.createdAt)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <Button variant="secondary" size="sm" onClick={() => setSelectedId(row.id)}>
          <Eye className="h-3.5 w-3.5" />
          Review
        </Button>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Early Access Enquiries"
        description="Review and manage CA firms requesting free early access from the Taxora public landing website."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              loadOverview();
              loadEnquiries();
            }}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      {/* Overview Cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Total Enquiries"
          value={String(overview?.total ?? 0)}
          helper={`${overview?.currentMonth ?? 0} this month`}
          icon={UserPlus}
        />
        <StatCard label="New" value={String(overview?.new ?? 0)} icon={Inbox} />
        <StatCard label="Contacted" value={String(overview?.contacted ?? 0)} icon={PhoneCall} />
        <StatCard
          label="Approved"
          value={String(overview?.approved ?? 0)}
          trendType="positive"
          icon={CheckCircle2}
        />
        <StatCard label="Declined" value={String(overview?.declined ?? 0)} icon={XCircle} />
      </div>

      {/* Filters */}
      <div className="mb-5 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
        <Input
          id="ea-search"
          icon={Search}
          placeholder="Search firm, contact, email, city..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
        <Dropdown
          id="ea-status-filter"
          value={statusFilter}
          onChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
          options={STATUS_OPTIONS}
        />
        <input
          type="date"
          aria-label="Filter from date"
          value={startDate}
          onChange={(e) => {
            setStartDate(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
        />
        <input
          type="date"
          aria-label="Filter to date"
          value={endDate}
          onChange={(e) => {
            setEndDate(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
        />
        <Dropdown
          id="ea-sort"
          value={sortOrder}
          onChange={(v) => {
            setSortOrder(v);
            setPage(1);
          }}
          options={SORT_OPTIONS}
        />
      </div>

      {error && !loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/60 px-6 py-12 text-center">
          <AlertCircle className="h-8 w-8 text-rose-500" />
          <p className="mt-2 text-sm font-semibold text-slate-900">{error}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={loadEnquiries}>
            Retry
          </Button>
        </div>
      ) : !loading && items.length === 0 ? (
        <EmptyState
          icon={UserPlus}
          title="No early access enquiries found"
          description="Enquiries submitted through the public Taxora landing page will appear here."
        />
      ) : (
        <>
          <DataTable columns={columns} data={items} loading={loading} />
          {pagination.totalPages > 1 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 text-xs text-slate-600">
              <span>
                Page <strong className="text-slate-900">{pagination.page}</strong> of{' '}
                <strong className="text-slate-900">{pagination.totalPages}</strong> (
                {pagination.total} enquiries)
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

      <EarlyAccessDetailsModal
        enquiryId={selectedId}
        onClose={() => setSelectedId(null)}
        onUpdated={() => {
          loadOverview();
          loadEnquiries();
        }}
      />
    </PageContainer>
  );
}
