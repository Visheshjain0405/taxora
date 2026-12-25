import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Eye,
  Pencil,
  Archive,
  RotateCcw,
  Filter,
  FileText,
  UploadCloud,
  Download,
  Trash2,
  Clock,
  CheckCircle2,
  Archive as ArchiveIcon,
  FileSearch,
  Layers,
} from 'lucide-react';
import {
  DOCUMENT_CATEGORIES,
  documentService,
  getCategoryMeta,
} from '../services/documentService';
import { clientService } from '../services/clientService';
import { useTaxora } from '../context/TaxoraContext';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { SearchBar } from '../components/ui/SearchBar';
import { Badge } from '../components/ui/Badge';
import { Pagination } from '../components/ui/Pagination';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { DocumentFormModal } from '../components/documents/DocumentFormModal';
import { UploadDocumentModal } from '../components/documents/UploadDocumentModal';
import { DocumentPreviewModal } from '../components/documents/DocumentPreviewModal';
import { FinancialYearSelect } from '../components/documents/FinancialYearSelect';
import { formatDate, formatFileSize } from '../utils/formatters';

const PAGE_SIZE = 8;

function FileStatusBadge({ doc }) {
  if (doc.uploadStatus === 'UPLOADED' && doc.fileName) {
    return (
      <Badge variant="emerald" dot>
        Uploaded
      </Badge>
    );
  }
  if (doc.uploadStatus === 'FAILED') {
    return (
      <Badge variant="rose" dot>
        Failed
      </Badge>
    );
  }
  return (
    <Badge variant="amber" dot>
      Pending
    </Badge>
  );
}

