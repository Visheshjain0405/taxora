import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  CheckCircle2,
  Clock,
  CalendarRange,
  ArrowRight,
  User,
  Download,
  FileSearch,
  Building2,
} from 'lucide-react';
import { clientPortalService } from '../../services/clientPortalService';
import { documentRequestService } from '../../services/documentRequestService';
import { getCategoryMeta } from '../../services/documentService';
import { useTaxora } from '../../context/TaxoraContext';
import { StatCard } from '../../components/ui/StatCard';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { ClientDocumentPreviewModal } from '../../components/client-portal/ClientDocumentPreviewModal';
import { formatDate, formatFileSize } from '../../utils/formatters';

export function ClientPortalHomePage() {
  const { showToast } = useTaxora();
  const [dashboard, setDashboard] = useState(null);
  const [reqSummary, setReqSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [previewDoc, setPreviewDoc] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      clientPortalService.getDashboard(),
      documentRequestService.listClientRequests({ page: 1, limit: 5 }).catch(() => null),
    ])
      .then(([res, reqRes]) => {
        if (!active) return;
        setDashboard(res);
        if (reqRes?.summary) setReqSummary(reqRes.summary);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load your dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDownload = async (doc) => {
    try {
      const res = await clientPortalService.getMyDocumentDownload(doc.id);
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      showToast(`Download link generated for "${res.fileName}".`, 'info');
    } catch (err) {
      showToast(err.message || 'Unable to download file.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error || !dashboard) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center text-sm text-rose-600 shadow-xs">
        {error || 'Unable to load dashboard.'}
      </div>
    );
  }

  const { client, summary, recentDocuments } = dashboard;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">
              Welcome back, {client.fullName}
            </h1>
            {client.companyName && (
              <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-600">
                <Building2 className="h-4 w-4 text-slate-400" />
                {client.companyName} · <span className="font-mono text-xs">{client.clientId}</span>
              </p>
            )}
            <p className="mt-2 text-sm text-slate-500">
              Your tax filings, financial statements, and compliance records are stored securely in
              your private Taxora vault.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/client/documents"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700"
            >
              View All Documents
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/client/profile"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <User className="h-4 w-4" />
              View Profile
            </Link>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Documents"
          value={summary.totalDocuments}
          subtext="Records in your vault"
          icon={FileText}
          iconClassName="bg-blue-50 text-blue-600"
          to="/client/documents"
        />
        <StatCard
          label="Documents Available"
          value={summary.availableDocuments}
          subtext="Ready to preview or download"
          icon={CheckCircle2}
          iconClassName="bg-emerald-50 text-emerald-600"
          to="/client/documents"
        />
        <StatCard
          label="Added Recently"
          value={summary.recentDocumentsCount}
          subtext="In the last 30 days"
          icon={Clock}
          iconClassName="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          label="Financial Years Covered"
          value={summary.financialYearsCount}
          subtext={
            summary.financialYears?.length
              ? `Latest: FY ${summary.financialYears[0]}`
              : 'No financial years yet'
          }
          icon={CalendarRange}
          iconClassName="bg-amber-50 text-amber-600"
        />
      </div>

      {/* Document Requests Widget */}
      {reqSummary && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Document Requests
              </h2>
              <p className="text-xs text-slate-500">
                Track pending requests, overdue items, and recent uploads for your CA firm.
              </p>
            </div>
            <Link
              to="/client/document-requests"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Open Requests
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="amber">{reqSummary.pending} Pending</Badge>
            <Badge variant="rose">{reqSummary.overdue} Overdue</Badge>
            <Badge variant="rose">{reqSummary.revisionRequested} Revision Requested</Badge>
            <Badge variant="blue">{reqSummary.submitted} Submitted</Badge>
            <Badge variant="emerald">{reqSummary.approved} Approved</Badge>
          </div>
          {reqSummary.recentlySubmitted?.length > 0 && (
            <div className="border-t border-slate-100 pt-2.5 text-xs text-slate-600">
              <span className="font-semibold text-slate-700">Recently submitted: </span>
              {reqSummary.recentlySubmitted.map((r) => r.title).join(', ')}
            </div>
          )}
        </div>
      )}

      {/* Recent Documents */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">Recent Documents</h2>
            <p className="text-xs text-slate-500">Latest 5 documents added to your account</p>
          </div>
          <Link
            to="/client/documents"
            className="text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            View all
          </Link>
        </div>

        {recentDocuments.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No documents available yet"
            description="Documents uploaded by your CA firm will appear here once ready."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {recentDocuments.map((doc) => {
              const catMeta = getCategoryMeta(doc.category);
              const hasFile = doc.uploadStatus === 'UPLOADED' && Boolean(doc.fileName);
              return (
                <div
                  key={doc.id}
                  className="flex flex-col justify-between gap-3 px-6 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">{doc.title}</p>
                      <Badge variant={catMeta.color}>{catMeta.label}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {doc.financialYear ? `FY ${doc.financialYear}` : 'No FY'} ·{' '}
                      {formatDate(doc.uploadedAt || doc.createdAt)}
                      {hasFile
                        ? ` · ${(doc.fileType || '').toUpperCase()} (${formatFileSize(doc.fileSize)})`
                        : ' · File pending'}
                    </p>
                  </div>

                  {hasFile && (
                    <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                      {doc.previewSupported && (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                        >
                          <FileSearch className="h-3.5 w-3.5" />
                          Preview
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDownload(doc)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ClientDocumentPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        document={previewDoc}
        onDownload={handleDownload}
      />
    </div>
  );
}
