import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Clock,
  UploadCloud,
  UserPlus,
  Pencil,
  Power,
  Download,
  Trash2,
  Eye,
  LogIn,
  LogOut,
  FilePlus,
  Archive,
  RotateCcw,
  AlertTriangle,
  ShieldCheck,
  CalendarDays,
  Filter,
} from 'lucide-react';
import { ACTION_TYPE_OPTIONS, activityService } from '../services/activityService';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { SearchBar } from '../components/ui/SearchBar';
import { Badge } from '../components/ui/Badge';
import { Pagination } from '../components/ui/Pagination';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { formatDateTime } from '../utils/formatters';

const PAGE_SIZE = 12;

const ACTION_META = {
  ADMIN_LOGIN: { icon: LogIn, variant: 'blue', label: 'Admin Sign In' },
  ADMIN_LOGOUT: { icon: LogOut, variant: 'slate', label: 'Admin Sign Out' },
  CREATE_CLIENT: { icon: UserPlus, variant: 'emerald', label: 'Client Created' },
  UPDATE_CLIENT: { icon: Pencil, variant: 'indigo', label: 'Client Updated' },
  STATUS_CLIENT: { icon: Power, variant: 'amber', label: 'Client Status' },
  ARCHIVE_CLIENT: { icon: Archive, variant: 'rose', label: 'Client Archived' },
  CREATE_DOCUMENT: { icon: FilePlus, variant: 'blue', label: 'Document Created' },
  UPDATE_DOCUMENT: { icon: Pencil, variant: 'indigo', label: 'Metadata Updated' },
  ARCHIVE_DOCUMENT: { icon: Archive, variant: 'amber', label: 'Document Archived' },
  RESTORE_DOCUMENT: { icon: RotateCcw, variant: 'emerald', label: 'Document Restored' },
  UPLOAD_DOCUMENT_FILE: { icon: UploadCloud, variant: 'emerald', label: 'File Uploaded' },
  VIEW_DOCUMENT: { icon: Eye, variant: 'blue', label: 'Document Previewed' },
  DOWNLOAD_DOCUMENT: { icon: Download, variant: 'cyan', label: 'File Downloaded' },
  DOWNLOAD_DOCUMENT_FILE: { icon: Download, variant: 'cyan', label: 'File Downloaded' },
  DELETE_DOCUMENT_FILE: { icon: Trash2, variant: 'rose', label: 'File Deleted' },
  DOCUMENT_UPLOAD_FAILED: { icon: AlertTriangle, variant: 'rose', label: 'Upload Failed' },
};

