import { useEffect, useRef, useState } from 'react';
import {
  UploadCloud,
  AlertCircle,
  X,
  FileCheck2,
  RotateCw,
  Loader2,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { FileTypeIcon } from '../ui/FileTypeIcon';
import { SearchableClientSelect } from '../clients/SearchableClientSelect';
import { FinancialYearSelect } from './FinancialYearSelect';
import { AssessmentYearSelect } from './AssessmentYearSelect';
import { DOCUMENT_CATEGORIES, documentService } from '../../services/documentService';
import {
  calculateAssessmentYear,
  getCurrentIndianFinancialYear,
} from '../../utils/financialYear';
import { formatFileSize } from '../../utils/formatters';

const ALLOWED_EXTENSIONS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'jpg', 'jpeg', 'png'];
const ACCEPT_ATTR = '.pdf,.doc,.docx,.xls,.xlsx,.csv,.jpg,.jpeg,.png';
const MAX_UPLOAD_MB = 25;
const YEAR_REGEX = /^\d{4}-\d{2}$/;

function createInitialForm(preselectedClientId = '') {
  const defaultFy = getCurrentIndianFinancialYear();
  return {
    clientId: preselectedClientId,
    title: '',
    category: 'ITR',
    financialYear: defaultFy,
    assessmentYear: calculateAssessmentYear(defaultFy),
    description: '',
  };
}

