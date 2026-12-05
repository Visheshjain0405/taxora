import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  Building2,
  Calendar,
  User,
  Pencil,
  Archive,
  RotateCcw,
  UploadCloud,
  Download,
  Trash2,
  ShieldCheck,
  FileSearch,
} from 'lucide-react';
import { documentService, getCategoryMeta } from '../services/documentService';
import { useTaxora } from '../context/TaxoraContext';
import { Badge } from '../components/ui/Badge';
import { StatusBadge } from '../components/ui/StatusBadge';
import { FileTypeIcon } from '../components/ui/FileTypeIcon';
import { Modal } from '../components/ui/Modal';
import { DocumentFormModal } from '../components/documents/DocumentFormModal';
import { DocumentPreviewModal } from '../components/documents/DocumentPreviewModal';
import { formatDateTime, formatFileSize } from '../utils/formatters';

const ACCEPT_ATTR = '.pdf,.doc,.docx,.xls,.xlsx,.csv,.jpg,.jpeg,.png';

export function DocumentDetailsPage() {
  const { id } = useParams();
  const { showToast } = useTaxora();
  const fileInputRef = useRef(null);

  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteFileOpen, setDeleteFileOpen] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const loadDocument = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await documentService.getDocumentById(id);
      setDoc(res.document);
    } catch (err) {
      setError(err.message || 'Unable to load document details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDocument();
  }, [loadDocument]);

  const handleUpdate = async (payload) => {
    await documentService.updateDocument(doc.id, payload);
    showToast('Document metadata updated.');
    await loadDocument();
  };

  const handleArchiveToggle = async () => {
    try {
      if (doc.status === 'ACTIVE') {
        await documentService.archiveDocument(doc.id);
        showToast('Document archived.', 'info');
      } else {
        await documentService.restoreDocument(doc.id);
        showToast('Document restored to Active.');
      }
      await loadDocument();
    } catch (err) {
      showToast(err.message || 'Operation failed.', 'error');
    }
  };

  const handleFileUpload = async (file) => {
    if (!file) return;
    setUploading(true);
    setUploadProgress(5);
    try {
      await documentService.uploadDocumentFile(doc.id, file, setUploadProgress);
      showToast(`"${file.name}" uploaded securely.`);
      await loadDocument();
    } catch (err) {
      showToast(err.message || 'File upload failed.', 'error');
      await loadDocument();
    } finally {
      setUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownload = async () => {
    try {
      const res = await documentService.getDownloadUrl(doc.id);
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      showToast(`Secure download link issued (expires in ${res.expiresIn}s).`, 'info');
    } catch (err) {
      showToast(err.message || 'Unable to generate download link.', 'error');
    }
  };

  const handleDeleteFile = async () => {
    try {
      await documentService.deleteDocumentFile(doc.id);
      showToast('Attached file removed from storage.', 'info');
      setDeleteFileOpen(false);
      await loadDocument();
    } catch (err) {
      showToast(err.message || 'Failed to delete file.', 'error');
    }
  };

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />;
  }

  if (error || !doc) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-xs">
        <h2 className="font-display text-lg font-bold text-slate-900">Document Not Found</h2>
        <p className="mt-1 text-sm text-slate-500">
          {error || 'The requested document record could not be located.'}
        </p>
        <Link
          to="/documents"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Documents
        </Link>
      </div>
    );
  }

  const catMeta = getCategoryMeta(doc.category);
  const hasFile = doc.uploadStatus === 'UPLOADED' && Boolean(doc.fileName);

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/documents"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Documents
        </Link>
      </div>

      {/* Header Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <FileText className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                  {doc.documentId}
                </span>
                <Badge variant={catMeta.color}>{catMeta.label}</Badge>
                <StatusBadge status={doc.status} />
              </div>
              <h2 className="mt-2 font-display text-xl font-bold text-slate-900">{doc.title}</h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="h-4 w-4" />
              Edit Metadata
            </button>
            <button
              type="button"
              onClick={handleArchiveToggle}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                doc.status === 'ACTIVE'
                  ? 'border-rose-200 bg-rose-50/60 text-rose-700 hover:bg-rose-50'
                  : 'border-emerald-200 bg-emerald-50/60 text-emerald-700 hover:bg-emerald-50'
              }`}
            >
              {doc.status === 'ACTIVE' ? (
                <>
                  <Archive className="h-4 w-4" />
                  Archive
                </>
              ) : (
                <>
                  <RotateCcw className="h-4 w-4" />
                  Restore
                </>
              )}
            </button>
          </div>
        </div>

        {/* Metadata Grid */}
        <div className="mt-6 grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-slate-50/80 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Building2 className="h-3.5 w-3.5" /> Client
            </div>
            {doc.client ? (
              <Link
                to={`/clients/${doc.client.id}`}
                className="mt-1 block truncate text-sm font-semibold text-blue-600 hover:underline"
              >
                {doc.client.fullName}
              </Link>
            ) : (
              <p className="mt-1 text-sm text-slate-700">—</p>
            )}
            {doc.client?.companyName && (
              <p className="truncate text-xs text-slate-500">{doc.client.companyName}</p>
            )}
          </div>

          <div className="rounded-xl bg-slate-50/80 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Calendar className="h-3.5 w-3.5" /> Financial / Assessment Year
            </div>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {doc.financialYear ? `FY ${doc.financialYear}` : '—'}
            </p>
            <p className="text-xs text-slate-500">
              {doc.assessmentYear ? `AY ${doc.assessmentYear}` : 'No AY specified'}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50/80 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <User className="h-3.5 w-3.5" /> Created By
            </div>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {doc.uploadedBy?.name || 'Administrator'}
            </p>
            <p className="text-xs text-slate-500">{doc.uploadedBy?.role || 'ADMIN'}</p>
          </div>

          <div className="rounded-xl bg-slate-50/80 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Calendar className="h-3.5 w-3.5" /> Created Date
            </div>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {formatDateTime(doc.createdAt)}
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/40 p-4">
          <p className="text-xs font-semibold text-slate-500">Description</p>
          <p className="mt-1 text-sm text-slate-800">
            {doc.description || 'No description recorded for this document.'}
          </p>
        </div>
      </div>

      {/* Attached File Section */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">Attached File</h3>
            <p className="text-xs text-slate-500">
              Private Backblaze B2 storage with short-lived pre-signed downloads
            </p>
          </div>
          {hasFile ? (
            <Badge variant="emerald" dot>
              Uploaded
            </Badge>
          ) : doc.uploadStatus === 'FAILED' ? (
            <Badge variant="rose" dot>
              Upload failed
            </Badge>
          ) : (
            <Badge variant="slate">No file attached</Badge>
          )}
        </div>

        {hasFile ? (
          <div className="mt-5 flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-center gap-3.5">
              <FileTypeIcon fileType={doc.fileType || ''} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{doc.fileName}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatFileSize(doc.fileSize)} · {doc.contentType || doc.fileType?.toUpperCase()} ·
                  Uploaded {formatDateTime(doc.uploadedAt)}
                </p>
                {doc.checksum && (
                  <p className="mt-1 flex items-center gap-1 font-mono text-[11px] text-slate-400">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    SHA-256: {doc.checksum.slice(0, 16)}...
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50"
              >
                <FileSearch className="h-4 w-4" />
                View
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Download className="h-4 w-4" />
                Download
              </button>
              <button
                type="button"
                onClick={() => setDeleteFileOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
                Delete File
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5">
            {doc.status === 'ARCHIVED' ? (
              <p className="text-sm text-slate-500">
                Restore this document to Active before attaching a file.
              </p>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 px-6 py-8 text-center">
                <UploadCloud className="h-8 w-8 text-blue-600" />
                <p className="mt-2 text-sm font-semibold text-slate-800">
                  {uploading
                    ? `Uploading file (${uploadProgress}%)...`
                    : 'No file attached to this document record'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  PDF, DOC, DOCX, XLS, XLSX, CSV, JPG, JPEG, PNG (Max 25 MB)
                </p>
                {uploading ? (
                  <div className="mt-4 h-2 w-full max-w-xs overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <UploadCloud className="h-4 w-4" />
                    Select &amp; Upload File
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPT_ATTR}
                  onChange={(e) => handleFileUpload(e.target.files?.[0])}
                  className="hidden"
                />
              </div>
            )}
          </div>
        )}
      </div>

      <DocumentFormModal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        initialData={doc}
        onSubmit={handleUpdate}
      />

      <DocumentPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        document={doc}
        onDownload={handleDownload}
      />

      <Modal
        isOpen={deleteFileOpen}
        onClose={() => setDeleteFileOpen(false)}
        title="Delete Attached File"
        subtitle="The document metadata record will remain intact."
        maxWidth="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteFileOpen(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDeleteFile}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
            >
              Delete File
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-slate-900">{doc.fileName}</span> from private
          storage?
        </p>
      </Modal>
    </div>
  );
}
