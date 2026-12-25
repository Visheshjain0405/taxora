import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Eye,
  MessageSquarePlus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { Pagination } from '../components/ui/Pagination';
import { feedbackService } from '../services/feedbackService';
import { useTaxora } from '../context/TaxoraContext';

const CATEGORY_OPTIONS = [
  { value: 'BUG_REPORT', label: 'Bug Report' },
  { value: 'FEATURE_REQUEST', label: 'Feature Request' },
  { value: 'IMPROVEMENT', label: 'Improvement' },
  { value: 'GENERAL_FEEDBACK', label: 'General Feedback' },
];

const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
];

const STATUS_FILTER_OPTIONS = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'NEW', label: 'New' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'PLANNED', label: 'Planned' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'DECLINED', label: 'Declined' },
];

const STATUS_STYLE_MAP = {
  NEW: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  UNDER_REVIEW: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  PLANNED: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  IN_PROGRESS: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  COMPLETED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  DECLINED: 'bg-slate-100 text-slate-700 ring-slate-500/20',
};

const PRIORITY_STYLE_MAP = {
  LOW: 'bg-slate-100 text-slate-700',
  MEDIUM: 'bg-blue-50 text-blue-700',
  HIGH: 'bg-amber-50 text-amber-700',
  CRITICAL: 'bg-rose-50 text-rose-700',
};

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatEnumLabel(value) {
  return String(value || '')
    .toLowerCase()
    .split('_')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

export function FeedbackPage() {
  const { showToast } = useTaxora();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'FEATURE_REQUEST',
    priority: 'MEDIUM',
  });
  const [formErrors, setFormErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [detailId, setDetailId] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailItem, setDetailItem] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await feedbackService.listFeedback({
        page,
        limit: 10,
        search: debouncedSearch,
        status: statusFilter,
        category: categoryFilter,
      });
      setItems(res.feedback || []);
      setPagination(res.pagination || { page: 1, limit: 10, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Unable to load feedback submissions.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, categoryFilter]);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  const openDetails = async (id) => {
    setDetailId(id);
    setDetailLoading(true);
    setDetailError('');
    setDetailItem(null);
    try {
      const res = await feedbackService.getFeedbackById(id);
      setDetailItem(res.feedback || null);
    } catch (err) {
      setDetailError(err.message || 'Unable to load feedback details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const validateForm = () => {
    const next = {};
    const title = form.title.trim();
    const description = form.description.trim();
    if (title.length < 3 || title.length > 150) {
      next.title = 'Title must be between 3 and 150 characters.';
    }
    if (description.length < 10 || description.length > 4000) {
      next.description = 'Description must be between 10 and 4000 characters.';
    }
    if (!CATEGORY_OPTIONS.some((c) => c.value === form.category)) {
      next.category = 'Select a valid category.';
    }
    if (!PRIORITY_OPTIONS.some((p) => p.value === form.priority)) {
      next.priority = 'Select a valid priority.';
    }
    setFormErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!validateForm()) return;

    setSubmitting(true);
    setSubmitError('');
    try {
      await feedbackService.createFeedback({
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        priority: form.priority,
      });
      showToast('Thank you! Your feedback has been submitted.');
      setCreateOpen(false);
      setForm({
        title: '',
        description: '',
        category: 'FEATURE_REQUEST',
        priority: 'MEDIUM',
      });
      setPage(1);
      loadFeedback();
    } catch (err) {
      setSubmitError(err.message || 'Unable to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Feedback & Feature Requests"
        subtitle="Report bugs, suggest improvements, and track updates from the Taxora product team."
        actions={
          <>
            <button
              type="button"
              onClick={loadFeedback}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setFormErrors({});
                setSubmitError('');
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              <MessageSquarePlus className="h-4 w-4" />
              Submit Feedback
            </button>
          </>
        }
      />

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search feedback title or description..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full rounded-xl border border-slate-200 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
        >
          {STATUS_FILTER_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
        >
          <option value="ALL">All Categories</option>
          {CATEGORY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Table / States */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center py-14 text-sm text-slate-500">
            Loading your firm&apos;s feedback submissions...
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <AlertCircle className="h-8 w-8 text-rose-500" />
            <p className="mt-2 text-sm font-semibold text-slate-900">{error}</p>
            <button
              type="button"
              onClick={loadFeedback}
              className="mt-3 rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={MessageSquarePlus}
            title="No feedback submissions yet"
            description="Share bug reports, workflow improvements, or feature ideas directly with the Taxora team."
            action={
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <MessageSquarePlus className="h-4 w-4" />
                Submit First Feedback
              </button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Title</th>
                    <th className="px-5 py-3.5">Category</th>
                    <th className="px-5 py-3.5">Priority</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Submitted</th>
                    <th className="px-5 py-3.5">Last Updated</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{item.title}</p>
                        {item.adminResponse && (
                          <p className="mt-0.5 text-xs text-blue-600">Response received</p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium text-slate-700">
                        {formatEnumLabel(item.category)}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            PRIORITY_STYLE_MAP[item.priority] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {formatEnumLabel(item.priority)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                            STATUS_STYLE_MAP[item.status] ||
                            'bg-slate-100 text-slate-700 ring-slate-500/20'
                          }`}
                        >
                          {formatEnumLabel(item.status)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">
                        {formatDate(item.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">
                        {formatDate(item.updatedAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openDetails(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={pagination.page}
              totalItems={pagination.total}
              pageSize={pagination.limit}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      {/* Submit Feedback Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-feedback-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 id="submit-feedback-title" className="font-display text-base font-bold text-slate-900">
                  Submit Feedback or Feature Request
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Do not include sensitive client financial documents or passwords.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                disabled={submitting}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5" noValidate>
              {submitError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div>
                <label htmlFor="fb-title" className="mb-1 block text-xs font-semibold text-slate-700">
                  Title *
                </label>
                <input
                  id="fb-title"
                  type="text"
                  value={form.title}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, title: e.target.value }));
                    if (formErrors.title) setFormErrors((p) => ({ ...p, title: '' }));
                  }}
                  placeholder="Concise summary of your feedback or request"
                  disabled={submitting}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                />
                {formErrors.title && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.title}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="fb-category" className="mb-1 block text-xs font-semibold text-slate-700">
                    Category *
                  </label>
                  <select
                    id="fb-category"
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                    disabled={submitting}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fb-priority" className="mb-1 block text-xs font-semibold text-slate-700">
                    Priority
                  </label>
                  <select
                    id="fb-priority"
                    value={form.priority}
                    onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
                    disabled={submitting}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    {PRIORITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="fb-description" className="mb-1 block text-xs font-semibold text-slate-700">
                  Description *
                </label>
                <textarea
                  id="fb-description"
                  rows={4}
                  value={form.description}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, description: e.target.value }));
                    if (formErrors.description) setFormErrors((p) => ({ ...p, description: '' }));
                  }}
                  placeholder="Describe the issue, workflow improvement, or feature idea in detail..."
                  disabled={submitting}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
                />
                {formErrors.description && (
                  <p className="mt-1 text-xs text-rose-600">{formErrors.description}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  disabled={submitting}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit Feedback'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Feedback Details Modal */}
      {detailId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fb-detail-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h3 id="fb-detail-title" className="font-display text-base font-bold text-slate-900">
                Feedback Details
              </h3>
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 px-6 py-5">
              {detailLoading ? (
                <p className="py-6 text-center text-xs text-slate-500">Loading feedback details...</p>
              ) : detailError ? (
                <p className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{detailError}</p>
              ) : detailItem ? (
                <>
                  <div>
                    <h4 className="text-base font-bold text-slate-900">{detailItem.title}</h4>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                        {formatEnumLabel(detailItem.category)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          PRIORITY_STYLE_MAP[detailItem.priority] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {formatEnumLabel(detailItem.priority)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-medium ring-1 ring-inset ${
                          STATUS_STYLE_MAP[detailItem.status] ||
                          'bg-slate-100 text-slate-700 ring-slate-500/20'
                        }`}
                      >
                        {formatEnumLabel(detailItem.status)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-sm whitespace-pre-wrap text-slate-700">
                    {detailItem.description}
                  </div>

                  <div className="text-xs text-slate-500">
                    Submitted on {formatDate(detailItem.createdAt)} · Last updated{' '}
                    {formatDate(detailItem.updatedAt)}
                  </div>

                  {detailItem.adminResponse ? (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-blue-800">
                        Taxora Team Response
                      </p>
                      <p className="mt-1.5 text-sm whitespace-pre-wrap text-slate-800">
                        {detailItem.adminResponse}
                      </p>
                      {detailItem.respondedAt && (
                        <p className="mt-1 text-[11px] text-blue-700">
                          Updated {formatDate(detailItem.respondedAt)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-500">
                      No response from the Taxora team yet.
                    </p>
                  )}
                </>
              ) : null}
            </div>

            <div className="flex justify-end border-t border-slate-100 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setDetailId(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

