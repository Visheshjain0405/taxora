import { useCallback, useEffect, useState } from 'react';
import {
  X,
  Download,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  AlertCircle,
  FileWarning,
  Loader2,
  Clock,
} from 'lucide-react';
import { documentService } from '../../services/documentService';
import { formatFileSize } from '../../utils/formatters';

export function DocumentPreviewModal({ isOpen, onClose, document: doc, onDownload }) {
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [renderError, setRenderError] = useState(false);

  const [zoom, setZoom] = useState(100);
  const [pdfPage, setPdfPage] = useState(1);
  const [remainingSeconds, setRemainingSeconds] = useState(null);

  const loadPreview = useCallback(async () => {
    if (!doc?.id) return;
    setLoading(true);
    setError('');
    setRenderError(false);
    try {
      const res = await documentService.getPreviewData(doc.id);
      setPreview(res);
      setRemainingSeconds(res.expiresIn || 30);
    } catch (err) {
      setError(err.message || 'Unable to load document preview.');
    } finally {
      setLoading(false);
    }
  }, [doc?.id]);

  useEffect(() => {
    if (!isOpen) {
      setPreview(null);
      setRemainingSeconds(null);
      return;
    }
    setZoom(100);
    setPdfPage(1);
    loadPreview();
  }, [isOpen, loadPreview]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Countdown for short-lived signed URL expiry
  useEffect(() => {
    if (!isOpen || remainingSeconds === null || remainingSeconds <= 0) return;
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, remainingSeconds]);

  if (!isOpen || !doc) return null;

  const isExpired = remainingSeconds === 0;
  const type = (preview?.previewType || doc.fileType || '').toLowerCase();
  const isPdf = type === 'pdf';
  const isImage = ['jpg', 'jpeg', 'png'].includes(type);
  const isCsv = type === 'csv';

  const handleDownloadClick = async () => {
    if (onDownload) {
      await onDownload(doc);
      return;
    }
    try {
      const res = await documentService.getDownloadUrl(doc.id);
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err.message || 'Failed to generate download link.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-0 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${doc.title}`}
      onClick={onClose}
    >
      <div
        className="flex h-screen w-screen flex-col overflow-hidden bg-white shadow-2xl sm:h-[90vh] sm:max-w-5xl sm:rounded-2xl sm:border sm:border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                {doc.documentId}
              </span>
              <h2 className="truncate font-display text-base font-bold text-slate-900">
                {doc.title}
              </h2>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {doc.client?.fullName ? `${doc.client.fullName}` : ''}
              {doc.client?.clientId ? ` (${doc.client.clientId})` : ''}
              {doc.fileName ? ` · ${doc.fileName}` : ''}
              {doc.fileSize ? ` · ${formatFileSize(doc.fileSize)}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {remainingSeconds !== null && (
              <span
                className={`hidden items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${
                  isExpired
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <Clock className="h-3 w-3" />
                {isExpired ? 'Link expired' : `${remainingSeconds}s`}
              </span>
            )}
            <button
              type="button"
              onClick={handleDownloadClick}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Viewer Controls Toolbar (for PDF & Images) */}
        {preview && !loading && !error && (isPdf || isImage) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-2 sm:px-6">
            {isPdf ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                  disabled={pdfPage <= 1}
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="text-xs font-medium text-slate-600">
                  Page{' '}
                  <input
                    type="number"
                    min={1}
                    value={pdfPage}
                    onChange={(e) => setPdfPage(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="mx-1 w-12 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-center text-xs font-semibold text-slate-900"
                    aria-label="Page number"
                  />
                </span>
                <button
                  type="button"
                  onClick={() => setPdfPage((p) => p + 1)}
                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                  aria-label="Next page"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <span className="text-xs font-medium text-slate-500 uppercase">{type} Image</span>
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(50, z - 25))}
                disabled={zoom <= 50}
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(100)}
                className="min-w-[3.25rem] rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                title="Reset zoom"
              >
                {zoom}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(200, z + 25))}
                disabled={zoom >= 200}
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={loadPreview}
                className="ml-2 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                title="Refresh signed preview URL"
              >
                <RotateCw className="h-3 w-3" />
                Refresh
              </button>
            </div>
          </div>
        )}

        {/* Expired URL Warning Banner */}
        {isExpired && preview && (
          <div className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 sm:px-6">
            <span>The short-lived preview link has expired for security.</span>
            <button
              type="button"
              onClick={loadPreview}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700"
            >
              <RotateCw className="h-3 w-3" />
              Refresh Preview
            </button>
          </div>
        )}

        {/* Main Preview Canvas */}
        <div className="relative flex-1 overflow-auto bg-slate-100/80 p-3 sm:p-5">
          {loading ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
              <p className="text-sm font-medium">Generating secure preview...</p>
            </div>
          ) : error ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <AlertCircle className="h-10 w-10 text-rose-500" />
              <p className="mt-3 text-sm font-semibold text-slate-900">Preview Unavailable</p>
              <p className="mt-1 max-w-md text-xs text-slate-500">{error}</p>
              <button
                type="button"
                onClick={loadPreview}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Retry Preview
              </button>
            </div>
          ) : isPdf && preview?.previewUrl && !renderError ? (
            <iframe
              key={`${preview.previewUrl}-${pdfPage}-${zoom}`}
              title={doc.title}
              src={`${preview.previewUrl}#page=${pdfPage}&zoom=${zoom}`}
              onError={() => setRenderError(true)}
              className="h-full w-full rounded-xl border border-slate-200 bg-white shadow-xs"
            />
          ) : isImage && preview?.previewUrl && !renderError ? (
            <div className="flex min-h-full items-center justify-center overflow-auto">
              <img
                src={preview.previewUrl}
                alt={doc.title}
                onError={() => setRenderError(true)}
                style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'center center' }}
                className="max-h-full max-w-full rounded-xl border border-slate-200 bg-white shadow-sm transition-transform duration-150"
              />
            </div>
          ) : isCsv && preview?.csvRows ? (
            <div className="overflow-auto rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-700">
                  {preview.csvRows[0] && (
                    <tr className="border-b border-slate-200">
                      {preview.csvRows[0].map((cell, idx) => (
                        <th key={idx} className="px-3.5 py-2.5 whitespace-nowrap">
                          {cell || `Col ${idx + 1}`}
                        </th>
                      ))}
                    </tr>
                  )}
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {preview.csvRows.slice(1).map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50/70">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3.5 py-2 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <FileWarning className="h-6 w-6" />
              </div>
              <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                {renderError
                  ? 'Unable to render preview in browser'
                  : `Inline preview is not supported for .${type.toUpperCase()} files`}
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                To protect sensitive client financial records, Taxora never sends documents to
                external preview services. Download the file directly to view it locally.
              </p>
              <button
                type="button"
                onClick={handleDownloadClick}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Download className="h-4 w-4" />
                Download {doc.fileName}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
