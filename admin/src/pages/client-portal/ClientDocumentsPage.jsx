import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Eye,
  FileSearch,
  Download,
  FileText,
  Filter,
  RotateCcw,
} from 'lucide-react';
import { clientPortalService } from '../../services/clientPortalService';
import { DOCUMENT_CATEGORIES, getCategoryMeta } from '../../services/documentService';
import { useTaxora } from '../../context/TaxoraContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchBar } from '../../components/ui/SearchBar';
import { Badge } from '../../components/ui/Badge';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { FinancialYearSelect } from '../../components/documents/FinancialYearSelect';
import { ClientDocumentDetailsModal } from '../../components/client-portal/ClientDocumentDetailsModal';
import { ClientDocumentPreviewModal } from '../../components/client-portal/ClientDocumentPreviewModal';
import { formatDate, formatFileSize } from '../../utils/formatters';

const PAGE_SIZE = 10;

export function ClientDocumentsPage() {
  const { showToast } = useTaxora();
  const location = useLocation();
  const navigate = useNavigate();

  const [documents, setDocuments] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0 });
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [financialYear, setFinancialYear] = useState('all');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const [detailsDoc, setDetailsDoc] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);

  useEffect(() => {
    const openDocId = location.state?.openDocumentId;
    if (!openDocId) return;
    let active = true;
    clientPortalService
      .getMyDocumentById(openDocId)
      .then((res) => {
        if (active && res?.document) {
          setDetailsDoc(res.document);
        }
      })
      .catch((err) => {
        if (active) {
          showToast(err.message || 'Document is unavailable or archived.', 'info');
        }
      })
      .finally(() => {
        if (active) {
          navigate(location.pathname, { replace: true, state: null });
        }
      });
    return () => {
      active = false;
    };
  }, [location.state, location.pathname, navigate, showToast]);

  useEffect(() => {
    const trimmed = search.trim();
    if (trimmed === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await clientPortalService.getMyDocuments({
        page,
        limit: PAGE_SIZE,
        search: debouncedSearch,
        category,
        financialYear,
        sort,
      });
      setDocuments(res.documents || []);
      setPagination(res.pagination || { page, limit: PAGE_SIZE, total: 0 });
      setHasLoadedOnce(true);
    } catch (err) {
      setError(err.message || 'Failed to load your documents.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, category, financialYear, sort]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const handleClearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setCategory('all');
    setFinancialYear('all');
    setSort('newest');
    setPage(1);
  };

  const handleViewDetails = async (doc) => {
    try {
      const res = await clientPortalService.getMyDocumentById(doc.id);
      setDetailsDoc(res.document);
    } catch (err) {
      showToast(err.message || 'Unable to load document details.', 'error');
    }
  };

  const handleDownload = async (doc) => {
    try {
      const res = await clientPortalService.getMyDocumentDownload(doc.id);
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      showToast(`Download link generated for "${res.fileName}".`, 'info');
    } catch (err) {
      showToast(err.message || 'Unable to download file.', 'error');
    }
  };

  const hasActiveFilters =
    Boolean(debouncedSearch) || category !== 'all' || financialYear !== 'all' || sort !== 'newest';

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Documents"
        subtitle="Access and manage your financial documents securely."
      />

      {/* Search & Filters */}
      <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search by document title or ID..."
              ariaLabel="Search my documents"
            />
          </div>

          <div className="flex items-center gap-2 md:col-span-3">
            <Filter className="h-4 w-4 shrink-0 text-slate-400" />
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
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
              value={financialYear}
              includeAllOption
              allLabel="All FYs"
              onChange={(val) => {
                setFinancialYear(val);
                setPage(1);
              }}
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
              aria-label="Sort documents"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
          <div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Clear filters
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {loading && hasLoadedOnce && (
              <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            )}
            <span>
              <span className="font-semibold text-slate-800">{pagination.total}</span>{' '}
              {pagination.total === 1 ? 'document' : 'documents'}
            </span>
          </div>
        </div>
      </div>

      {/* Document List (Desktop Table + Mobile Cards) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        {loading && !hasLoadedOnce ? (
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
            title={hasActiveFilters ? 'No matching documents' : 'No documents yet'}
            description={
              hasActiveFilters
                ? 'Try clearing your search or changing category and financial year filters.'
                : 'Documents uploaded by your CA firm will appear here.'
            }
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear Filters
                </button>
              ) : null
            }
          />
        ) : (
          <>
            {/* Desktop Table */}
            <div
              className={`hidden overflow-x-auto md:block transition-opacity ${
                loading ? 'opacity-60' : 'opacity-100'
              }`}
            >
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3.5">Document</th>
                    <th className="px-5 py-3.5">Category</th>
                    <th className="px-5 py-3.5">Financial Year</th>
                    <th className="px-5 py-3.5">Uploaded Date</th>
                    <th className="px-5 py-3.5">File Size</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {documents.map((doc) => {
                    const catMeta = getCategoryMeta(doc.category);
                    const hasFile = doc.uploadStatus === 'UPLOADED' && Boolean(doc.fileName);
                    return (
                      <tr key={doc.id} className="transition hover:bg-slate-50/70">
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            onClick={() => handleViewDetails(doc)}
                            className="text-left font-semibold text-slate-900 hover:text-blue-600"
                          >
                            {doc.title}
                          </button>
                          <p className="mt-0.5 text-xs text-slate-400">
                            <span className="font-mono">{doc.documentId}</span>
                            {hasFile ? ` · ${doc.fileName}` : ' · File pending'}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <Badge variant={catMeta.color}>{catMeta.label}</Badge>
                        </td>
                        <td className="px-5 py-4 font-medium text-slate-800">
                          {doc.financialYear ? `FY ${doc.financialYear}` : '—'}
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-500">
                          {formatDate(doc.uploadedAt || doc.createdAt)}
                        </td>
                        <td className="px-5 py-4 text-xs font-medium text-slate-700">
                          {hasFile ? formatFileSize(doc.fileSize) : '—'}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleViewDetails(doc)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              title="View details"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {hasFile && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc(doc)}
                                  className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50"
                                  title="Preview"
                                >
                                  <FileSearch className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownload(doc)}
                                  className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                                  title="Download"
                                >
                                  <Download className="h-4 w-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {documents.map((doc) => {
                const catMeta = getCategoryMeta(doc.category);
                const hasFile = doc.uploadStatus === 'UPLOADED' && Boolean(doc.fileName);
                return (
                  <div key={doc.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{doc.title}</p>
                        <p className="mt-0.5 font-mono text-xs text-slate-400">{doc.documentId}</p>
                      </div>
                      <Badge variant={catMeta.color}>{catMeta.label}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>{doc.financialYear ? `FY ${doc.financialYear}` : 'No FY'}</span>
                      <span>{formatDate(doc.uploadedAt || doc.createdAt)}</span>
                      {hasFile && <span>{formatFileSize(doc.fileSize)}</span>}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleViewDetails(doc)}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                      >
                        Details
                      </button>
                      {hasFile && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700"
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload(doc)}
                            className="rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Download
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <Pagination
          currentPage={pagination.page}
          totalItems={pagination.total}
          pageSize={pagination.limit}
          onPageChange={setPage}
        />
      </div>

      <ClientDocumentDetailsModal
        isOpen={Boolean(detailsDoc)}
        onClose={() => setDetailsDoc(null)}
        document={detailsDoc}
        onPreview={(d) => setPreviewDoc(d)}
        onDownload={handleDownload}
      />

      <ClientDocumentPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        document={previewDoc}
        onDownload={handleDownload}
      />
    </div>
  );
}
