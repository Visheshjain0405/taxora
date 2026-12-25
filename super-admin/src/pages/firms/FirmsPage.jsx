import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Eye, Plus, RefreshCw, Search } from 'lucide-react';
import { PageContainer } from '../../components/common/PageContainer';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Dropdown } from '../../components/common/Dropdown';
import { DataTable } from '../../components/common/DataTable';
import { StatusBadge } from '../../components/common/StatusBadge';
import { CreateFirmModal } from '../../components/firms/CreateFirmModal';
import { EditFirmModal } from '../../components/firms/EditFirmModal';
import { FirmDetailsModal } from '../../components/firms/FirmDetailsModal';
import { superAdminFirmsService } from '../../services/superAdminFirmsService';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/formatters';

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'ACTIVE', label: 'ACTIVE' },
  { value: 'TRIAL', label: 'TRIAL' },
  { value: 'SUSPENDED', label: 'SUSPENDED' },
  { value: 'DISABLED', label: 'DISABLED' },
];

const SORT_OPTIONS = [
  { value: 'desc', label: 'Newest First' },
  { value: 'asc', label: 'Oldest First' },
];

export function FirmsPage() {
  const { showToast } = useToast();
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  const [firms, setFirms] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedFirmId, setSelectedFirmId] = useState(null);
  const [editingFirm, setEditingFirm] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadFirms = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await superAdminFirmsService.listFirms({
        page,
        limit: 10,
        search: debouncedSearch,
        status: statusFilter,
        sort: sortOrder,
      });
      setFirms(res.items || []);
      setPagination(res.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Unable to load CA firms.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, sortOrder]);

  useEffect(() => {
    loadFirms();
  }, [loadFirms]);

  const handleFirmCreated = (res) => {
    setCreateOpen(false);
    const code = res?.firm?.firmCode || '';
    const emailStatus = res?.invitation?.emailStatus || 'NOT_CONFIGURED';
    const inviteMsg =
      emailStatus === 'SENT'
        ? 'Admin invitation email sent.'
        : emailStatus === 'FAILED'
          ? 'Admin invitation email failed (you can resend from Firm Details).'
          : 'Admin account created in INVITED state (email not configured).';
    showToast(`Firm ${code} provisioned. ${inviteMsg}`);
    setPage(1);
    loadFirms();
  };

  const handleFirmEdited = (updatedFirm) => {
    setEditingFirm(null);
    showToast(`Firm ${updatedFirm?.firmCode || ''} profile updated.`);
    loadFirms();
    if (selectedFirmId && updatedFirm?.id === selectedFirmId) {
      const id = selectedFirmId;
      setSelectedFirmId(null);
      setTimeout(() => setSelectedFirmId(id), 0);
    }
  };

  const columns = [
    {
      key: 'firmName',
      label: 'Firm Name',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.firmName}</p>
          <p className="text-xs text-slate-500">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'firmCode',
      label: 'Firm Code',
      render: (row) => <span className="font-mono text-xs font-semibold text-slate-700">{row.firmCode}</span>,
    },
    {
      key: 'phone',
      label: 'Phone',
      render: (row) => <span className="text-slate-600">{row.phone || '—'}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'createdAt',
      label: 'Created Date',
      render: (row) => <span className="text-slate-500">{formatDate(row.createdAt)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setSelectedFirmId(row.id)}
          aria-label={`View details for ${row.firmName}`}
        >
          <Eye className="h-3.5 w-3.5" />
          <span>View Details</span>
        </Button>
      ),
    },
  ];

  const totalPages = Math.max(1, pagination.totalPages || 1);

  return (
    <PageContainer>
      <PageHeader
        title="CA Firms"
        description="Provision, inspect, and manage CA firm tenants on the Taxora platform."
        badge={`${pagination.total} Total`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={loadFirms} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>Add Firm</span>
            </Button>
          </>
        }
      />

      <div className="grid gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <Input
          id="firms-search"
          icon={Search}
          placeholder="Search by firm name, code, or email..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          className="sm:col-span-2"
        />
        <Dropdown
          id="firms-status-filter"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          options={STATUS_OPTIONS}
          aria-label="Filter by status"
        />
        <Dropdown
          id="firms-sort-order"
          value={sortOrder}
          onChange={(e) => {
            setSortOrder(e.target.value);
            setPage(1);
          }}
          options={SORT_OPTIONS}
          aria-label="Sort by creation date"
        />
      </div>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 text-rose-600" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={loadFirms}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            data={firms}
            loading={loading}
            emptyTitle="No CA firms found"
            emptyDescription="Try adjusting your search query or status filter, or provision a new firm."
          />

          {!loading && pagination.total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-600 shadow-xs">
              <span>
                Showing page <strong>{pagination.page}</strong> of <strong>{totalPages}</strong> (
                {pagination.total} firms)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <CreateFirmModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={handleFirmCreated}
      />

      <FirmDetailsModal
        firmId={selectedFirmId}
        onClose={() => setSelectedFirmId(null)}
        onEditFirm={(firm) => setEditingFirm(firm)}
        onFirmUpdated={loadFirms}
      />

      <EditFirmModal
        firm={editingFirm}
        onClose={() => setEditingFirm(null)}
        onSaved={handleFirmEdited}
      />
    </PageContainer>
  );
}