export function UploadDocumentModal({
  isOpen,
  onClose,
  preselectedClientId = '',
  preselectedClient = null,
  retryDocument = null,
  onSuccess,
}) {
  const fileInputRef = useRef(null);

  const [form, setForm] = useState(() => createInitialForm());
  const [isAyManual, setIsAyManual] = useState(false);

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  // Preserves created record ID if metadata creation succeeded but file upload failed
  const [pendingDocId, setPendingDocId] = useState(null);

  const isRetryExisting = Boolean(retryDocument);

  useEffect(() => {
    if (!isOpen) return;

    setErrors({});
    setSubmitError('');
    setProgress(0);
    setUploading(false);
    setSelectedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');

    if (retryDocument) {
      const fy = retryDocument.financialYear || getCurrentIndianFinancialYear();
      const ay = retryDocument.assessmentYear ?? '';
      setPendingDocId(retryDocument.id);
      setIsAyManual(ay !== calculateAssessmentYear(fy));
      setForm({
        clientId: retryDocument.clientId || retryDocument.client?.id || '',
        title: retryDocument.title || '',
        category: retryDocument.category || 'ITR',
        financialYear: fy,
        assessmentYear: ay,
        description: retryDocument.description || '',
      });
    } else {
      setPendingDocId(null);
      setIsAyManual(false);
      setForm(createInitialForm(preselectedClient?.id || preselectedClientId || ''));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, preselectedClientId, preselectedClient, retryDocument]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFieldChange = (field, value) => {
    if (field === 'financialYear') {
      setForm((prev) => ({
        ...prev,
        financialYear: value,
        assessmentYear: isAyManual ? prev.assessmentYear : calculateAssessmentYear(value),
      }));
    } else if (field === 'assessmentYear') {
      setForm((prev) => {
        const expected = calculateAssessmentYear(prev.financialYear);
        setIsAyManual(value !== expected);
        return { ...prev, assessmentYear: value };
      });
    } else {
      setForm((prev) => ({ ...prev, [field]: value }));
    }
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
    if (submitError) setSubmitError('');
  };

  const handleResetAyToAuto = () => {
    const autoAy = calculateAssessmentYear(form.financialYear);
    setIsAyManual(false);
    setForm((prev) => ({ ...prev, assessmentYear: autoAy }));
    if (errors.assessmentYear) setErrors((prev) => ({ ...prev, assessmentYear: '' }));
  };

  const handleFilePick = (file) => {
    if (!file) return;
    setSubmitError('');
    setErrors((prev) => ({ ...prev, file: '' }));

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setErrors((prev) => ({
        ...prev,
        file: `Unsupported format ".${ext}". Allowed: PDF, DOC, DOCX, XLS, XLSX, CSV, JPG, JPEG, PNG.`,
      }));
      return;
    }

    if (file.size === 0) {
      setErrors((prev) => ({ ...prev, file: 'Selected file is empty.' }));
      return;
    }

    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setErrors((prev) => ({
        ...prev,
        file: `File exceeds the ${MAX_UPLOAD_MB} MB limit.`,
      }));
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (['jpg', 'jpeg', 'png'].includes(ext)) {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl('');
    }

    setSelectedFile({ file, ext });
    if (!isRetryExisting && !pendingDocId && !form.title.trim()) {
      setForm((prev) => ({
        ...prev,
        title: file.name.replace(/\.[^/.]+$/, ''),
      }));
    }
  };

  const clearFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validate = () => {
    const nextErrors = {};
    if (!pendingDocId) {
      if (!form.clientId) nextErrors.clientId = 'Please select an active client.';
      if (!form.title.trim() || form.title.trim().length < 2) {
        nextErrors.title = 'Document title must be at least 2 characters.';
      }
      if (!form.category) nextErrors.category = 'Please select a category.';
      if (!form.financialYear.trim() || !YEAR_REGEX.test(form.financialYear.trim())) {
        nextErrors.financialYear = 'Financial year is required (YYYY-YY, e.g. 2025-26).';
      }
      if (form.assessmentYear.trim() && !YEAR_REGEX.test(form.assessmentYear.trim())) {
        nextErrors.assessmentYear = 'Use YYYY-YY format (e.g. 2026-27).';
      }
    }
    if (!selectedFile) {
      nextErrors.file = 'Please select or drop a file to upload.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (uploading || !validate()) return;

    setUploading(true);
    setProgress(5);
    setSubmitError('');

    let targetDocId = pendingDocId;

    try {
      // Step 1: Create document metadata record only if not already created
      if (!targetDocId) {
        const createRes = await documentService.createDocument({
          clientId: form.clientId,
          title: form.title.trim(),
          category: form.category,
          financialYear: form.financialYear.trim(),
          assessmentYear: form.assessmentYear.trim(),
          description: form.description.trim(),
        });
        targetDocId = createRes.document.id;
        setPendingDocId(targetDocId);
      }

      // Step 2: Upload file to Google Cloud Storage via backend
      const uploadRes = await documentService.uploadDocumentFile(
        targetDocId,
        selectedFile.file,
        (pct) => setProgress(pct)
      );

      onSuccess?.(uploadRes.document);
      onClose();
    } catch (err) {
      setSubmitError(err.message || 'Upload failed. You can retry with the same record.');
    } finally {
      setUploading(false);
    }
  };

  const handleClose = () => {
    if (uploading) return;
    if (pendingDocId && !isRetryExisting) {
      // Refresh list if metadata record was created before upload failed
      onSuccess?.(null, { partial: true });
    }
    onClose();
  };

  const inputClass = (field) =>
    `mt-1 w-full rounded-xl border px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
      errors[field]
        ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
        : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/20'
    }`;

  const isRetrying = Boolean(pendingDocId);

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={isRetryExisting ? `Upload File for ${retryDocument.documentId}` : 'Upload Document'}
      subtitle={
        isRetryExisting
          ? `Attach file to "${retryDocument.title}"`
          : 'Create document record and upload file to private Google Cloud Storage.'
      }
      footer={
        <>
          <button
            type="button"
            onClick={handleClose}
            disabled={uploading}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="unified-upload-form"
            disabled={uploading}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isRetrying ? (
              <RotateCw className="h-4 w-4" />
            ) : (
              <UploadCloud className="h-4 w-4" />
            )}
            {uploading
              ? `Uploading (${progress}%)...`
              : isRetrying
              ? 'Retry Upload'
              : 'Upload Document'}
          </button>
        </>
      }
    >
      <form id="unified-upload-form" onSubmit={handleSubmit} className="space-y-4">
        {submitError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p>{submitError}</p>
              {isRetrying && !isRetryExisting && (
                <p className="mt-1 text-[11px] text-rose-600">
                  Document record was created. Select a valid file and click Retry Upload (no
                  duplicate record will be created).
                </p>
              )}
            </div>
          </div>
        )}

        {!isRetrying ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Client <span className="text-rose-500">*</span>
                </label>
                <SearchableClientSelect
                  value={form.clientId}
                  selectedClient={preselectedClient}
                  disabled={Boolean(preselectedClient || preselectedClientId)}
                  error={errors.clientId}
                  onChange={(clientId) => handleFieldChange('clientId', clientId)}
                />
                {errors.clientId && (
                  <p className="mt-1 text-xs text-rose-600">{errors.clientId}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Document Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => handleFieldChange('title', e.target.value)}
                  placeholder="e.g. ITR-6 Return Acknowledgement"
                  className={inputClass('title')}
                />
                {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title}</p>}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Category <span className="text-rose-500">*</span>
                </label>
                <select
                  value={form.category}
                  onChange={(e) => handleFieldChange('category', e.target.value)}
                  className={inputClass('category')}
                >
                  {DOCUMENT_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
                {errors.category && (
                  <p className="mt-1 text-xs text-rose-600">{errors.category}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Financial Year <span className="text-rose-500">*</span>
                </label>
                <div className="mt-1">
                  <FinancialYearSelect
                    value={form.financialYear}
                    error={errors.financialYear}
                    onChange={(val) => handleFieldChange('financialYear', val)}
                  />
                </div>
                {errors.financialYear && (
                  <p className="mt-1 text-xs text-rose-600">{errors.financialYear}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Assessment Year
                  </label>
                  {isAyManual ? (
                    <button
                      type="button"
                      onClick={handleResetAyToAuto}
                      className="text-[11px] font-semibold text-blue-600 hover:underline"
                      title="Reset to automatically calculated Assessment Year"
                    >
                      Manual · Reset
                    </button>
                  ) : (
                    <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                      Auto
                    </span>
                  )}
                </div>
                <div className="mt-1">
                  <AssessmentYearSelect
                    value={form.assessmentYear}
                    error={errors.assessmentYear}
                    onChange={(val) => handleFieldChange('assessmentYear', val)}
                  />
                </div>
                {errors.assessmentYear && (
                  <p className="mt-1 text-xs text-rose-600">{errors.assessmentYear}</p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Description <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => handleFieldChange('description', e.target.value)}
                placeholder="Acknowledgement number, UDIN, or remarks..."
                className={inputClass('description')}
              />
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
            <p className="font-semibold text-slate-900">{form.title}</p>
            <p className="mt-0.5 text-slate-500">
              {DOCUMENT_CATEGORIES.find((c) => c.value === form.category)?.label || form.category}{' '}
              · FY {form.financialYear}
            </p>
          </div>
        )}

        {/* File Dropzone */}
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Select File <span className="text-rose-500">*</span>
          </label>

          {!selectedFile ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFilePick(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/60'
                  : 'border-slate-200 bg-slate-50/50 hover:border-blue-400 hover:bg-blue-50/30'
              }`}
            >
              <UploadCloud className="h-7 w-7 text-blue-600" />
              <p className="mt-2 text-sm font-semibold text-slate-800">
                Drag and drop file here, or <span className="text-blue-600 underline">browse</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                PDF, DOC, DOCX, XLS, XLSX, CSV, JPG, JPEG, PNG (Max {MAX_UPLOAD_MB} MB)
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPT_ATTR}
                onChange={(e) => handleFilePick(e.target.files?.[0])}
                className="hidden"
              />
            </div>
          ) : (
            <div className="mt-1.5 rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="Preview"
                      className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover"
                    />
                  ) : (
                    <FileTypeIcon fileType={selectedFile.ext} size="sm" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {selectedFile.file.name}
                    </p>
                    <p className="flex items-center gap-1 text-xs text-slate-500">
                      <FileCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                      {formatFileSize(selectedFile.file.size)} · {selectedFile.ext.toUpperCase()}
                    </p>
                  </div>
                </div>
                {!uploading && (
                  <button
                    type="button"
                    onClick={clearFile}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                    aria-label="Remove file"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {uploading && (
                <div className="mt-3 space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-blue-700">
                    <span>Uploading to private Google Cloud Storage vault...</span>
                    <span>{progress}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-200"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {errors.file && <p className="mt-1.5 text-xs text-rose-600">{errors.file}</p>}
        </div>
      </form>
    </Modal>
  );
}
