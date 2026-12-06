import { FileText, Download, FileSearch, Calendar, FolderOpen } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/Badge';
import { getCategoryMeta } from '../../services/documentService';
import { formatDateTime, formatFileSize } from '../../utils/formatters';

export function ClientDocumentDetailsModal({
  isOpen,
  onClose,
  document: doc,
  onPreview,
  onDownload,
}) {
  if (!isOpen || !doc) return null;

  const catMeta = getCategoryMeta(doc.category);
  const hasFile = doc.uploadStatus === 'UPLOADED' && Boolean(doc.fileName);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Document Details"
      subtitle={doc.documentId}
      maxWidth="max-w-lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          {hasFile && doc.previewSupported && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onPreview?.(doc);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
            >
              <FileSearch className="h-4 w-4" />
              Preview
            </button>
          )}
          {hasFile && (
            <button
              type="button"
              onClick={() => onDownload?.(doc)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Download className="h-4 w-4" />
              Download
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-slate-900">{doc.title}</h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Badge variant={catMeta.color}>{catMeta.label}</Badge>
              <Badge variant={hasFile ? 'emerald' : 'amber'} dot>
                {hasFile ? 'Available' : 'Pending Upload'}
              </Badge>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50/60 p-3">
            <p className="flex items-center gap-1 text-xs font-semibold text-slate-400">
              <Calendar className="h-3.5 w-3.5" /> Financial Year
            </p>
            <p className="mt-1 font-semibold text-slate-900">
              {doc.financialYear ? `FY ${doc.financialYear}` : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50/60 p-3">
            <p className="flex items-center gap-1 text-xs font-semibold text-slate-400">
              <Calendar className="h-3.5 w-3.5" /> Assessment Year
            </p>
            <p className="mt-1 font-semibold text-slate-900">
              {doc.assessmentYear ? `AY ${doc.assessmentYear}` : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50/60 p-3">
            <p className="flex items-center gap-1 text-xs font-semibold text-slate-400">
              <FolderOpen className="h-3.5 w-3.5" /> File Name
            </p>
            <p className="mt-1 truncate font-medium text-slate-900" title={doc.fileName || ''}>
              {doc.fileName || 'Not attached yet'}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50/60 p-3">
            <p className="text-xs font-semibold text-slate-400">File Type &amp; Size</p>
            <p className="mt-1 font-medium text-slate-900">
              {hasFile
                ? `${(doc.fileType || '').toUpperCase()} · ${formatFileSize(doc.fileSize)}`
                : '—'}
            </p>
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-400">Uploaded Date</p>
          <p className="mt-0.5 text-slate-800">
            {doc.uploadedAt ? formatDateTime(doc.uploadedAt) : formatDateTime(doc.createdAt)}
          </p>
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-400">Description</p>
          <p className="mt-1 rounded-xl border border-slate-100 bg-slate-50/40 p-3 text-slate-700">
            {doc.description || 'No additional description provided.'}
          </p>
        </div>
      </div>
    </Modal>
  );
}
