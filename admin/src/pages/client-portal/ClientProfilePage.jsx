import { useEffect, useState } from 'react';
import {
  User,
  Mail,
  Phone,
  Building2,
  MapPin,
  CreditCard,
  ShieldCheck,
  Globe,
} from 'lucide-react';
import { clientPortalService } from '../../services/clientPortalService';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Badge } from '../../components/ui/Badge';
import { formatDateTime, getInitials } from '../../utils/formatters';
import { ChangePasswordCard } from '../../components/auth/ChangePasswordCard';

export function ClientProfilePage() {
  const [profile, setProfile] = useState(null);
  const [firmInfo, setFirmInfo] = useState(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      clientPortalService.getMyProfile(),
      clientPortalService.getFirmInfo().catch(() => null),
    ])
      .then(([profileRes, firmRes]) => {
        if (!active) return;
        setProfile(profileRes.profile);
        setFirmInfo(firmRes?.firm || null);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Unable to load your profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />;
  }

  if (error || !profile) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center text-sm text-rose-600 shadow-xs">
        {error || 'Profile unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        subtitle="Your registered client details managed by your Chartered Accountant firm."
      />

      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 to-blue-700 font-display text-lg font-bold text-white">
              {getInitials(profile.fullName)}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {profile.fullName}
                </h2>
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                  {profile.clientId}
                </span>
                <StatusBadge status={profile.accountStatus} />
                <Badge variant="blue">
                  {profile.clientType === 'BUSINESS' ? 'Business' : 'Individual'}
                </Badge>
              </div>
              {profile.companyName && (
                <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
                  <Building2 className="h-4 w-4 text-slate-400" />
                  {profile.companyName}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl bg-slate-50/80 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Mail className="h-3.5 w-3.5" /> Registered Email
            </p>
            <p className="mt-1 truncate text-sm font-medium text-slate-900">{profile.email}</p>
          </div>

          <div className="rounded-xl bg-slate-50/80 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Phone className="h-3.5 w-3.5" /> Phone
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">{profile.phone}</p>
          </div>

          <div className="rounded-xl bg-slate-50/80 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <CreditCard className="h-3.5 w-3.5" /> PAN (Masked)
            </p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
              {profile.panMasked || 'Not on file'}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50/80 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <MapPin className="h-3.5 w-3.5" /> City &amp; State
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {profile.city}, {profile.state}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50/80 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <User className="h-3.5 w-3.5" /> Entity Type
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {profile.clientType === 'BUSINESS' ? 'Business Entity' : 'Individual'}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50/80 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5" /> Last Portal Login
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900">
              {profile.lastLoginAt ? formatDateTime(profile.lastLoginAt) : 'Current session'}
            </p>
          </div>
        </div>

        <p className="mt-5 text-xs text-slate-400">
          Need to update your registered contact or tax details? Please contact your CA firm
          administrator.
        </p>
      </div>

      {firmInfo && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
            {firmInfo.logoUrl && !logoFailed ? (
              <img
                src={firmInfo.logoUrl}
                alt={`${firmInfo.firmName} logo`}
                onError={() => setLogoFailed(true)}
                className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-contain bg-white p-1"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Building2 className="h-6 w-6" />
              </div>
            )}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Your CA Firm
              </p>
              <h3 className="font-display text-lg font-bold text-slate-900">
                {firmInfo.firmName}
              </h3>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50/80 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Mail className="h-3.5 w-3.5" /> Firm Contact Email
              </p>
              <p className="mt-1 truncate text-sm font-medium text-slate-900">
                {firmInfo.email || 'Not configured'}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50/80 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <Phone className="h-3.5 w-3.5" /> Firm Phone
              </p>
              <p className="mt-1 text-sm font-medium text-slate-900">
                {firmInfo.phone || 'Not configured'}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50/80 p-4 sm:col-span-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                <MapPin className="h-3.5 w-3.5" /> Office Address
              </p>
              <p className="mt-1 text-sm font-medium text-slate-900">
                {firmInfo.address || 'Not configured'}
              </p>
            </div>

            {firmInfo.website && /^https?:\/\//i.test(firmInfo.website) && (
              <div className="rounded-xl bg-slate-50/80 p-4 sm:col-span-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Globe className="h-3.5 w-3.5" /> Website
                </p>
                <a
                  href={firmInfo.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-block text-sm font-medium text-blue-600 hover:underline"
                >
                  {firmInfo.website}
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      <ChangePasswordCard />
    </div>
  );
}