export function DocumentsPage() {
  const { showToast } = useTaxora();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialClientId = searchParams.get('clientId') || 'all';
  const shouldOpenUpload = searchParams.get('upload') === '1';

  const [documents, setDocuments] = useState([]);
  const [clients, setClients] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0 });
  const [summary, setSummary] = useState({
    totalDocuments: 0,
    uploadedThisMonth: 0,
    pendingUploads: 0,
    archivedDocuments: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [fyFilter, setFyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [clientFilter, setClientFilter] = useState(initialClientId);
  const [page, setPage] = useState(1);

  const [uploadModalOpen, setUploadModalOpen] = useState(shouldOpenUpload);
  const [retryDoc, setRetryDoc] = useState(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [deleteFileTarget, setDeleteFileTarget] = useState(null);

  useEffect(() => {
    if (shouldOpenUpload) {
      searchParams.delete('upload');
      setSearchParams(searchParams, { replace: true });
    }
  }, [shouldOpenUpload, searchParams, setSearchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    clientService
      .getClients({ page: 1, limit: 50 })
      .then((res) => setClients(res.clients || []))
      .catch(() => {});
  }, []);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await documentService.getDocuments({
        page,
        limit: PAGE_SIZE,
        search: debouncedSearch,
        category: categoryFilter,
        financialYear: fyFilter,
        status: statusFilter,
        clientId: clientFilter,
      });
      setDocuments(res.documents || []);
      setPagination(res.pagination || { page, limit: PAGE_SIZE, total: 0 });
      if (res.summary) {
        setSummary((prev) => ({ ...prev, ...res.summary }));
      }
    } catch (err) {
      setError(err.message || 'Failed to load documents.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, categoryFilter, fyFilter, statusFilter, clientFilter]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const handleClientFilterChange = (val) => {
    setClientFilter(val);
    setPage(1);
    if (val === 'all') {
      searchParams.delete('clientId');
    } else {
      searchParams.set('clientId', val);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const handleOpenNewUpload = () => {
    setRetryDoc(null);
    setUploadModalOpen(true);
  };

  const handleOpenRetryUpload = (doc) => {
    setRetryDoc(doc);
    setUploadModalOpen(true);
  };

  const handleUploadSuccess = async (uploadedDoc, meta) => {
    if (uploadedDoc) {
      showToast(`"${uploadedDoc.fileName}" uploaded to ${uploadedDoc.documentId}.`);
      setPage(1);
    } else if (meta?.partial) {
      showToast('Document record saved as pending upload.', 'info');
    }
    await fetchDocuments();
  };

  const handleEditSubmit = async (payload) => {
    await documentService.updateDocument(editingDoc.id, payload);
    showToast('Document metadata updated.');
    await fetchDocuments();
  };

  const handleDownload = async (doc) => {
    try {
      const res = await documentService.getDownloadUrl(doc.id);
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      showToast(`Download link generated for "${doc.fileName}".`, 'info');
    } catch (err) {
      showToast(err.message || 'Failed to generate download link.', 'error');
    }
  };

  const handleConfirmDeleteFile = async () => {
    if (!deleteFileTarget) return;
    try {
      await documentService.deleteDocumentFile(deleteFileTarget.id);
      showToast(`File removed from "${deleteFileTarget.title}".`, 'info');
      setDeleteFileTarget(null);
      await fetchDocuments();
    } catch (err) {
      showToast(err.message || 'Failed to delete file.', 'error');
    }
  };

  const handleArchive = async (doc) => {
    try {
      await documentService.archiveDocument(doc.id);
      showToast(`"${doc.title}" archived.`, 'info');
      await fetchDocuments();
    } catch (err) {
      showToast(err.message || 'Failed to archive document.', 'error');
    }
  };

  const handleRestore = async (doc) => {
    try {
      await documentService.restoreDocument(doc.id);
      showToast(`"${doc.title}" restored to Active.`);
      await fetchDocuments();
    } catch (err) {
      showToast(err.message || 'Failed to restore document.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        subtitle="Upload, organize, and securely manage client tax and compliance documents."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/documents/bulk-upload"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <Layers className="h-4 w-4 text-blue-600" />
              Bulk Upload
            </Link>
            <button
              type="button"
              onClick={handleOpenNewUpload}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              <UploadCloud className="h-4 w-4" />
              + Upload Document
            </button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Documents"
          value={summary.totalDocuments}
          subtext="Active documents in vault"
          icon={FileText}
          iconClassName="bg-blue-50 text-blue-600"
        />
        <StatCard
          label="Uploaded This Month"
          value={summary.uploadedThisMonth}
          subtext="Files stored in Google Cloud Storage"
          icon={CheckCircle2}
          iconClassName="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          label="Pending Uploads"
          value={summary.pendingUploads}
          subtext="Awaiting file attachment or retry"
          icon={Clock}
          iconClassName="bg-amber-50 text-amber-600"
        />
        <StatCard
          label="Archived Documents"
          value={summary.archivedDocuments}
          subtext="Archived records"
          icon={ArchiveIcon}
          iconClassName="bg-slate-100 text-slate-600"
        />
      </div>

      {/* Search & Filters */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search title, TXD ID, or client..."
              ariaLabel="Search documents"
            />
          </div>

          <div className="flex items-center gap-2 md:col-span-3">
            <Filter className="h-4 w-4 shrink-0 text-slate-400" />
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
              aria-label="Filter by category"
            >
              <option value="all">All Categories</option>
              {DOCUMENT_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <FinancialYearSelect
              value={fyFilter}
              includeAllOption
              allLabel="All FYs"
              ariaLabel="Filter by financial year"
              onChange={(val) => {
                setFyFilter(val);
                setPage(1);
              }}
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={clientFilter}
              onChange={(e) => handleClientFilterChange(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
              aria-label="Filter by client"
            >
              <option value="all">All Clients</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
              aria-label="Filter by status"
            >
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
        </div>
      </div>

      {/* Documents Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : error ? (
          <div className="px-6 py-12 text-center text-sm text-rose-600">{error}</div>
        ) : documents.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No documents found"
            description="Upload your first client document or adjust your search filters."
            action={
              statusFilter === 'ACTIVE' && !debouncedSearch ? (
                <button
                  type="button"
                  onClick={handleOpenNewUpload}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <UploadCloud className="h-4 w-4" />
                  + Upload Document
                </button>
              ) : null
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3.5">Document ID</th>
                  <th className="px-4 py-3.5">Title</th>
                  <th className="px-4 py-3.5">Client</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Financial Year</th>
                  <th className="px-4 py-3.5">Upload Date</th>
                  <th className="px-4 py-3.5">File Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {documents.map((doc) => {
                  const catMeta = getCategoryMeta(doc.category);
                  const hasFile = doc.uploadStatus === 'UPLOADED' && Boolean(doc.fileName);
                  return (
                    <tr key={doc.id} className="transition hover:bg-slate-50/70">
                      <td className="px-4 py-4">
                        <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">
                          {doc.documentId}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <Link
                          to={`/documents/${doc.id}`}
                          className="block max-w-[210px] truncate font-semibold text-slate-900 hover:text-blue-600"
                          title={doc.title}
                        >
                          {doc.title}
                        </Link>
                        {hasFile && (
                          <p className="max-w-[210px] truncate text-xs text-slate-400">
                            {doc.fileName} · {formatFileSize(doc.fileSize)}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        {doc.client ? (
                          <Link
                            to={`/clients/${doc.client.id}`}
                            className="font-medium text-slate-700 hover:text-blue-600"
                          >
                            {doc.client.fullName}
                          </Link>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        <Badge variant={catMeta.color}>{catMeta.label}</Badge>
                      </td>

                      <td className="px-4 py-4">
                        <p className="font-medium text-slate-800">
                          {doc.financialYear ? `FY ${doc.financialYear}` : '—'}
                        </p>
                      </td>

                      <td className="px-4 py-4 text-xs text-slate-500">
                        {formatDate(doc.uploadedAt || doc.createdAt)}
                      </td>

                      <td className="px-4 py-4">
                        <FileStatusBadge doc={doc} />
                      </td>

                      <td className="px-4 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            to={`/documents/${doc.id}`}
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-blue-50 hover:text-blue-600"
                            title="View details"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          {!hasFile && doc.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => handleOpenRetryUpload(doc)}
                              className="rounded-lg p-1.5 text-blue-600 transition hover:bg-blue-50"
                              title="Upload / Retry file"
                            >
                              <UploadCloud className="h-4 w-4" />
                            </button>
                          )}
                          {hasFile && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(doc)}
                                className="rounded-lg p-1.5 text-blue-600 transition hover:bg-blue-50"
                                title="View / Preview file"
                              >
                                <FileSearch className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownload(doc)}
                                className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-50"
                                title="Download file"
                              >
                                <Download className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteFileTarget(doc)}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                title="Delete attached file"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDoc(doc);
                              setEditModalOpen(true);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                            title="Edit metadata"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {doc.status === 'ACTIVE' ? (
                            <button
                              type="button"
                              onClick={() => handleArchive(doc)}
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                              title="Archive document"
                            >
                              <Archive className="h-4 w-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRestore(doc)}
                              className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-50"
                              title="Restore document"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                          )}
                        </div>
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

      <UploadDocumentModal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        preselectedClientId={!retryDoc && clientFilter !== 'all' ? clientFilter : ''}
        retryDocument={retryDoc}
        onSuccess={handleUploadSuccess}
      />

      <DocumentFormModal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        initialData={editingDoc}
        onSubmit={handleEditSubmit}
      />

      <DocumentPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        document={previewDoc}
        onDownload={handleDownload}
      />

      <Modal
        isOpen={Boolean(deleteFileTarget)}
        onClose={() => setDeleteFileTarget(null)}
        title="Delete Attached File"
        subtitle="The document metadata record will be preserved."
        maxWidth="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteFileTarget(null)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDeleteFile}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
            >
              Delete File
            </button>
          </>
        }
      >
        {deleteFileTarget && (
          <p className="text-sm text-slate-600">
            Permanently remove{' '}
            <span className="font-semibold text-slate-900">{deleteFileTarget.fileName}</span> from
            Google Cloud Storage?
          </p>
        )}
      </Modal>
    </div>
  );
}
