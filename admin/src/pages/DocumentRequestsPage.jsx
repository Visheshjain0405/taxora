import { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  Plus,
  Search,
  Eye,
  Download,
  CheckCircle2,
  XCircle,
  Ban,
  X,
  FileText,
  Clock,
  AlertTriangle,
  Bell,
} from 'lucide-react';
import {
  documentRequestService,
  REQUEST_PRIORITY_META,
  REQUEST_STATUS_META,
  SUBMISSION_STATUS_META,
} from '../services/documentRequestService';
import { DOCUMENT_CATEGORIES, getCategoryMeta } from '../services/documentService';
import { clientService } from '../services/clientService';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { Badge } from '../components/ui/Badge';
import { Pagination } from '../components/ui/Pagination';
import { EmptyState } from '../components/ui/EmptyState';
import { formatDate, formatDateTime, formatFileSize } from '../utils/formatters';

const PAGE_SIZE = 12;

export function DocumentRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    pending: 0,
    submitted: 0,
    underReview: 0,
    revisionRequested: 0,
    approved: 0,
    overdue: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [fyFilter, setFyFilter] = useState('');
  const [dueFilter, setDueFilter] = useState('');
  const [page, setPage] = useState(1);

  // Templates
  const [templateGroups, setTemplateGroups] = useState([]);
  const [allowedTypesList, setAllowedTypesList] = useState(['pdf', 'jpg', 'jpeg', 'png']);

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [clients, setClients] = useState([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [form, setForm] = useState({
    clientId: '',
    templateKey: 'CUSTOM',
    title: '',
    category: 'ITR',
    description: '',
    financialYear: '2025-26',
    assessmentYear: '2026-27',
    dueDate: '',
    priority: 'MEDIUM',
    allowMultipleFiles: false,
    allowedFileTypes: ['pdf', 'jpg', 'jpeg', 'png'],
  });

  // Detail & Review Modal
  const [detailRequest, setDetailRequest] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState('');
  const [rejectingSubId, setRejectingSubId] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [previewData, setPreviewData] = useState(null);
  const [reminderHistory, setReminderHistory] = useState([]);
  const [reminderSummary, setReminderSummary] = useState({
    upcomingRequests: 0,
    overdueRequests: 0,
    requestsWithRemindersSent: 0,
  });
  const [confirmRemind, setConfirmRemind] = useState(false);
  const [remindFeedback, setRemindFeedback] = useState('');

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [res, remSum] = await Promise.all([
        documentRequestService.listAdminRequests({
          page,
          limit: PAGE_SIZE,
          search: search || undefined,
          status: statusFilter || undefined,
          category: categoryFilter || undefined,
          financialYear: fyFilter || undefined,
          dueFilter: dueFilter || undefined,
        }),
        documentRequestService.getReminderSummary().catch(() => null),
      ]);
      setRequests(res.requests || []);
      if (res.summary) setSummary(res.summary);
      if (res.pagination) setPagination(res.pagination);
      if (remSum?.summary) setReminderSummary(remSum.summary);
    } catch (err) {
      setError(err.message || 'Unable to load document requests.');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, categoryFilter, fyFilter, dueFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    documentRequestService
      .getTemplates()
      .then((res) => {
        setTemplateGroups(res.groups || []);
        if (res.allowedFileTypes?.length) setAllowedTypesList(res.allowedFileTypes);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!createOpen) return;
    let active = true;
    clientService
      .getClients({ page: 1, limit: 30, status: 'ACTIVE', search: clientSearch || undefined })
      .then((res) => {
        if (active) setClients(res.clients || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [createOpen, clientSearch]);

  const handleTemplateSelect = (key) => {
    if (key === 'CUSTOM') {
      setForm((prev) => ({ ...prev, templateKey: 'CUSTOM' }));
      return;
    }
    for (const grp of templateGroups) {
      const found = grp.templates.find((t) => t.key === key);
      if (found) {
        setForm((prev) => ({
          ...prev,
          templateKey: found.key,
          title: found.title,
          category: found.category,
          description: found.defaultDescription || prev.description,
        }));
        return;
      }
    }
  };

  const toggleFileType = (ext) => {
    setForm((prev) => {
      const exists = prev.allowedFileTypes.includes(ext);
      const next = exists
        ? prev.allowedFileTypes.filter((x) => x !== ext)
        : [...prev.allowedFileTypes, ext];
      return { ...prev, allowedFileTypes: next.length ? next : prev.allowedFileTypes };
    });
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      await documentRequestService.createRequest(form);
      setCreateOpen(false);
      setForm({
        clientId: '',
        templateKey: 'CUSTOM',
        title: '',
        category: 'ITR',
        description: '',
        financialYear: '2025-26',
        assessmentYear: '2026-27',
        dueDate: '',
        priority: 'MEDIUM',
        allowMultipleFiles: false,
        allowedFileTypes: ['pdf', 'jpg', 'jpeg', 'png'],
      });
      setPage(1);
      loadRequests();
    } catch (err) {
      setCreateError(err.message || 'Failed to create document request.');
    } finally {
      setCreating(false);
    }
  };

  const openDetail = async (id) => {
    setDetailLoading(true);
    setReviewError('');
    setRemindFeedback('');
    setConfirmRemind(false);
    setRejectingSubId('');
    setRejectReason('');
    try {
      const [res, remRes] = await Promise.all([
        documentRequestService.getAdminRequest(id),
        documentRequestService.getReminderHistory(id).catch(() => ({ reminders: [] })),
      ]);
      setDetailRequest(res.request);
      setReminderHistory(remRes?.reminders || []);
    } catch (err) {
      setError(err.message || 'Failed to load request details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSendManualReminder = async () => {
    if (!detailRequest) return;
    setActionLoading('remind');
    setReviewError('');
    setRemindFeedback('');
    try {
      const res = await documentRequestService.sendManualReminder(detailRequest.id);
      setConfirmRemind(false);
      setRemindFeedback(res.message || 'Reminder processed.');
      const remRes = await documentRequestService.getReminderHistory(detailRequest.id).catch(() => null);
      if (remRes?.reminders) setReminderHistory(remRes.reminders);
      loadRequests();
    } catch (err) {
      setConfirmRemind(false);
      setReviewError(err.message || 'Failed to send manual reminder.');
    } finally {
      setActionLoading('');
    }
  };

  const handlePreview = async (subId) => {
    if (!detailRequest) return;
    setReviewError('');
    try {
      const res = await documentRequestService.previewAdminSubmission(detailRequest.id, subId);
      setPreviewData(res);
    } catch (err) {
      setReviewError(err.message || 'Unable to preview submission.');
    }
  };

  const handleDownload = async (subId) => {
    if (!detailRequest) return;
    setReviewError('');
    try {
      const res = await documentRequestService.downloadAdminSubmission(detailRequest.id, subId);
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setReviewError(err.message || 'Unable to download submission.');
    }
  };

  const handleApprove = async (subId) => {
    if (!detailRequest) return;
    setActionLoading(subId);
    setReviewError('');
    try {
      await documentRequestService.approveSubmission(detailRequest.id, subId);
      await openDetail(detailRequest.id);
      loadRequests();
    } catch (err) {
      setReviewError(err.message || 'Failed to approve submission.');
    } finally {
      setActionLoading('');
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!detailRequest || !rejectingSubId) return;
    setActionLoading(rejectingSubId);
    setReviewError('');
    try {
      await documentRequestService.rejectSubmission(detailRequest.id, rejectingSubId, rejectReason);
      setRejectingSubId('');
      setRejectReason('');
      await openDetail(detailRequest.id);
      loadRequests();
    } catch (err) {
      setReviewError(err.message || 'Failed to reject submission.');
    } finally {
      setActionLoading('');
    }
  };

  const handleCancelRequest = async () => {
    if (!detailRequest) return;
    setActionLoading('cancel');
    setReviewError('');
    try {
      await documentRequestService.cancelRequest(detailRequest.id);
      await openDetail(detailRequest.id);
      loadRequests();
    } catch (err) {
      setReviewError(err.message || 'Failed to cancel request.');
    } finally {
      setActionLoading('');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Document Requests"
        subtitle="Request tax & compliance documents from clients and review their submitted files."
        actions={
          <button
            type="button"
            onClick={() => {
              setCreateError('');
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Request
          </button>
        }
      />

      {/* Dashboard Stats */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Total" value={summary.total} icon={ClipboardList} tone="slate" />
        <StatCard label="Pending" value={summary.pending} icon={Clock} tone="amber" />
        <StatCard label="Submitted" value={summary.submitted} icon={FileText} tone="blue" />
        <StatCard label="Under Review" value={summary.underReview} icon={Eye} tone="indigo" />
        <StatCard
          label="Revision Req."
          value={summary.revisionRequested}
          icon={AlertTriangle}
          tone="rose"
        />
        <StatCard label="Approved" value={summary.approved} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Overdue" value={summary.overdue} icon={AlertTriangle} tone="rose" />
      </div>

      {/* Reminder Overview Strip */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/90 bg-white px-5 py-3.5 text-xs shadow-xs">
        <span className="font-semibold text-slate-700">Reminder Tracker:</span>
        <Badge variant="amber">{reminderSummary.upcomingRequests} Upcoming (7d)</Badge>
        <Badge variant="rose">{reminderSummary.overdueRequests} Overdue</Badge>
        <Badge variant="blue">{reminderSummary.requestsWithRemindersSent} Requests Reminded</Badge>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search client or document..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Statuses</option>
          {Object.entries(REQUEST_STATUS_META).map(([val, meta]) => (
            <option key={val} value={val}>
              {meta.label}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Categories</option>
          {DOCUMENT_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>

        <input
          type="text"
          value={fyFilter}
          onChange={(e) => {
            setFyFilter(e.target.value);
            setPage(1);
          }}
          placeholder="FY (e.g. 2025-26)"
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        />

        <select
          value={dueFilter}
          onChange={(e) => {
            setDueFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        >
          <option value="">All Due Dates</option>
          <option value="overdue">Overdue Only</option>
          <option value="upcoming">Due in Next 7 Days</option>
        </select>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        {loading ? (
          <div className="h-64 animate-pulse bg-slate-50" />
        ) : requests.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={ClipboardList}
              title="No document requests found"
              description="Create a new document request to collect files securely from your clients."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Document Requested</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">FY</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Reminder</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((req) => {
                  const statusMeta = REQUEST_STATUS_META[req.status] || {
                    label: req.status,
                    variant: 'slate',
                  };
                  const catMeta = getCategoryMeta(req.category);
                  return (
                    <tr key={req.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900">
                          {req.client?.fullName || 'Client'}
                        </p>
                        <p className="font-mono text-xs text-slate-400">
                          {req.client?.clientId || ''}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-900">{req.title}</p>
                        <p className="font-mono text-xs text-slate-400">
                          {req.requestId} · {req.submissionCount} file(s)
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={catMeta.color}>{catMeta.label}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {req.financialYear || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{formatDate(req.dueDate)}</td>
                      <td className="px-4 py-3.5">
                        <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">
                        {req.lastReminderAt ? (
                          <div>
                            <Badge
                              variant={
                                req.lastReminderStatus === 'SENT'
                                  ? 'emerald'
                                  : req.lastReminderStatus === 'PARTIAL'
                                    ? 'amber'
                                    : 'rose'
                              }
                            >
                              {req.lastReminderStatus}
                            </Badge>
                            <p className="mt-0.5 text-[11px]">{formatDate(req.lastReminderAt)}</p>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500">
                        {formatDate(req.createdAt)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(req.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Review
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pagination.totalPages > 1 && (
        <Pagination
          currentPage={pagination.page}
          totalPages={pagination.totalPages}
          onPageChange={setPage}
        />
      )}

      {/* Create Request Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Create Document Request
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              {createError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {createError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Search &amp; Select Client
                  </label>
                  <input
                    type="text"
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    placeholder="Type client name or ID to filter..."
                    className="mt-1 mb-2 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                  <select
                    required
                    value={form.clientId}
                    onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">-- Choose Client --</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.clientId}) {c.companyName ? `- ${c.companyName}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Document Template
                  </label>
                  <select
                    value={form.templateKey}
                    onChange={(e) => handleTemplateSelect(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="CUSTOM">Custom Document Request</option>
                    {templateGroups.map((grp) => (
                      <optgroup key={grp.group} label={grp.group}>
                        {grp.templates.map((t) => (
                          <option key={t.key} value={t.key}>
                            {t.title}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Request Title
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Form 16 FY 2025-26"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    {DOCUMENT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Financial Year
                  </label>
                  <input
                    type="text"
                    value={form.financialYear}
                    onChange={(e) => setForm({ ...form, financialYear: e.target.value })}
                    placeholder="2025-26"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Assessment Year
                  </label>
                  <input
                    type="text"
                    value={form.assessmentYear}
                    onChange={(e) => setForm({ ...form, assessmentYear: e.target.value })}
                    placeholder="2026-27"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Due Date</label>
                  <input
                    type="date"
                    required
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    {Object.entries(REQUEST_PRIORITY_META).map(([val, meta]) => (
                      <option key={val} value={val}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Instructions for Client
                  </label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Optional notes or instructions..."
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Allowed File Formats
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {allowedTypesList.map((ext) => (
                      <label
                        key={ext}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={form.allowedFileTypes.includes(ext)}
                          onChange={() => toggleFileType(ext)}
                          className="rounded border-slate-300 text-blue-600"
                        />
                        .{ext.toUpperCase()}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.allowMultipleFiles}
                      onChange={(e) =>
                        setForm({ ...form, allowMultipleFiles: e.target.checked })
                      }
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Allow client to upload multiple files for this request
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {creating ? 'Creating...' : 'Send Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail & Review Modal */}
      {(detailRequest || detailLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            {detailLoading || !detailRequest ? (
              <div className="h-48 animate-pulse rounded-xl bg-slate-100" />
            ) : (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {detailRequest.requestId}
                      </span>
                      <Badge
                        variant={
                          REQUEST_STATUS_META[detailRequest.status]?.variant || 'slate'
                        }
                      >
                        {REQUEST_STATUS_META[detailRequest.status]?.label || detailRequest.status}
                      </Badge>
                    </div>
                    <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                      {detailRequest.title}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Client: {detailRequest.client?.fullName} ({detailRequest.client?.clientId})
                      · Due {formatDate(detailRequest.dueDate)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {detailRequest.status !== 'APPROVED' &&
                      detailRequest.status !== 'CANCELLED' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmRemind(true)}
                            disabled={actionLoading === 'remind'}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            <Bell className="h-3.5 w-3.5" />
                            Send Reminder
                          </button>
                          <button
                            type="button"
                            onClick={handleCancelRequest}
                            disabled={actionLoading === 'cancel'}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Cancel Request
                          </button>
                        </>
                      )}
                    <button
                      type="button"
                      onClick={() => setDetailRequest(null)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                {detailRequest.description && (
                  <p className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-700">
                    {detailRequest.description}
                  </p>
                )}

                {reviewError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {reviewError}
                  </div>
                )}

                {remindFeedback && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
                    {remindFeedback}
                  </div>
                )}

                {confirmRemind && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs">
                    <p className="font-medium text-blue-900">
                      Send a manual reminder to {detailRequest.client?.fullName} for "{detailRequest.title}"?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmRemind(false)}
                        className="rounded-lg px-3 py-1 font-semibold text-slate-600 hover:bg-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSendManualReminder}
                        disabled={actionLoading === 'remind'}
                        className="rounded-lg bg-blue-600 px-3 py-1 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        {actionLoading === 'remind' ? 'Sending...' : 'Confirm Send'}
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Client Submissions ({detailRequest.submissions?.length || 0})
                  </h4>
                  {!detailRequest.submissions?.length ? (
                    <p className="mt-2 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                      No files have been submitted by the client yet.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {detailRequest.submissions.map((sub) => {
                        const subMeta = SUBMISSION_STATUS_META[sub.status] || {
                          label: sub.status,
                          variant: 'slate',
                        };
                        const canReview =
                          sub.status === 'SUBMITTED' || sub.status === 'UNDER_REVIEW';
                        return (
                          <div
                            key={sub.id}
                            className="rounded-xl border border-slate-200 p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <div className="flex items-center gap-2">
                                  <p className="text-sm font-semibold text-slate-900">
                                    {sub.fileName}
                                  </p>
                                  <Badge variant={subMeta.variant}>{subMeta.label}</Badge>
                                </div>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {formatFileSize(sub.fileSize)} · Uploaded{' '}
                                  {formatDateTime(sub.uploadedAt)}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {sub.previewSupported && (
                                  <button
                                    type="button"
                                    onClick={() => handlePreview(sub.id)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    Preview
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDownload(sub.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Download
                                </button>
                                {canReview && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleApprove(sub.id)}
                                      disabled={actionLoading === sub.id}
                                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRejectingSubId(sub.id);
                                        setRejectReason('');
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                      Reject
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            {sub.rejectionReason && (
                              <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                                <strong>Rejection Reason:</strong> {sub.rejectionReason}
                              </div>
                            )}

                            {rejectingSubId === sub.id && (
                              <form
                                onSubmit={handleRejectSubmit}
                                className="rounded-xl border border-rose-200 bg-rose-50/50 p-3 space-y-2"
                              >
                                <label className="block text-xs font-semibold text-rose-900">
                                  Mandatory Rejection Reason (sent to client)
                                </label>
                                <textarea
                                  required
                                  minLength={3}
                                  rows={2}
                                  value={rejectReason}
                                  onChange={(e) => setRejectReason(e.target.value)}
                                  placeholder="Explain what needs to be corrected..."
                                  className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs focus:border-rose-400 focus:outline-none"
                                />
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setRejectingSubId('')}
                                    className="rounded-lg px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={actionLoading === sub.id}
                                    className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                                  >
                                    Confirm Rejection
                                  </button>
                                </div>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Reminder History */}
                <div className="border-t border-slate-100 pt-4">
                  <h4 className="text-sm font-bold text-slate-900">
                    Reminder History ({reminderHistory.length})
                  </h4>
                  {reminderHistory.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">
                      No reminders have been sent for this request yet.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {reminderHistory.map((rem) => (
                        <div
                          key={rem.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-800">
                                {rem.reminderType} #{rem.sequenceNumber}
                              </span>
                              <Badge
                                variant={
                                  rem.deliveryStatus === 'SENT'
                                    ? 'emerald'
                                    : rem.deliveryStatus === 'PARTIAL'
                                      ? 'amber'
                                      : 'rose'
                                }
                              >
                                {rem.deliveryStatus}
                              </Badge>
                              <span className="text-[11px] text-slate-500">
                                by {rem.initiatedBy}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              Scheduled: {formatDate(rem.scheduledFor)}
                              {rem.sentAt ? ` · Sent: ${formatDateTime(rem.sentAt)}` : ''}
                              {` · Email: ${rem.emailStatus} · In-App: ${rem.inAppStatus}`}
                            </p>
                            {rem.errorDetails && (
                              <p className="mt-0.5 text-[11px] text-rose-600">
                                Failure: {rem.errorDetails}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Signed URL Preview Modal */}
      {previewData && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/70 p-4">
          <div className="flex h-[85vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <p className="text-sm font-bold text-slate-900">{previewData.fileName}</p>
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 p-2">
              {previewData.fileType === 'pdf' ? (
                <iframe
                  src={previewData.url}
                  title={previewData.fileName}
                  className="h-full w-full rounded-lg bg-white"
                />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <img
                    src={previewData.url}
                    alt={previewData.fileName}
                    className="max-h-full max-w-full rounded-lg object-contain"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
