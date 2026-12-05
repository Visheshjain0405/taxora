import { Badge } from './Badge';

const STATUS_MAP = {
  active: { label: 'Active', variant: 'emerald', dot: true },
  inactive: { label: 'Inactive', variant: 'slate', dot: true },
  pending: { label: 'Pending', variant: 'amber', dot: true },
  verified: { label: 'Verified', variant: 'blue', dot: true },
  archived: { label: 'Archived', variant: 'slate', dot: false },
};

export function StatusBadge({ status = 'active', label }) {
  const key = status.toLowerCase();
  const cfg = STATUS_MAP[key] || { label: status, variant: 'slate', dot: false };

  return (
    <Badge variant={cfg.variant} dot={cfg.dot}>
      {label || cfg.label}
    </Badge>
  );
}
