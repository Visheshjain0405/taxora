import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  FolderPlus,
  Layers,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { clientService } from '../services/clientService';
import { DOCUMENT_CATEGORIES, getCategoryMeta } from '../services/documentService';
import { bulkUploadService } from '../services/bulkUploadService';
import { aiProcessingService } from '../services/aiProcessingService';
import { useTaxora } from '../context/TaxoraContext';
import { PageHeader } from '../components/ui/PageHeader';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { SearchableClientSelect } from '../components/clients/SearchableClientSelect';
import { FinancialYearSelect } from '../components/documents/FinancialYearSelect';
import { AssessmentYearSelect } from '../components/documents/AssessmentYearSelect';
import {
  calculateAssessmentYear,
  getCurrentIndianFinancialYear,
} from '../utils/financialYear';
import { formatFileSize } from '../utils/formatters';

const MAX_BATCH_FILES = 500;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['pdf', 'jpg', 'jpeg', 'png']);

function getFileExtension(fileName) {
  const parts = String(fileName || '').split('.');
  return parts.length > 1 ? parts.pop().toLowerCase() : '';
}

function deriveDefaultTitle(fileName) {
  const idx = String(fileName || '').lastIndexOf('.');
  const base = idx > 0 ? fileName.slice(0, idx) : fileName;
  return (base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Uploaded Document').slice(
    0,
    180
  );
}

function validateFileFormatAndSize(item) {
  const errors = [];
  if (!ALLOWED_EXTENSIONS.has(item.extension)) {
    errors.push('Unsupported format (PDF, JPG, JPEG, PNG only)');
  }
  if (!item.fileSize || item.fileSize <= 0) {
    errors.push('File is empty');
  } else if (item.fileSize > MAX_FILE_BYTES) {
    errors.push('Exceeds 25 MB limit');
  }
  return errors;
}

