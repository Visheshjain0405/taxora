export function formatCurrencyINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatStorageGB(gb) {
  if (gb === null || gb === undefined) return '0 GB';
  if (gb >= 1024) {
    return `${(gb / 1024).toFixed(2)} TB`;
  }
  return `${Number(gb).toFixed(gb % 1 === 0 ? 0 : 1)} GB`;
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatBytes(bytes) {
  if (bytes === null || bytes === undefined) return 'Unlimited';
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '0 B';
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;
  const kb = 1024;
  if (num >= gb) {
    const val = num / gb;
    return `${val % 1 === 0 ? val : val.toFixed(2)} GB`;
  }
  if (num >= mb) {
    const val = num / mb;
    return `${val % 1 === 0 ? val : val.toFixed(1)} MB`;
  }
  if (num >= kb) {
    const val = num / kb;
    return `${val % 1 === 0 ? val : val.toFixed(1)} KB`;
  }
  return `${num} B`;
}
