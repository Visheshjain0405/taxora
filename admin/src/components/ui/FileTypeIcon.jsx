import { FileText, FileSpreadsheet, Image, File } from 'lucide-react';

const TYPE_MAP = {
  pdf: {
    icon: FileText,
    bg: 'bg-rose-50',
    text: 'text-rose-600',
    ring: 'ring-rose-500/15',
    label: 'PDF',
  },
  doc: {
    icon: FileText,
    bg: 'bg-blue-50',
    text: 'text-blue-600',
    ring: 'ring-blue-500/15',
    label: 'DOC',
  },
  docx: {
    icon: FileText,
    bg: 'bg-blue-50',
    text: 'text-blue-600',
    ring: 'ring-blue-500/15',
    label: 'DOCX',
  },
  xls: {
    icon: FileSpreadsheet,
    bg: 'bg-emerald-50',
    text: 'text-emerald-600',
    ring: 'ring-emerald-500/15',
    label: 'XLS',
  },
  xlsx: {
    icon: FileSpreadsheet,
    bg: 'bg-emerald-50',
    text: 'text-emerald-600',
    ring: 'ring-emerald-500/15',
    label: 'XLSX',
  },
  jpg: {
    icon: Image,
    bg: 'bg-amber-50',
    text: 'text-amber-600',
    ring: 'ring-amber-500/15',
    label: 'JPG',
  },
  jpeg: {
    icon: Image,
    bg: 'bg-amber-50',
    text: 'text-amber-600',
    ring: 'ring-amber-500/15',
    label: 'JPEG',
  },
  png: {
    icon: Image,
    bg: 'bg-purple-50',
    text: 'text-purple-600',
    ring: 'ring-purple-500/15',
    label: 'PNG',
  },
};

export function FileTypeIcon({ fileType = '', size = 'md' }) {
  const key = fileType.toLowerCase();
  const cfg = TYPE_MAP[key] || {
    icon: File,
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    ring: 'ring-slate-500/15',
    label: key.toUpperCase() || 'FILE',
  };
  const Icon = cfg.icon;
  const dims = size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-10 w-10 rounded-xl';
  const iconSize = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';

  return (
    <div
      className={`flex shrink-0 items-center justify-center ring-1 ring-inset ${dims} ${cfg.bg} ${cfg.text} ${cfg.ring}`}
      title={cfg.label}
    >
      <Icon className={iconSize} />
    </div>
  );
}