export function BulkDocumentUploadPage() {
  const { showToast } = useTaxora();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const abortControllersRef = useRef(new Map());
  const cancelledRef = useRef(false);

  const defaultFy = getCurrentIndianFinancialYear();
  const defaultAy = calculateAssessmentYear(defaultFy);

  const [clients, setClients] = useState([]);
  const [loadingClients, setLoadingClients] = useState(true);

  // Steps: 'select' | 'review' | 'uploading'
  const [step, setStep] = useState('select');
  const [isDragging, setIsDragging] = useState(false);

  // Batch items
  const [items, setItems] = useState([]);
  const [selectedKeys, setSelectedKeys] = useState(new Set());
  const [filterMode, setFilterMode] = useState('all');
  const [reviewFilter, setReviewFilter] = useState('all'); // all | analyzed | high_confidence | needs_review | unmatched | failed

  // Bulk assignment toolbar state
  const [bulkClientId, setBulkClientId] = useState('');
  const [bulkCategory, setBulkCategory] = useState('ITR');
  const [bulkFy, setBulkFy] = useState(defaultFy);
  const [bulkAy, setBulkAy] = useState(defaultAy);

  // Pre-upload AI analysis state
  const [aiAnalysing, setAiAnalysing] = useState(false);
  const [aiProgress, setAiProgress] = useState({ done: 0, total: 0 });
  const [draftTag] = useState(() => `DRAFT-${Date.now().toString(36).toUpperCase()}`);

  // Upload processing state
  const [concurrency, setConcurrency] = useState(4);
  const [batchId, setBatchId] = useState('');
  const [batchStatus, setBatchStatus] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [validatingServer, setValidatingServer] = useState(false);
  const [serverError, setServerError] = useState('');

  // Post-upload AI confirmation modal (optional for manual batches)
  const [aiConfirmOpen, setAiConfirmOpen] = useState(false);
  const [aiSummary, setAiSummary] = useState(null);
  const [aiStarting, setAiStarting] = useState(false);

  useEffect(() => {
    let active = true;
    clientService
      .getClients({ page: 1, limit: 500, status: 'ACTIVE' })
      .then((res) => {
        if (active) setClients(res.items || []);
      })
      .catch(() => {
        if (active) showToast('Failed to load clients list.', 'error');
      })
      .finally(() => {
        if (active) setLoadingClients(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const clientMap = useMemo(() => {
    const map = new Map();
    for (const c of clients) map.set(c.id, c);
    return map;
  }, [clients]);

  const handleAddFiles = useCallback(
    (fileList) => {
      const incoming = Array.from(fileList || []);
      if (incoming.length === 0) return;

      setItems((prev) => {
        const existingSignatures = new Set(
          prev.map((it) => `${it.fileName.toLowerCase()}::${it.fileSize}`)
        );

        const additions = [];
        let duplicateCount = 0;
        let limitExceeded = false;

        for (const file of incoming) {
          if (prev.length + additions.length >= MAX_BATCH_FILES) {
            limitExceeded = true;
            break;
          }
          const sig = `${file.name.toLowerCase()}::${file.size}`;
          if (existingSignatures.has(sig)) {
            duplicateCount += 1;
            continue;
          }
          existingSignatures.add(sig);

          const extension = getFileExtension(file.name);
          const itemKey = `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

          additions.push({
            itemKey,
            file,
            fileName: file.name,
            fileSize: file.size,
            extension,
            clientId: '',
            category: 'ITR',
            financialYear: defaultFy,
            assessmentYear: defaultAy,
            title: deriveDefaultTitle(file.name),
            description: '',
            approvedForUpload: false,
            aiStatus: 'IDLE', // IDLE | ANALYSING | COMPLETED | FAILED
            aiData: null,
            aiError: '',
            uploadStatus: 'PENDING', // PENDING | UPLOADING | UPLOADED | FAILED | CANCELLED
            progress: 0,
            errorMessage: '',
            documentId: null,
          });
        }

        if (duplicateCount > 0) {
          showToast(`Skipped ${duplicateCount} duplicate file(s) already in batch.`, 'info');
        }
        if (limitExceeded) {
          showToast(`Maximum ${MAX_BATCH_FILES} files allowed per batch.`, 'error');
        }
        return [...prev, ...additions];
      });
    },
    [defaultFy, defaultAy, showToast]
  );

  const computedItems = useMemo(
    () =>
      items.map((item) => {
        const fileErrors = validateFileFormatAndSize(item);
        const hasFormatOrSizeError = fileErrors.length > 0;
        const isAssigned = Boolean(item.clientId);
        const isReady = !hasFormatOrSizeError && isAssigned && Boolean(item.category);
        return {
          ...item,
          fileErrors,
          hasFormatOrSizeError,
          isAssigned,
          isReady,
        };
      }),
    [items]
  );

  const stats = useMemo(() => {
    let totalSize = 0;
    let assigned = 0;
    let unassigned = 0;
    let invalid = 0;
    let ready = 0;
    let approved = 0;
    let aiCompleted = 0;
    let aiFailed = 0;
    let uploaded = 0;
    let failed = 0;
    let pending = 0;
    let cancelled = 0;

    for (const it of computedItems) {
      totalSize += it.fileSize || 0;
      if (it.isAssigned) assigned += 1;
      else unassigned += 1;
      if (it.hasFormatOrSizeError) invalid += 1;
      if (it.isReady) ready += 1;
      if (it.isReady && it.approvedForUpload) approved += 1;
      if (it.aiStatus === 'COMPLETED') aiCompleted += 1;
      if (it.aiStatus === 'FAILED') aiFailed += 1;

      if (it.uploadStatus === 'UPLOADED') uploaded += 1;
      else if (it.uploadStatus === 'FAILED') failed += 1;
      else if (it.uploadStatus === 'CANCELLED') cancelled += 1;
      else pending += 1;
    }

    return {
      total: computedItems.length,
      totalSize,
      assigned,
      unassigned,
      invalid,
      ready,
      approved,
      aiCompleted,
      aiFailed,
      uploaded,
      failed,
      pending,
      cancelled,
    };
  }, [computedItems]);

  const filteredItems = useMemo(() => {
    if (filterMode === 'assigned') return computedItems.filter((i) => i.isAssigned);
    if (filterMode === 'unassigned') return computedItems.filter((i) => !i.isAssigned);
    if (filterMode === 'invalid') return computedItems.filter((i) => i.hasFormatOrSizeError);
    if (filterMode === 'ready') return computedItems.filter((i) => i.isReady);
    return computedItems;
  }, [computedItems, filterMode]);

  const filteredReviewItems = useMemo(() => {
    if (reviewFilter === 'analyzed') {
      return computedItems.filter((i) => i.aiStatus === 'COMPLETED');
    }
    if (reviewFilter === 'high_confidence') {
      return computedItems.filter(
        (i) => i.aiStatus === 'COMPLETED' && i.aiData?.matchStatus === 'MATCHED'
      );
    }
    if (reviewFilter === 'needs_review') {
      return computedItems.filter(
        (i) =>
          i.aiStatus === 'COMPLETED' &&
          (i.aiData?.matchStatus === 'LOW_CONFIDENCE' || !i.isAssigned)
      );
    }
    if (reviewFilter === 'unmatched') {
      return computedItems.filter((i) => !i.isAssigned);
    }
    if (reviewFilter === 'failed') {
      return computedItems.filter((i) => i.aiStatus === 'FAILED');
    }
    return computedItems;
  }, [computedItems, reviewFilter]);

  const updateItem = (itemKey, patch) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.itemKey !== itemKey) return it;
        const next = { ...it, ...patch };
        if (patch.financialYear !== undefined && patch.assessmentYear === undefined) {
          next.assessmentYear = calculateAssessmentYear(patch.financialYear);
        }
        return next;
      })
    );
  };

  const removeItem = (itemKey) => {
    setItems((prev) => prev.filter((it) => it.itemKey !== itemKey));
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      next.delete(itemKey);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    const filteredKeys = filteredItems.map((i) => i.itemKey);
    const allSelected =
      filteredKeys.length > 0 && filteredKeys.every((k) => selectedKeys.has(k));
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        filteredKeys.forEach((k) => next.delete(k));
      } else {
        filteredKeys.forEach((k) => next.add(k));
      }
      return next;
    });
  };

  const applyBulkAssignment = () => {
    if (selectedKeys.size === 0) {
      showToast('Select at least one file to apply bulk assignment.', 'error');
      return;
    }

    setItems((prev) =>
      prev.map((it) => {
        if (!selectedKeys.has(it.itemKey)) return it;
        const nextClientId = bulkClientId || it.clientId;
        return {
          ...it,
          ...(bulkClientId ? { clientId: bulkClientId } : {}),
          category: bulkCategory || it.category,
          financialYear: bulkFy,
          assessmentYear: bulkAy,
          approvedForUpload: Boolean(nextClientId),
        };
      })
    );
    showToast(`Applied assignment to ${selectedKeys.size} selected file(s).`, 'success');
  };

  const runAiAnalysisForItems = async (targetItems) => {
    if (targetItems.length === 0) {
      setStep('review');
      return;
    }

    setServerError('');
    setAiAnalysing(true);
    setAiProgress({ done: 0, total: targetItems.length });
    setStep('review');

    let nextIdx = 0;
    let completedCount = 0;
    const workerCount = Math.min(2, targetItems.length);

    const worker = async () => {
      while (true) {
        const idx = nextIdx;
        nextIdx += 1;
        if (idx >= targetItems.length) break;

        const target = targetItems[idx];
        updateItem(target.itemKey, { aiStatus: 'ANALYSING', aiError: '' });

        try {
          const res = await aiProcessingService.analyzeFile(target.itemKey, target.file, {
            batchTag: draftTag,
          });
          const analysis = res.analysis || {};

          setItems((prev) =>
            prev.map((it) => {
              if (it.itemKey !== target.itemKey) return it;
              const autoClient =
                !it.clientId &&
                analysis.matchStatus === 'MATCHED' &&
                analysis.suggestedClientId
                  ? analysis.suggestedClientId
                  : it.clientId;

              return {
                ...it,
                aiStatus: 'COMPLETED',
                aiData: analysis,
                aiError: '',
                clientId: autoClient,
                category: analysis.category || it.category,
                financialYear: analysis.financialYear || it.financialYear,
                assessmentYear:
                  analysis.assessmentYear ||
                  (analysis.financialYear
                    ? calculateAssessmentYear(analysis.financialYear)
                    : it.assessmentYear),
                title: analysis.title || it.title,
                approvedForUpload: Boolean(autoClient),
              };
            })
          );
        } catch (err) {
          updateItem(target.itemKey, {
            aiStatus: 'FAILED',
            aiError: err.message || 'AI analysis failed.',
          });
        } finally {
          completedCount += 1;
          setAiProgress({ done: completedCount, total: targetItems.length });
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => worker()));
    setAiAnalysing(false);
  };

  const handleAnalyseWithAi = async () => {
    setServerError('');
    if (stats.total === 0) {
      showToast('Select at least one PDF or image file first.', 'error');
      return;
    }
    if (stats.invalid > 0) {
      showToast('Remove invalid format or oversized files before AI analysis.', 'error');
      return;
    }

    // Idempotent: skip files already analyzed successfully
    const targets = computedItems.filter((it) => it.aiStatus !== 'COMPLETED');
    await runAiAnalysisForItems(targets);
  };

  const handleRetryFailedAi = async () => {
    const failedTargets = computedItems.filter((it) => it.aiStatus === 'FAILED');
    if (failedTargets.length === 0) return;
    await runAiAnalysisForItems(failedTargets);
  };

  const handleProceedManualReview = async () => {
    setServerError('');
    if (stats.total === 0) {
      showToast('Add at least one file before reviewing.', 'error');
      return;
    }
    if (stats.invalid > 0) {
      showToast('Remove or fix invalid files before proceeding to review.', 'error');
      return;
    }
    setItems((prev) =>
      prev.map((it) => ({
        ...it,
        approvedForUpload: Boolean(it.clientId),
      }))
    );
    setStep('review');
  };

  const runUploadQueue = async (activeBatchId, queueItems) => {
    cancelledRef.current = false;
    setIsProcessing(true);
    setBatchStatus('IN_PROGRESS');

    let nextIndex = 0;
    const workerCount = Math.min(Math.max(1, Number(concurrency) || 4), queueItems.length);

    const worker = async () => {
      while (!cancelledRef.current) {
        const currentIndex = nextIndex;
        nextIndex += 1;
        if (currentIndex >= queueItems.length) break;

        const target = queueItems[currentIndex];
        const controller = new AbortController();
        abortControllersRef.current.set(target.itemKey, controller);

        updateItem(target.itemKey, {
          uploadStatus: 'UPLOADING',
          progress: 5,
          errorMessage: '',
        });

        try {
          const res = await bulkUploadService.uploadBatchItem(
            activeBatchId,
            target.itemKey,
            target.file,
            {
              signal: controller.signal,
              onProgress: (pct) => {
                updateItem(target.itemKey, { progress: pct });
              },
            }
          );

          updateItem(target.itemKey, {
            uploadStatus: 'UPLOADED',
            progress: 100,
            documentId: res.documentId || res.item?.documentId || null,
            errorMessage: '',
          });
        } catch (err) {
          if (cancelledRef.current || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
            updateItem(target.itemKey, {
              uploadStatus: 'CANCELLED',
              errorMessage: 'Cancelled by user.',
            });
          } else {
            updateItem(target.itemKey, {
              uploadStatus: 'FAILED',
              errorMessage: err.message || 'Upload failed.',
            });
            if (err?.status === 401) {
              cancelledRef.current = true;
              setServerError('Your session expired. Please sign in again and retry failed files.');
            }
          }
        } finally {
          abortControllersRef.current.delete(target.itemKey);
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    try {
      const statusRes = await bulkUploadService.getBatchStatus(activeBatchId);
      setBatchStatus(statusRes.batch?.status || 'COMPLETED');
    } catch {
      // Ignore if session expired
    }
    setIsProcessing(false);
  };

  const handleConfirmAndStartUpload = async () => {
    setServerError('');
    const approvedItems = computedItems.filter((it) => it.isReady && it.approvedForUpload);
    if (approvedItems.length === 0) {
      showToast('Approve at least one assigned document to upload.', 'error');
      return;
    }

    setValidatingServer(true);
    try {
      const payloadItems = approvedItems.map((it) => ({
        itemKey: it.itemKey,
        fileName: it.fileName,
        fileSize: it.fileSize,
        clientId: it.clientId,
        category: it.category,
        financialYear: it.financialYear,
        assessmentYear: it.assessmentYear,
        title: it.title,
        description: it.description,
      }));

      const valRes = await bulkUploadService.validateItems(payloadItems);
      if (!valRes.valid) {
        const firstErr = valRes.results?.find((r) => !r.valid)?.errors?.[0];
        setServerError(firstErr || 'Server validation failed for one or more approved files.');
        return;
      }

      setStep('uploading');
      setIsProcessing(true);

      const createRes = await bulkUploadService.createBatch(payloadItems);
      const createdBatchId = createRes.batch.batchId;
      setBatchId(createdBatchId);
      await runUploadQueue(createdBatchId, approvedItems);
    } catch (err) {
      setServerError(err.message || 'Failed to start bulk upload batch.');
      setIsProcessing(false);
    } finally {
      setValidatingServer(false);
    }
  };

  const handleRetryFailed = async () => {
    if (!batchId) return;
    setServerError('');
    const failedItems = computedItems.filter((it) => it.uploadStatus === 'FAILED');
    if (failedItems.length === 0) return;

    try {
      await bulkUploadService.retryFailed(
        batchId,
        failedItems.map((f) => f.itemKey)
      );
      await runUploadQueue(batchId, failedItems);
    } catch (err) {
      setServerError(err.message || 'Failed to prepare retry.');
    }
  };

  const handleCancelPending = async () => {
    cancelledRef.current = true;
    abortControllersRef.current.forEach((ctrl) => ctrl.abort());
    abortControllersRef.current.clear();

    if (batchId) {
      try {
        const res = await bulkUploadService.cancelBatch(batchId);
        setBatchStatus(res.batch?.status || 'CANCELLED');
      } catch {
        // Ignore network errors on cancel
      }
    }

    setItems((prev) =>
      prev.map((it) =>
        it.uploadStatus === 'PENDING' || it.uploadStatus === 'UPLOADING'
          ? { ...it, uploadStatus: 'CANCELLED', errorMessage: 'Cancelled by user.' }
          : it
      )
    );
    setIsProcessing(false);
    showToast('Pending uploads cancelled.', 'info');
  };

  const handleOpenAiConfirm = async () => {
    if (!batchId) return;
    try {
      const summary = await aiProcessingService.getBatchSummary(batchId);
      setAiSummary(summary);
      setAiConfirmOpen(true);
    } catch (err) {
      showToast(err.message || 'Failed to load AI processing summary.', 'error');
    }
  };

  const handleConfirmStartAi = async () => {
    if (!batchId) return;
    setAiStarting(true);
    try {
      await aiProcessingService.startBatchProcessing(batchId);
      setAiConfirmOpen(false);
      showToast('Gemini AI processing started.', 'success');
      navigate(`/documents/bulk-upload/${batchId}/ai-review`);
    } catch (err) {
      showToast(err.message || 'Failed to start AI processing.', 'error');
    } finally {
      setAiStarting(false);
    }
  };

  const uploadedBatchItems = computedItems.filter((it) => it.isReady && it.approvedForUpload);
  const overallProgress =
    uploadedBatchItems.length > 0
      ? Math.round(((stats.uploaded + stats.failed + stats.cancelled) / uploadedBatchItems.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bulk Document Upload"
        subtitle="Select multiple PDF or image documents, let Gemini AI suggest clients & metadata, review and approve, then upload to private Google Cloud Storage."
        actions={
          <Link
            to="/documents"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Documents
          </Link>
        }
      />

      {/* Step Indicator */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 text-xs font-semibold shadow-xs">
        <span className={step === 'select' ? 'text-blue-600' : 'text-emerald-600'}>
          1. Select Files (Optional Manual Assignment)
        </span>
        <span className="text-slate-300">/</span>
        <span
          className={
            step === 'review'
              ? 'text-blue-600'
              : step === 'uploading'
                ? 'text-emerald-600'
                : 'text-slate-400'
          }
        >
          2. AI Analysis, Review &amp; Approve
        </span>
        <span className="text-slate-300">/</span>
        <span className={step === 'uploading' ? 'text-blue-600' : 'text-slate-400'}>
          3. Upload to GCS &amp; Summary
        </span>
      </div>

      {serverError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      {/* STEP 1: SELECT FILES */}
      {step === 'select' && (
        <div className="space-y-5">
          {/* Drag and Drop Area */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleAddFiles(e.dataTransfer.files);
            }}
            className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${
              isDragging
                ? 'border-blue-500 bg-blue-50/70'
                : 'border-slate-300 bg-white hover:border-blue-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png"
              className="hidden"
              onChange={(e) => {
                handleAddFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <UploadCloud className="h-6 w-6" />
            </div>
            <h2 className="mt-3 font-display text-base font-bold text-slate-900">
              Drag &amp; drop PDF or image files here
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              1–500 files supported (max 25 MB each). No manual client assignment required before AI analysis.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              <FolderPlus className="h-4 w-4" />
              {items.length > 0 ? 'Add More Files' : 'Select Files'}
            </button>
          </div>

          {items.length > 0 && (
            <>
              {/* Summary Bar */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
                  <p className="text-[11px] font-medium text-slate-500">Total Selected</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-slate-900">
                    {stats.total} files
                  </p>
                  <p className="text-[11px] text-slate-500">{formatFileSize(stats.totalSize)}</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
                  <p className="text-[11px] font-medium text-slate-500">Assigned</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-blue-700">
                    {stats.assigned}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
                  <p className="text-[11px] font-medium text-slate-500">Unassigned</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-amber-600">
                    {stats.unassigned}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
                  <p className="text-[11px] font-medium text-slate-500">Invalid Files</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-rose-600">
                    {stats.invalid}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
                  <p className="text-[11px] font-medium text-slate-500">Ready to Upload</p>
                  <p className="mt-0.5 font-display text-lg font-bold text-emerald-600">
                    {stats.ready}
                  </p>
                </div>
              </div>

              {/* Action Bar: AI Analysis vs Manual Review */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
                <div>
                  <p className="font-display text-sm font-bold text-slate-900">
                    Smart AI Document Classification &amp; Client Matching
                  </p>
                  <p className="text-xs text-slate-600">
                    Gemini AI reads your PDFs and images, suggests document categories, financial years, and matching clients before uploading to private storage.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleProceedManualReview}
                    disabled={stats.total === 0 || stats.invalid > 0 || aiAnalysing}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Review Manually
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleAnalyseWithAi}
                    disabled={stats.total === 0 || stats.invalid > 0 || aiAnalysing}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
                  >
                    {aiAnalysing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Analysing with AI ({aiProgress.done}/{aiProgress.total})...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        Analyse with AI ({stats.total} {stats.total === 1 ? 'file' : 'files'})
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Bulk Manual Assignment Toolbar */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <Layers className="h-4 w-4 text-blue-600" />
                    <span>Optional Manual Bulk Assign ({selectedKeys.size} selected)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleSelectAllFiltered}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Toggle All Filtered
                    </button>
                    {selectedKeys.size > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedKeys(new Set())}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        Clear Selection
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Client
                    </label>
                    <SearchableClientSelect
                      clients={clients}
                      value={bulkClientId}
                      onChange={setBulkClientId}
                      placeholder={loadingClients ? 'Loading clients...' : 'Select client...'}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Category
                    </label>
                    <select
                      value={bulkCategory}
                      onChange={(e) => setBulkCategory(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      {DOCUMENT_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Financial Year
                    </label>
                    <FinancialYearSelect
                      value={bulkFy}
                      onChange={(val) => {
                        setBulkFy(val);
                        setBulkAy(calculateAssessmentYear(val));
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                      Assessment Year
                    </label>
                    <AssessmentYearSelect value={bulkAy} onChange={setBulkAy} />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={applyBulkAssignment}
                      className="w-full rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                    >
                      Apply to Selected
                    </button>
                  </div>
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { key: 'all', label: `All (${stats.total})` },
                  { key: 'assigned', label: `Assigned (${stats.assigned})` },
                  { key: 'unassigned', label: `Unassigned (${stats.unassigned})` },
                  { key: 'invalid', label: `Invalid (${stats.invalid})` },
                  { key: 'ready', label: `Ready (${stats.ready})` },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilterMode(tab.key)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      filterMode === tab.key
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Selected File List */}
              <div className="space-y-3">
                {filteredItems.map((item) => {
                  const isChecked = selectedKeys.has(item.itemKey);
                  return (
                    <div
                      key={item.itemKey}
                      className={`rounded-2xl border bg-white p-4 shadow-xs ${
                        item.hasFormatOrSizeError
                          ? 'border-rose-200 bg-rose-50/30'
                          : 'border-slate-200/80'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {
                              setSelectedKeys((prev) => {
                                const next = new Set(prev);
                                if (next.has(item.itemKey)) next.delete(item.itemKey);
                                else next.add(item.itemKey);
                                return next;
                              });
                            }}
                            aria-label={`Select ${item.fileName}`}
                            className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <FileText className="h-4 w-4 text-blue-600" />
                              <span className="text-sm font-semibold text-slate-900">
                                {item.fileName}
                              </span>
                              <Badge variant="slate">
                                {item.extension.toUpperCase() || 'FILE'} · {formatFileSize(item.fileSize)}
                              </Badge>
                              {item.hasFormatOrSizeError ? (
                                <Badge variant="rose" dot>
                                  Invalid File
                                </Badge>
                              ) : item.isAssigned ? (
                                <Badge variant="emerald" dot>
                                  Assigned
                                </Badge>
                              ) : (
                                <Badge variant="blue" dot>
                                  Ready for AI
                                </Badge>
                              )}
                            </div>
                            {item.fileErrors.length > 0 && (
                              <p className="mt-1 text-xs text-rose-600">
                                {item.fileErrors.join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeItem(item.itemKey)}
                          aria-label={`Remove ${item.fileName}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* STEP 2: AI REVIEW & APPROVAL */}
      {step === 'review' && (
        <div className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Review Suggestions &amp; Approve for Upload
              </h2>
              <p className="text-xs text-slate-500">
                {aiAnalysing
                  ? `Analysing documents with Gemini AI (${aiProgress.done}/${aiProgress.total})...`
                  : `${stats.aiCompleted} analysed · ${stats.approved} approved for GCS upload · ${stats.unassigned} unmatched/draft`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {stats.aiFailed > 0 && (
                <button
                  type="button"
                  disabled={aiAnalysing}
                  onClick={handleRetryFailedAi}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {aiAnalysing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  {aiAnalysing ? 'Retrying AI...' : `Retry Failed AI (${stats.aiFailed})`}
                </button>
              )}
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-600">Concurrency:</label>
                <select
                  value={concurrency}
                  onChange={(e) => setConcurrency(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-800"
                >
                  <option value={3}>3 parallel</option>
                  <option value={4}>4 parallel</option>
                  <option value={5}>5 parallel</option>
                </select>
              </div>
            </div>
          </div>

          {/* AI Analysis Progress Loader Banner */}
          {aiAnalysing && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
              <div className="flex items-center justify-between gap-3 text-xs font-semibold text-blue-900">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  <span>
                    Analysing documents with Gemini AI ({aiProgress.done} of {aiProgress.total} completed)...
                  </span>
                </div>
                <span>
                  {Math.round((aiProgress.done / Math.max(1, aiProgress.total)) * 100)}%
                </span>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-blue-100">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-300"
                  style={{
                    width: `${Math.round((aiProgress.done / Math.max(1, aiProgress.total)) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Review Filters */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'all', label: `All (${stats.total})` },
              { key: 'analyzed', label: `Successfully analysed (${stats.aiCompleted})` },
              { key: 'high_confidence', label: 'High-confidence matches' },
              { key: 'needs_review', label: 'Needs review' },
              { key: 'unmatched', label: `Unmatched (${stats.unassigned})` },
              { key: 'failed', label: `Failed (${stats.aiFailed})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setReviewFilter(tab.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  reviewFilter === tab.key
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Editable AI Review Cards */}
          <div className="space-y-4">
            {filteredReviewItems.map((item) => {
              const ai = item.aiData;
              const matchConf = ai?.matchConfidence ?? 0;
              return (
                <div
                  key={item.itemKey}
                  className={`rounded-2xl border p-4 space-y-3 ${
                    item.aiStatus === 'FAILED'
                      ? 'border-rose-200 bg-rose-50/30'
                      : !item.isAssigned
                        ? 'border-amber-200 bg-amber-50/20'
                        : 'border-slate-200/80 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={item.approvedForUpload && item.isReady}
                        disabled={!item.isReady}
                        onChange={(e) =>
                          updateItem(item.itemKey, { approvedForUpload: e.target.checked })
                        }
                        aria-label={`Approve ${item.fileName} for upload`}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{item.fileName}</span>
                          <Badge variant="slate">{formatFileSize(item.fileSize)}</Badge>
                          {item.aiStatus === 'ANALYSING' && (
                            <Badge variant="blue" dot>
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                              Analysing
                            </Badge>
                          )}
                          {item.aiStatus === 'COMPLETED' && (
                            <Badge variant="emerald" dot>
                              AI: {ai?.documentType || getCategoryMeta(ai?.category).label} (
                              {Math.round((ai?.classificationConfidence || 0) * 100)}%)
                            </Badge>
                          )}
                          {item.aiStatus === 'FAILED' && (
                            <Badge variant="rose" dot>
                              AI Failed
                            </Badge>
                          )}
                          {ai?.suggestedClientName && (
                            <Badge variant={ai.matchStatus === 'MATCHED' ? 'blue' : 'amber'}>
                              Suggested: {ai.suggestedClientName} ({Math.round(matchConf * 100)}%)
                            </Badge>
                          )}
                        </div>
                        {ai?.explanation && (
                          <p className="mt-1 text-[11px] text-slate-500">
                            {ai.explanation} {ai.matchReason ? `· ${ai.matchReason}` : ''}
                          </p>
                        )}
                        {item.aiError && (
                          <p className="mt-1 text-xs text-rose-600">{item.aiError}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {ai?.suggestedClientId && item.clientId !== ai.suggestedClientId && (
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(item.itemKey, {
                              clientId: ai.suggestedClientId,
                              approvedForUpload: true,
                            })
                          }
                          className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                        >
                          Accept Suggested Client
                        </button>
                      )}
                      {item.isAssigned && (
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(item.itemKey, { clientId: '', approvedForUpload: false })
                          }
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          Mark Unmatched
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeItem(item.itemKey)}
                        className="rounded-lg p-1 text-slate-400 hover:text-rose-600"
                        aria-label={`Remove ${item.fileName}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Client Assignment
                      </label>
                      <SearchableClientSelect
                        clients={clients}
                        value={item.clientId}
                        onChange={(val) =>
                          updateItem(item.itemKey, {
                            clientId: val,
                            approvedForUpload: Boolean(val),
                          })
                        }
                        placeholder="Unmatched (excluded from upload)..."
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Category
                      </label>
                      <select
                        value={item.category}
                        onChange={(e) => updateItem(item.itemKey, { category: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                      >
                        {DOCUMENT_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Financial Year
                      </label>
                      <FinancialYearSelect
                        value={item.financialYear}
                        onChange={(val) => updateItem(item.itemKey, { financialYear: val })}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Assessment Year
                      </label>
                      <AssessmentYearSelect
                        value={item.assessmentYear}
                        onChange={(val) => updateItem(item.itemKey, { assessmentYear: val })}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">
                        Document Title
                      </label>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => updateItem(item.itemKey, { title: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setStep('select')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to File Selection
            </button>
            <button
              type="button"
              onClick={handleConfirmAndStartUpload}
              disabled={validatingServer || aiAnalysing || stats.approved === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {validatingServer ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Validating &amp; Preparing Upload...
                </>
              ) : (
                <>
                  <UploadCloud className="h-4 w-4" />
                  Approve &amp; Upload ({stats.approved} {stats.approved === 1 ? 'file' : 'files'})
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: UPLOAD PROGRESS & COMPLETION SUMMARY */}
      {step === 'uploading' && (
        <div className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {isProcessing && <Loader2 className="h-5 w-5 animate-spin text-blue-600" />}
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {isProcessing ? 'Uploading Approved Documents...' : 'Batch Upload'}{' '}
                  {batchId ? `· ${batchId}` : ''}
                </h2>
                <p className="text-xs text-slate-500">
                  Status: {batchStatus || 'INITIALIZING'} · Overall progress: {overallProgress}%
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isProcessing && (
                <button
                  type="button"
                  onClick={handleCancelPending}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <XCircle className="h-4 w-4" />
                  Cancel Pending
                </button>
              )}
              {!isProcessing && stats.failed > 0 && (
                <button
                  type="button"
                  onClick={handleRetryFailed}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry Failed ({stats.failed})
                </button>
              )}
              {!isProcessing && stats.uploaded > 0 && batchId && (
                <button
                  type="button"
                  onClick={handleOpenAiConfirm}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Sparkles className="h-4 w-4" />
                  Run Post-Upload AI Review
                </button>
              )}
              {!isProcessing && (
                <Link
                  to="/documents"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  View Documents
                </Link>
              )}
            </div>
          </div>

          <div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-200"
                style={{ width: `${overallProgress}%` }}
              />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                <span className="text-slate-500">Approved Batch:</span>{' '}
                <strong className="text-slate-900">{uploadedBatchItems.length}</strong>
              </div>
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2 text-xs">
                <span className="text-emerald-700">Uploaded:</span>{' '}
                <strong className="text-emerald-800">{stats.uploaded}</strong>
              </div>
              <div className="rounded-xl border border-rose-100 bg-rose-50/60 px-3 py-2 text-xs">
                <span className="text-rose-700">Failed:</span>{' '}
                <strong className="text-rose-800">{stats.failed}</strong>
              </div>
              <div className="rounded-xl border border-amber-100 bg-amber-50/60 px-3 py-2 text-xs">
                <span className="text-amber-700">Excluded / Unmatched:</span>{' '}
                <strong className="text-amber-800">{stats.total - uploadedBatchItems.length}</strong>
              </div>
            </div>
          </div>

          <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200/80">
            {uploadedBatchItems.map((it) => {
              const client = clientMap.get(it.clientId);
              return (
                <div key={it.itemKey} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900">{it.fileName}</p>
                    <p className="text-[11px] text-slate-500">
                      {client ? client.fullName : 'Client'} · {getCategoryMeta(it.category).label}
                    </p>
                    {it.errorMessage && (
                      <p className="mt-0.5 text-[11px] text-rose-600">{it.errorMessage}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {it.uploadStatus === 'UPLOADING' && (
                      <div className="flex items-center gap-2 text-blue-600">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{it.progress}%</span>
                      </div>
                    )}
                    {it.uploadStatus === 'UPLOADED' && (
                      <Badge variant="emerald" dot>
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        Uploaded
                      </Badge>
                    )}
                    {it.uploadStatus === 'FAILED' && (
                      <Badge variant="rose" dot>
                        <ShieldAlert className="mr-1 h-3 w-3" />
                        Failed
                      </Badge>
                    )}
                    {it.uploadStatus === 'PENDING' && (
                      <Badge variant="amber" dot>
                        <Clock className="mr-1 h-3 w-3" />
                        Pending
                      </Badge>
                    )}
                    {it.uploadStatus === 'CANCELLED' && (
                      <Badge variant="slate" dot>
                        Cancelled
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Post-Upload AI Confirmation Modal */}
      <Modal
        isOpen={aiConfirmOpen}
        onClose={() => !aiStarting && setAiConfirmOpen(false)}
        title="Run Gemini AI Document Processing"
        footer={
          <>
            <button
              type="button"
              disabled={aiStarting}
              onClick={() => setAiConfirmOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={aiStarting || !aiSummary?.geminiConfigured || (aiSummary?.eligibleCount || 0) === 0}
              onClick={handleConfirmStartAi}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {aiStarting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {aiStarting ? 'Starting AI Analysis...' : 'Start AI Analysis'}
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-600">
          <p>
            Eligible uploaded documents in batch <strong>{batchId}</strong>:{' '}
            <strong className="text-slate-900">{aiSummary?.eligibleCount ?? stats.uploaded}</strong>
          </p>
          <p>
            AI processing will analyze each uploaded document in this batch for category, financial/assessment year, and firm client matching suggestions.
          </p>
          {aiSummary && !aiSummary.geminiConfigured && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 font-medium text-rose-700">
              AI document processing is not currently configured on the server.
            </p>
          )}
          <p className="text-[11px] text-slate-500">
            AI suggestions require your explicit review and approval before any document metadata is updated. Documents are never auto-published.
          </p>
        </div>
      </Modal>
    </div>
  );
}
