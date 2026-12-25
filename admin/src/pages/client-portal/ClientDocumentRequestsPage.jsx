import { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  Upload,
  Eye,
  Download,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileText,
  X,
} from 'lucide-react';
import {
  documentRequestService,
  REQUEST_STATUS_META,
  SUBMISSION_STATUS_META,
} from '../../services/documentRequestService';
import { getCategoryMeta } from '../../services/documentService';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatDate, formatDateTime, formatFileSize } from '../../utils/formatters';

const STATUS_TABS = [
  { id: '', label: 'All' },
  { id: 'PENDING', label: 'Pending' },
  { id: 'OVERDUE', label: 'Overdue' },
  { id: 'REVISION_REQUESTED', label: 'Revision Requested' },
  { id: 'SUBMITTED', label: 'Submitted' },
  { id: 'APPROVED', label: 'Approved' },
];

export function ClientDocumentRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    pending: 0,
    overdue: 0,
    submitted: 0,
    revisionRequested: 0,
    approved: 0,
  });
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [uploadingId, setUploadingId] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [previewData, setPreviewData] = useState(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await documentRequestService.listClientRequests({
        page,
        limit: 10,
        status: statusFilter || undefined,
      });
      setRequests(res.requests || []);
      if (res.summary) setSummary(res.summary);
      if (res.pagination) setPagination(res.pagination);
    } catch (err) {
      setError(err.message || 'Unable to load your document requests.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleFileUpload = async (requestId, file) => {
    if (!file) return;
    setUploadingId(requestId);
    setUploadError('');
    setUploadSuccess('');
    try {
      await documentRequestService.submitClientFile(requestId, file);
      setUploadSuccess(`File "${file.name}" submitted successfully.`);
      loadRequests();
      window.dispatchEvent(new Event('taxora:requests-updated'));
    } catch (err) {
      setUploadError(err.message || 'Failed to upload file.');
    } finally {
      setUploadingId('');
    }
  };

  const handlePreview = async (requestId, subId) => {
    try {
      const res = await documentRequestService.previewClientSubmission(requestId, subId);
      setPreviewData(res);
    } catch (err) {
      setUploadError(err.message || 'Unable to preview file.');
    }
  };

  const handleDownload = async (requestId, subId) => {
    try {
      const res = await documentRequestService.downloadClientSubmission(requestId, subId);
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setUploadError(err.message || 'Unable to download file.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Document Requests"
        subtitle="Upload documents requested by your Chartered Accountant firm and track review status."
      />

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id || 'all'}
            type="button"
            onClick={() => {
              setStatusFilter(tab.id);
              setPage(1);
            }}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              statusFilter === tab.id
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
            {tab.id === 'PENDING' && summary.pending > 0 ? ` (${summary.pending})` : ''}
            {tab.id === 'OVERDUE' && summary.overdue > 0 ? ` (${summary.overdue})` : ''}
            {tab.id === 'REVISION_REQUESTED' && summary.revisionRequested > 0
              ? ` (${summary.revisionRequested})`
              : ''}
          </button>
        ))}
      </div>

      {uploadError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {uploadError}
        </div>
      )}
      {uploadSuccess && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700">
          {uploadSuccess}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <EmptyState
            icon={ClipboardList}
            title="No document requests"
            description="You have no document requests matching this filter. Your CA firm will notify you whenever a document is needed."
          />
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => {
            const statusMeta = REQUEST_STATUS_META[req.status] || {
              label: req.status,
              variant: 'slate',
            };
            const catMeta = getCategoryMeta(req.category);
            const hasActivePendingReview = req.submissions?.some(
              (s) => s.status === 'SUBMITTED' || s.status === 'UNDER_REVIEW'
            );
            const canUpload =
              req.status !== 'APPROVED' &&
              req.status !== 'CANCELLED' &&
              (req.allowMultipleFiles || !hasActivePendingReview);

            return (
              <div
                key={req.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-400">
                        {req.requestId}
                      </span>
                      <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                      <Badge variant={catMeta.color}>{catMeta.label}</Badge>
                      {req.financialYear && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          FY {req.financialYear}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900">{req.title}</h3>
                    {req.description && (
                      <p className="text-xs leading-relaxed text-slate-600">{req.description}</p>
                    )}
                    <p className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      Due by <strong className="text-slate-700">{formatDate(req.dueDate)}</strong>
                      {' · '}Allowed: {req.allowedFileTypes.map((t) => `.${t}`).join(', ')} (max{' '}
                      {req.maxFileSizeMB} MB)
                    </p>
                  </div>

                  {canUpload && (
                    <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700">
                      <Upload className="h-4 w-4" />
                      {uploadingId === req.id
                        ? 'Uploading...'
                        : req.status === 'REVISION_REQUESTED'
                          ? 'Upload Corrected File'
                          : 'Upload Document'}
                      <input
                        type="file"
                        className="hidden"
                        disabled={uploadingId === req.id}
                        accept={req.allowedFileTypes.map((e) => `.${e}`).join(',')}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          handleFileUpload(req.id, file);
                        }}
                      />
                    </label>
                  )}
                </div>

                {/* Submission History */}
                {req.submissions && req.submissions.length > 0 && (
                  <div className="border-t border-slate-100 pt-3">
                    <p className="mb-2 text-xs font-semibold text-slate-500">
                      Submission History ({req.submissions.length})
                    </p>
                    <div className="space-y-2">
                      {req.submissions.map((sub) => {
                        const subMeta = SUBMISSION_STATUS_META[sub.status] || {
                          label: sub.status,
                          variant: 'slate',
                        };
                        return (
                          <div
                            key={sub.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50/80 px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <FileText className="h-3.5 w-3.5 text-slate-400" />
                                <span className="font-semibold text-slate-800">{sub.fileName}</span>
                                <Badge variant={subMeta.variant}>{subMeta.label}</Badge>
                              </div>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {formatFileSize(sub.fileSize)} · {formatDateTime(sub.uploadedAt)}
                              </p>
                              {sub.rejectionReason && (
                                <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-600">
                                  <AlertTriangle className="h-3 w-3 shrink-0" />
                                  CA Note: {sub.rejectionReason}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              {sub.previewSupported && (
                                <button
                                  type="button"
                                  onClick={() => handlePreview(req.id, sub.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  <Eye className="h-3 w-3" />
                                  Preview
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleDownload(req.id, sub.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <Download className="h-3 w-3" />
                                Download
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {req.status === 'APPROVED' && (
                  <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Approved and added to your My Documents library.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <Pagination
          currentPage={pagination.page}
          totalPages={pagination.totalPages}
          onPageChange={setPage}
        />
      )}

      {previewData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4">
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
