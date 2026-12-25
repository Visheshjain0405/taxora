import { LifeBuoy } from 'lucide-react';
import { PlaceholderPage } from '../../components/common/PlaceholderPage';

export function SupportPage() {
  return (
    <PlaceholderPage
      title="Support"
      icon={LifeBuoy}
      description="Review tenant support requests, onboarding assistance tickets, and platform incident notices for CA firms."
      plannedFeatures={[
        'View open support requests submitted by firm admins',
        'Track onboarding status for newly provisioned firms',
        'Log internal resolution notes and SLA status',
        'Publish platform maintenance announcements',
      ]}
    />
  );
}
