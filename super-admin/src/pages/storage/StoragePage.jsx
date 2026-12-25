import { HardDrive } from 'lucide-react';
import { PlaceholderPage } from '../../components/common/PlaceholderPage';

export function StoragePage() {
  return (
    <PlaceholderPage
      title="Storage"
      icon={HardDrive}
      description="Monitor Backblaze B2 object storage consumption across CA firms, manage storage quotas, and review threshold alerts."
      plannedFeatures={[
        'Per-firm storage utilization and quota tracking',
        'Automated 80% and 95% storage threshold alerts',
        'Adjust custom storage add-ons per tenant',
        'Bucket health and prefix-level usage breakdown',
      ]}
    />
  );
}
