import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  UserPlus,
  Eye,
  Pencil,
  Power,
  Trash2,
  Filter,
  Building2,
  Users,
  RotateCcw,
} from 'lucide-react';
import { clientService } from '../services/clientService';
import { useTaxora } from '../context/TaxoraContext';
import { PageHeader } from '../components/ui/PageHeader';
import { SearchBar } from '../components/ui/SearchBar';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Badge } from '../components/ui/Badge';
import { Pagination } from '../components/ui/Pagination';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { ClientFormModal } from '../components/clients/ClientFormModal';
import { formatDate, getInitials } from '../utils/formatters';

const PAGE_SIZE = 8;

export function ClientsPage() {
  const { showToast } = useTaxora();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialSearch = searchParams.get('search') || '';
  const initialType = searchParams.get('clientType') || 'all';
  const initialStatus = searchParams.get('status') || 'all';
  const initialPage = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

  const [clients, setClients] = useState([]);
  const [pagination, setPagination] = useState({ page: initialPage, limit: PAGE_SIZE, total: 0 });
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch.trim());
  const [typeFilter, setTypeFilter] = useState(initialType);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [page, setPage] = useState(initialPage);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedSearch) next.set('search', debouncedSearch);
    if (typeFilter !== 'all') next.set('clientType', typeFilter);
    if (statusFilter !== 'all') next.set('status', statusFilter);
    if (page > 1) next.set('page', String(page));
    setSearchParams(next, { replace: true });
  }, [debouncedSearch, typeFilter, statusFilter, page, setSearchParams]);

  const fetchClients = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await clientService.getClients({
        page,
        limit: PAGE_SIZE,
        search: debouncedSearch,
        status: statusFilter,
        clientType: typeFilter,
      });
      setClients(res.clients || []);
      setPagination(res.pagination || { page, limit: PAGE_SIZE, total: 0 });
      setHasLoadedOnce(true);
    } catch (err) {
      setError(err.message || 'Failed to load clients.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, typeFilter]);

  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setTypeFilter('all');
    setStatusFilter('all');
    setPage(1);
  };

  const applyQuickFilter = (preset) => {
    setPage(1);
    if (preset === 'ALL') {
      setStatusFilter('all');
      setTypeFilter('all');
    } else if (preset === 'ACTIVE' || preset === 'INACTIVE') {
      setStatusFilter(preset);
    } else if (preset === 'INDIVIDUAL' || preset === 'BUSINESS') {
      setTypeFilter(preset);
    }
  };

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  const handleOpenCreate = () => {
    setEditingClient(null);
    setModalOpen(true);
  };

  const handleOpenEdit = async (clientRow) => {
    try {
      const res = await clientService.getClientById(clientRow.id);
      setEditingClient(res.client);
      setModalOpen(true);
    } catch (err) {
      showToast(err.message || 'Unable to load client details for editing.', 'error');
    }
  };

  const handleFormSubmit = async (data) => {
    if (editingClient) {
      await clientService.updateClient(editingClient.id, data);
      showToast(`Client "${data.fullName}" updated.`);
    } else {
      await clientService.createClient(data);
      showToast(`Client "${data.fullName}" added.`);
      setPage(1);
    }
    await fetchClients();
  };

  const handleToggleStatus = async (clientRow) => {
    try {
      const res = await clientService.toggleClientStatus(clientRow.id);
      showToast(
        `${clientRow.fullName} marked as ${res.client.status === 'ACTIVE' ? 'Active' : 'Inactive'}.`,
        'info'
      );
      await fetchClients();
    } catch (err) {
      showToast(err.message || 'Failed to update client status.', 'error');
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    try {
      await clientService.archiveClient(archiveTarget.id);
      showToast(`Client "${archiveTarget.fullName}" archived.`, 'info');
      setArchiveTarget(null);
      await fetchClients();
    } catch (err) {
      showToast(err.message || 'Failed to archive client.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Client Directory"
        subtitle="Manage client entities, contact details, and compliance status across your firm."
        actions={
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
          >
            <UserPlus className="h-4 w-4" />
            Add Client
          </button>
        }
      />

      {/* Search & Filter Toolbar */}
      <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search by full name, email, phone, company, or Client ID..."
              ariaLabel="Search clients"
            />
          </div>

          <div className="flex items-center gap-2 md:col-span-3">
            <Filter className="h-4 w-4 shrink-0 text-slate-400" />
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              aria-label="Filter by client type"
            >
              <option value="all">All Client Types</option>
              <option value="INDIVIDUAL">Individual</option>
              <option value="BUSINESS">Business</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              aria-label="Filter by status"
            >
              <option value="all">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        {/* Quick Filter Chips & Matching Count */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'ALL', label: 'All Clients', active: statusFilter === 'all' && typeFilter === 'all' },
              { key: 'ACTIVE', label: 'Active', active: statusFilter === 'ACTIVE' },
              { key: 'INACTIVE', label: 'Inactive', active: statusFilter === 'INACTIVE' },
              { key: 'INDIVIDUAL', label: 'Individual', active: typeFilter === 'INDIVIDUAL' },
              { key: 'BUSINESS', label: 'Business', active: typeFilter === 'BUSINESS' },
            ].map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => applyQuickFilter(chip.key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  chip.active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {chip.label}
              </button>
            ))}

            {(debouncedSearch || statusFilter !== 'all' || typeFilter !== 'all') && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            {loading && hasLoadedOnce && (
              <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            )}
            <span>
              <span className="font-semibold text-slate-800">{pagination.total}</span> matching{' '}
              {pagination.total === 1 ? 'client' : 'clients'}
            </span>
          </div>
        </div>
      </div>

      {/* Clients Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        {loading && !hasLoadedOnce ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : error ? (
          <div className="px-6 py-12 text-center text-sm text-rose-600">{error}</div>
        ) : clients.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No clients match your criteria"
            description={
              debouncedSearch || typeFilter !== 'all' || statusFilter !== 'all'
                ? 'Try clearing your search term or switching filters.'
                : 'Add your first client to start managing your CA practice.'
            }
            action={
              debouncedSearch || typeFilter !== 'all' || statusFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear Search &amp; Filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <UserPlus className="h-4 w-4" />
                  Add Client
                </button>
              )
            }
          />
        ) : (
          <div className={`overflow-x-auto transition-opacity ${loading ? 'opacity-60' : 'opacity-100'}`}>
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Client ID</th>
                  <th className="px-5 py-3.5">Client Name</th>
                  <th className="px-5 py-3.5">Email &amp; Phone</th>
                  <th className="px-5 py-3.5">Client Type</th>
                  <th className="px-5 py-3.5">Docs</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Created Date</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clients.map((client) => (
                  <tr key={client.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">
                        {client.clientId}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white">
                          {getInitials(client.fullName)}
                        </div>
                        <div className="min-w-0">
                          <Link
                            to={`/clients/${client.id}`}
                            className="font-semibold text-slate-900 hover:text-blue-600"
                          >
                            {client.fullName}
                          </Link>
                          {client.companyName && (
                            <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                              <Building2 className="h-3 w-3 shrink-0 text-slate-400" />
                              <span className="max-w-[170px] truncate">{client.companyName}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <p className="text-sm text-slate-800">{client.email}</p>
                      <p className="text-xs text-slate-500">{client.phone}</p>
                    </td>

                    <td className="px-5 py-4">
                      <Badge variant={client.clientType === 'BUSINESS' ? 'indigo' : 'blue'}>
                        {client.clientType === 'BUSINESS' ? 'Business' : 'Individual'}
                      </Badge>
                    </td>

                    <td className="px-5 py-4 font-semibold text-slate-700">
                      {client.totalDocuments ?? 0}
                    </td>

                    <td className="px-5 py-4">
                      <StatusBadge status={client.status} />
                    </td>

                    <td className="px-5 py-4 text-xs text-slate-500">
                      {formatDate(client.createdAt)}
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/clients/${client.id}`}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600"
                          title="View details"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(client)}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                          title="Edit client"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(client)}
                          className={`rounded-lg p-1.5 transition ${
                            client.status === 'ACTIVE'
                              ? 'text-emerald-600 hover:bg-amber-50 hover:text-amber-600'
                              : 'text-slate-400 hover:bg-emerald-50 hover:text-emerald-600'
                          }`}
                          title={
                            client.status === 'ACTIVE' ? 'Deactivate client' : 'Activate client'
                          }
                        >
                          <Power className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setArchiveTarget(client)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                          title="Archive client"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={pagination.page}
          totalItems={pagination.total}
          pageSize={pagination.limit}
          onPageChange={setPage}
        />
      </div>

      <ClientFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        initialData={editingClient}
        onSubmit={handleFormSubmit}
      />

      <Modal
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="Archive Client"
        subtitle="Archived clients are hidden from active listings."
        maxWidth="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setArchiveTarget(null)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmArchive}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
            >
              Archive Client
            </button>
          </>
        }
      >
        {archiveTarget && (
          <p className="text-sm text-slate-600">
            Are you sure you want to archive{' '}
            <span className="font-semibold text-slate-900">{archiveTarget.fullName}</span> (
            <span className="font-mono text-xs">{archiveTarget.clientId}</span>)?
          </p>
        )}
      </Modal>
    </div>
  );
}