export function ActivityLogsPage() {
  const [logs, setLogs] = useState([]);
  const [actors, setActors] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0 });
  const [summary, setSummary] = useState({
    totalEvents: 0,
    todayEvents: 0,
    uploadEvents: 0,
    authEvents: 0,
  });

  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [actionType, setActionType] = useState('all');
  const [userId, setUserId] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const [selectedLog, setSelectedLog] = useState(null);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await activityService.getActivityLogs({
        page,
        limit: PAGE_SIZE,
        search: debouncedSearch,
        actionType,
        userId,
        startDate,
        endDate,
      });
      setLogs(res.logs || []);
      setActors(res.actors || []);
      setPagination(res.pagination || { page, limit: PAGE_SIZE, total: 0 });
      if (res.summary) setSummary(res.summary);
      setHasLoadedOnce(true);
    } catch (err) {
      setError(err.message || 'Failed to load activity logs.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, actionType, userId, startDate, endDate]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setActionType('all');
    setUserId('all');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    actionType !== 'all' ||
    userId !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity & Audit Logs"
        subtitle="Immutable audit trail of authentication, client updates, and Google Cloud Storage document operations."
      />

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Audit Events"
          value={summary.totalEvents}
          subtext="Recorded for your firm"
          icon={Activity}
          iconClassName="bg-blue-50 text-blue-600"
        />
        <StatCard
          label="Today's Activity"
          value={summary.todayEvents}
          subtext="Events since midnight"
          icon={CalendarDays}
          iconClassName="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          label="Vault File Actions"
          value={summary.uploadEvents}
          subtext="Uploads, previews & downloads"
          icon={UploadCloud}
          iconClassName="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          label="Auth Sessions"
          value={summary.authEvents}
          subtext="Admin sign-ins & sign-outs"
          icon={ShieldCheck}
          iconClassName="bg-amber-50 text-amber-600"
        />
      </div>

      {/* Filters Toolbar */}
      <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search user, action, client, or TXD ID..."
              ariaLabel="Search activity logs"
            />
          </div>

          <div className="flex items-center gap-2 md:col-span-3">
            <Filter className="h-4 w-4 shrink-0 text-slate-400" />
            <select
              value={actionType}
              onChange={(e) => {
                setActionType(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
              aria-label="Filter by action type"
            >
              <option value="all">All Action Types</option>
              {ACTION_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={userId}
              onChange={(e) => {
                setUserId(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
              aria-label="Filter by user"
            >
              <option value="all">All Users</option>
              {actors.map((actor) => (
                <option key={actor.id} value={actor.id}>
                  {actor.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 md:col-span-3">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              aria-label="Start date"
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              aria-label="End date"
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
          <div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Reset filters
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {loading && hasLoadedOnce && (
              <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            )}
            <span>
              <span className="font-semibold text-slate-800">{pagination.total}</span> matching{' '}
              {pagination.total === 1 ? 'event' : 'events'}
            </span>
          </div>
        </div>
      </div>

      {/* Logs Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        {loading && !hasLoadedOnce ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : error ? (
          <div className="px-6 py-12 text-center text-sm text-rose-600">{error}</div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No activity logs found"
            description={
              hasActiveFilters
                ? 'Try clearing your search or adjusting date and action filters.'
                : 'Audit events will appear here as your team manages clients and documents.'
            }
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear Filters
                </button>
              ) : null
            }
          />
        ) : (
          <div className={`overflow-x-auto transition-opacity ${loading ? 'opacity-60' : 'opacity-100'}`}>
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Actor</th>
                  <th className="px-5 py-3.5">Action</th>
                  <th className="px-5 py-3.5">Client</th>
                  <th className="px-5 py-3.5">Document</th>
                  <th className="px-5 py-3.5">Timestamp</th>
                  <th className="px-5 py-3.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => {
                  const meta = ACTION_META[log.actionType] || {
                    icon: Activity,
                    variant: 'slate',
                    label: log.action,
                  };
                  const Icon = meta.icon;
                  return (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className="cursor-pointer transition hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">{log.userName}</p>
                        <p className="text-xs text-slate-400">
                          {log.userEmail || log.userRole}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <Badge variant={meta.variant}>
                          <Icon className="h-3 w-3" />
                          {meta.label}
                        </Badge>
                        <p className="mt-1 text-xs text-slate-600">{log.action}</p>
                      </td>

                      <td className="px-5 py-4" onClick={(e) => e.stopPropagation()}>
                        {log.clientId ? (
                          <Link
                            to={`/clients/${log.clientId}`}
                            className="font-medium text-slate-700 hover:text-blue-600"
                          >
                            {log.clientName}
                          </Link>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-5 py-4" onClick={(e) => e.stopPropagation()}>
                        {log.documentId ? (
                          <Link
                            to={`/documents/${log.documentId}`}
                            className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-blue-600 hover:bg-blue-50"
                          >
                            {log.documentRefId || 'View Document'}
                          </Link>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {formatDateTime(log.createdAt)}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLog(log);
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                          title="Inspect event"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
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

      {/* Activity Details Modal */}
      <Modal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Audit Event Details"
        subtitle={selectedLog ? formatDateTime(selectedLog.createdAt) : ''}
        maxWidth="max-w-lg"
        footer={
          <button
            type="button"
            onClick={() => setSelectedLog(null)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        }
      >
        {selectedLog && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
              <p className="text-xs font-semibold text-slate-400">Event Description</p>
              <p className="mt-1 font-semibold text-slate-900">{selectedLog.action}</p>
              {selectedLog.details && (
                <p className="mt-1 text-xs text-slate-600">{selectedLog.details}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-400">Actor</p>
                <p className="mt-0.5 font-medium text-slate-900">{selectedLog.userName}</p>
                <p className="text-xs text-slate-500">
                  {selectedLog.userEmail || selectedLog.userRole}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400">Category</p>
                <div className="mt-1">
                  <Badge variant={ACTION_META[selectedLog.actionType]?.variant || 'slate'}>
                    {ACTION_META[selectedLog.actionType]?.label || selectedLog.action}
                  </Badge>
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400">Related Client</p>
                {selectedLog.clientId ? (
                  <Link
                    to={`/clients/${selectedLog.clientId}`}
                    onClick={() => setSelectedLog(null)}
                    className="mt-0.5 block font-medium text-blue-600 hover:underline"
                  >
                    {selectedLog.clientName}
                  </Link>
                ) : (
                  <p className="mt-0.5 text-slate-500">—</p>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400">Related Document</p>
                {selectedLog.documentId ? (
                  <Link
                    to={`/documents/${selectedLog.documentId}`}
                    onClick={() => setSelectedLog(null)}
                    className="mt-0.5 block font-mono text-xs font-semibold text-blue-600 hover:underline"
                  >
                    {selectedLog.documentRefId || 'View Document'}
                  </Link>
                ) : (
                  <p className="mt-0.5 text-slate-500">—</p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
