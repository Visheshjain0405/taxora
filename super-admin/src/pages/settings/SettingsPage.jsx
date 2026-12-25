import { Settings } from 'lucide-react';
import { PlaceholderPage } from '../../components/common/PlaceholderPage';

export function SettingsPage() {
  return (
    <PlaceholderPage
      title="Settings"
      icon={Settings}
      description="Configure Super Admin profile preferences, platform security policies, and global SaaS defaults."
      plannedFeatures={[
        'Super Admin account profile and password management',
        'Default trial duration and grace period rules',
        'Platform-wide security and session timeout policies',
        'Audit log retention and notification preferences',
      ]}
    />
  );
}
