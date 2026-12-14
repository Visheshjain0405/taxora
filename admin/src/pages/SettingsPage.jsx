import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  UserCog,
  Mail,
  HardDrive,
  Shield,
  Bell,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { settingsService } from '../services/settingsService';
import { Badge } from '../components/ui/Badge';
import { ChangePasswordCard } from '../components/auth/ChangePasswordCard';
import { NotificationPreferencesCard } from '../components/settings/NotificationPreferencesCard';
import { formatDateTime } from '../utils/formatters';

const TABS = [
  { id: 'firm', label: 'Firm Profile', icon: Building2 },
  { id: 'account', label: 'My Account', icon: UserCog },
  { id: 'email', label: 'Email Integration', icon: Mail },
  { id: 'storage', label: 'Storage', icon: HardDrive },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'notifications', label: 'Notifications', icon: Bell },
];

function formatBytes(bytes = 0) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState('firm');

  // Firm Profile state
  const [firmForm, setFirmForm] = useState(null);
  const [firmSaving, setFirmSaving] = useState(false);
  const [firmError, setFirmError] = useState('');
  const [firmSuccess, setFirmSuccess] = useState('');

  // My Account state
  const [accountForm, setAccountForm] = useState(null);
  const [accountSaving, setAccountSaving] = useState(false);
  const [accountError, setAccountError] = useState('');
  const [accountSuccess, setAccountSuccess] = useState('');

  // Email Integration state
  const [emailStatus, setEmailStatus] = useState(null);
  const [emailLoading, setEmailLoading] = useState(false);

  // Storage state
  const [storageStatus, setStorageStatus] = useState(null);
  const [storageLoading, setStorageLoading] = useState(false);

  const loadFirmProfile = useCallback(async () => {
    try {
      const res = await settingsService.getFirmProfile();
      setFirmForm(res.firmProfile);
    } catch (err) {
      setFirmError(err.message || 'Unable to load firm profile.');
    }
  }, []);

  const loadAccountProfile = useCallback(async () => {
    try {
      const res = await settingsService.getAccountProfile();
      setAccountForm(res.account);
    } catch (err) {
      setAccountError(err.message || 'Unable to load account details.');
    }
  }, []);

  const loadEmailStatus = useCallback(async () => {
    setEmailLoading(true);
    try {
      const res = await settingsService.getEmailStatus();
      setEmailStatus(res);
    } catch (err) {
      setEmailStatus({
        configured: false,
        connected: false,
        message: err.message || 'Unable to verify SMTP status.',
      });
    } finally {
      setEmailLoading(false);
    }
  }, []);

  const loadStorageStatus = useCallback(async () => {
    setStorageLoading(true);
    try {
      const res = await settingsService.getStorageStatus();
      setStorageStatus(res.storage);
    } catch {
      setStorageStatus(null);
    } finally {
      setStorageLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFirmProfile();
    loadAccountProfile();
  }, [loadFirmProfile, loadAccountProfile]);

  useEffect(() => {
    if (activeTab === 'email' && !emailStatus) {
      loadEmailStatus();
    }
    if (activeTab === 'storage' && !storageStatus) {
      loadStorageStatus();
    }
  }, [activeTab, emailStatus, storageStatus, loadEmailStatus, loadStorageStatus]);

  const handleSaveFirm = async (e) => {
    e.preventDefault();
    setFirmError('');
    setFirmSuccess('');
    setFirmSaving(true);
    try {
      const res = await settingsService.updateFirmProfile(firmForm);
      setFirmForm(res.firmProfile);
      setFirmSuccess('Firm profile updated successfully.');
    } catch (err) {
      setFirmError(err.message || 'Failed to update firm profile.');
    } finally {
      setFirmSaving(false);
    }
  };

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    setAccountError('');
    setAccountSuccess('');
    setAccountSaving(true);
    try {
      const res = await settingsService.updateAccountProfile({
        name: accountForm.name,
        designation: accountForm.designation,
        phone: accountForm.phone,
      });
      setAccountForm(res.account);
      setAccountSuccess('Account profile updated successfully.');
    } catch (err) {
      setAccountError(err.message || 'Failed to update account profile.');
    } finally {
      setAccountSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">Practice Settings</h2>
        <p className="text-sm text-slate-500">
          Manage your CA firm profile, administrator account, email &amp; storage integrations, security, and client notifications.
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* 1. Firm Profile */}
      {activeTab === 'firm' && (
        !firmForm ? (
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ) : (
          <form
            onSubmit={handleSaveFirm}
            className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs space-y-5"
          >
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">Firm Profile</h3>
              <p className="text-xs text-slate-500">
                Official Chartered Accountancy firm details. Safe contact information is also displayed in read-only mode inside the Client Portal.
              </p>
            </div>

            {firmError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {firmError}
              </div>
            )}
            {firmSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {firmSuccess}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Firm Name</label>
                <input
                  type="text"
                  required
                  value={firmForm.firmName}
                  onChange={(e) => setFirmForm({ ...firmForm, firmName: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Firm Contact Email</label>
                <input
                  type="email"
                  value={firmForm.email}
                  onChange={(e) => setFirmForm({ ...firmForm, email: e.target.value })}
                  placeholder="contact@yourfirm.in"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Phone Number</label>
                <input
                  type="tel"
                  value={firmForm.phone}
                  onChange={(e) => setFirmForm({ ...firmForm, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Website</label>
                <input
                  type="url"
                  value={firmForm.website}
                  onChange={(e) => setFirmForm({ ...firmForm, website: e.target.value })}
                  placeholder="https://yourfirm.in"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  ICAI Firm Registration No. (FRN)
                </label>
                <input
                  type="text"
                  value={firmForm.frnNumber}
                  onChange={(e) => setFirmForm({ ...firmForm, frnNumber: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">GSTIN</label>
                <input
                  type="text"
                  value={firmForm.gstin}
                  onChange={(e) => setFirmForm({ ...firmForm, gstin: e.target.value.toUpperCase() })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm uppercase focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">Firm Logo URL (optional)</label>
                <input
                  type="url"
                  value={firmForm.logoUrl}
                  onChange={(e) => setFirmForm({ ...firmForm, logoUrl: e.target.value })}
                  placeholder="https://yourfirm.in/logo.png"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Use an external https:// image URL. Direct secure logo upload is planned for a future phase.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Office Address</label>
              <textarea
                rows={2}
                value={firmForm.address}
                onChange={(e) => setFirmForm({ ...firmForm, address: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={firmSaving}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {firmSaving ? 'Saving...' : 'Save Firm Profile'}
              </button>
            </div>
          </form>
        )
      )}

      {/* 2. My Account */}
      {activeTab === 'account' && (
        !accountForm ? (
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ) : (
          <form
            onSubmit={handleSaveAccount}
            className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs space-y-5"
          >
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">My Account</h3>
              <p className="text-xs text-slate-500">
                Manage your personal administrator profile used in audit logs and document uploads.
              </p>
            </div>

            {accountError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {accountError}
              </div>
            )}
            {accountSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {accountSuccess}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={accountForm.name}
                  onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Email Address</label>
                <input
                  type="email"
                  disabled
                  value={accountForm.email}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Login email is read-only and cannot be changed without email verification.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Designation</label>
                <input
                  type="text"
                  value={accountForm.designation}
                  onChange={(e) => setAccountForm({ ...accountForm, designation: e.target.value })}
                  placeholder="e.g. Managing Partner"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Phone</label>
                <input
                  type="tel"
                  value={accountForm.phone}
                  onChange={(e) => setAccountForm({ ...accountForm, phone: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            </div>

            {accountForm.lastLoginAt && (
              <p className="text-xs text-slate-400">
                Last login: {formatDateTime(accountForm.lastLoginAt)}
              </p>
            )}

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={accountSaving}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {accountSaving ? 'Saving...' : 'Save Account'}
              </button>
            </div>
          </form>
        )
      )}

      {/* 3. Email Integration */}
      {activeTab === 'email' && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">Email Integration (SMTP)</h3>
              <p className="text-xs text-slate-500">
                Verify Gmail / SMTP connectivity used for client invitations, password resets, and document notifications.
              </p>
            </div>
            <button
              type="button"
              onClick={loadEmailStatus}
              disabled={emailLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${emailLoading ? 'animate-spin' : ''}`} />
              {emailLoading ? 'Verifying...' : 'Verify Connection'}
            </button>
          </div>

          {emailStatus ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50/80 p-4">
                <p className="text-xs font-semibold text-slate-500">Configuration Status</p>
                <div className="mt-2">
                  <Badge variant={emailStatus.configured ? 'emerald' : 'amber'}>
                    {emailStatus.configured ? 'Configured' : 'Not Configured'}
                  </Badge>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50/80 p-4">
                <p className="text-xs font-semibold text-slate-500">SMTP Connection</p>
                <div className="mt-2">
                  <Badge variant={emailStatus.connected ? 'emerald' : 'rose'}>
                    {emailStatus.connected ? 'Connected' : 'Disconnected'}
                  </Badge>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50/80 p-4 sm:col-span-2">
                <p className="text-xs font-semibold text-slate-500">Verification Message</p>
                <p className="mt-1 text-sm text-slate-800">{emailStatus.message}</p>
              </div>
            </div>
          ) : (
            <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
          )}
        </div>
      )}

      {/* 4. Storage */}
      {activeTab === 'storage' && (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">Backblaze B2 Storage</h3>
              <p className="text-xs text-slate-500">
                Private encrypted document storage usage and bucket connectivity status for your firm.
              </p>
            </div>
            <button
              type="button"
              onClick={loadStorageStatus}
              disabled={storageLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${storageLoading ? 'animate-spin' : ''}`} />
              Refresh Usage
            </button>
          </div>

          {storageStatus ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-slate-50/80 p-4">
                <p className="text-xs font-semibold text-slate-500">Bucket Status</p>
                <div className="mt-2">
                  <Badge variant={storageStatus.reachable ? 'emerald' : 'amber'}>
                    {storageStatus.reachable
                      ? 'Connected'
                      : storageStatus.configured
                        ? 'Unreachable'
                        : 'Not Configured'}
                  </Badge>
                </div>
              </div>
              <div className="rounded-xl bg-slate-50/80 p-4">
                <p className="text-xs font-semibold text-slate-500">Total Storage Used</p>
                <p className="mt-1.5 font-display text-lg font-bold text-slate-900">
                  {formatBytes(storageStatus.totalBytes)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50/80 p-4">
                <p className="text-xs font-semibold text-slate-500">Active Files</p>
                <p className="mt-1.5 font-display text-lg font-bold text-slate-900">
                  {storageStatus.activeFiles}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50/80 p-4">
                <p className="text-xs font-semibold text-slate-500">Archived Files</p>
                <p className="mt-1.5 font-display text-lg font-bold text-slate-900">
                  {storageStatus.archivedFiles}
                </p>
              </div>
            </div>
          ) : (
            <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
          )}
        </div>
      )}

      {/* 5. Security */}
      {activeTab === 'security' && <ChangePasswordCard />}

      {/* 6. Notifications */}
      {activeTab === 'notifications' && <NotificationPreferencesCard />}
    </div>
  );
}
