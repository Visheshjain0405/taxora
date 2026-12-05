import { useEffect, useState } from 'react';
import {
  Building2,
  UserCog,
  Tags,
  Shield,
  Plus,
  Trash2,
  Save,
} from 'lucide-react';
import { useTaxora } from '../context/TaxoraContext';
import { Badge } from '../components/ui/Badge';

const TABS = [
  { id: 'firm', label: 'Firm Information', icon: Building2 },
  { id: 'profile', label: 'Admin Profile', icon: UserCog },
  { id: 'categories', label: 'Document Categories', icon: Tags },
  { id: 'security', label: 'Security Settings', icon: Shield },
];

const COLOR_OPTIONS = ['blue', 'indigo', 'emerald', 'amber', 'purple', 'cyan', 'rose', 'slate'];

export function SettingsPage() {
  const { settings, categories, updateSettingsSection, addCategory, removeCategory } = useTaxora();
  const [activeTab, setActiveTab] = useState('firm');

  const [firmForm, setFirmForm] = useState(null);
  const [profileForm, setProfileForm] = useState(null);
  const [securityForm, setSecurityForm] = useState(null);

  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatColor, setNewCatColor] = useState('blue');

  useEffect(() => {
    if (settings) {
      setFirmForm(settings.firmInfo);
      setProfileForm(settings.adminProfile);
      setSecurityForm(settings.security);
    }
  }, [settings]);

  if (!settings || !firmForm || !profileForm || !securityForm) {
    return <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />;
  }

  const handleSaveFirm = (e) => {
    e.preventDefault();
    updateSettingsSection('firmInfo', firmForm);
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    updateSettingsSection('adminProfile', profileForm);
  };

  const handleSaveSecurity = (e) => {
    e.preventDefault();
    updateSettingsSection('security', securityForm);
  };

  const handleAddCategory = (e) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    addCategory({
      name: newCatName.trim(),
      description: newCatDesc.trim() || 'Custom document category',
      color: newCatColor,
    });
    setNewCatName('');
    setNewCatDesc('');
    setNewCatColor('blue');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">Practice Settings</h2>
        <p className="text-sm text-slate-500">
          Configure firm details, partner profile, document taxonomy, and vault security policies.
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

      {/* Firm Information */}
      {activeTab === 'firm' && (
        <form
          onSubmit={handleSaveFirm}
          className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs space-y-5"
        >
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">Firm Information</h3>
            <p className="text-xs text-slate-500">
              Official Chartered Accountancy firm details displayed on internal reports.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Firm Name</label>
              <input
                type="text"
                value={firmForm.firmName}
                onChange={(e) => setFirmForm({ ...firmForm, firmName: e.target.value })}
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
            <div>
              <label className="block text-xs font-semibold text-slate-700">Official Email</label>
              <input
                type="email"
                value={firmForm.email}
                onChange={(e) => setFirmForm({ ...firmForm, email: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone</label>
              <input
                type="tel"
                value={firmForm.phone}
                onChange={(e) => setFirmForm({ ...firmForm, phone: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Website</label>
              <input
                type="url"
                value={firmForm.website}
                onChange={(e) => setFirmForm({ ...firmForm, website: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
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
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Save className="h-4 w-4" />
              Save Firm Info
            </button>
          </div>
        </form>
      )}

      {/* Admin Profile */}
      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs space-y-5"
        >
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">Admin Profile</h3>
            <p className="text-xs text-slate-500">
              Primary administrator identity recorded in activity logs and uploads.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Full Name</label>
              <input
                type="text"
                value={profileForm.fullName}
                onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Designation</label>
              <input
                type="text"
                value={profileForm.designation}
                onChange={(e) => setProfileForm({ ...profileForm, designation: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Email</label>
              <input
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Phone</label>
              <input
                type="tel"
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                ICAI Membership Number
              </label>
              <input
                type="text"
                value={profileForm.membershipNumber}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, membershipNumber: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Save className="h-4 w-4" />
              Save Profile
            </button>
          </div>
        </form>
      )}

      {/* Document Categories */}
      {activeTab === 'categories' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs lg:col-span-2">
            <h3 className="font-display text-base font-bold text-slate-900">
              Configured Categories ({categories.length})
            </h3>
            <p className="text-xs text-slate-500">
              Used to classify client filings across upload and vault filters.
            </p>

            <div className="mt-4 divide-y divide-slate-100">
              {categories.map((cat) => (
                <div key={cat.id} className="flex items-start justify-between gap-4 py-3.5">
                  <div>
                    <Badge variant={cat.color}>{cat.name}</Badge>
                    <p className="mt-1 text-xs text-slate-500">{cat.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCategory(cat.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Remove category"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleAddCategory}
            className="h-fit rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs space-y-4"
          >
            <h3 className="font-display text-base font-bold text-slate-900">Add Category</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Category Name</label>
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="e.g. FEMA & RBI Filings"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Description</label>
              <textarea
                rows={2}
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="Brief scope of documents..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Badge Color</label>
              <select
                value={newCatColor}
                onChange={(e) => setNewCatColor(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm capitalize focus:border-blue-500 focus:outline-none"
              >
                {COLOR_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add Category
            </button>
          </form>
        </div>
      )}

      {/* Security Settings */}
      {activeTab === 'security' && (
        <form
          onSubmit={handleSaveSecurity}
          className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs space-y-5"
        >
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">Security & Vault Policies</h3>
            <p className="text-xs text-slate-500">
              Policy controls prepared for Phase 2 backend enforcement.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            <label className="flex items-center justify-between gap-4 py-3.5 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Two-Factor Authentication (2FA)
                </p>
                <p className="text-xs text-slate-500">
                  Require TOTP verification for partner and article logins
                </p>
              </div>
              <input
                type="checkbox"
                checked={securityForm.twoFactorEnabled}
                onChange={(e) =>
                  setSecurityForm({ ...securityForm, twoFactorEnabled: e.target.checked })
                }
                className="h-4.5 w-4.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-3.5 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-slate-900">Strict File Type Validation</p>
                <p className="text-xs text-slate-500">
                  Restrict uploads to approved PDF, Office, and image formats
                </p>
              </div>
              <input
                type="checkbox"
                checked={securityForm.strictFileTypeCheck}
                onChange={(e) =>
                  setSecurityForm({ ...securityForm, strictFileTypeCheck: e.target.checked })
                }
                className="h-4.5 w-4.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-3.5 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-slate-900">Watermark Downloaded PDFs</p>
                <p className="text-xs text-slate-500">
                  Stamp firm name and download timestamp on exported copies
                </p>
              </div>
              <input
                type="checkbox"
                checked={securityForm.watermarkDownloads}
                onChange={(e) =>
                  setSecurityForm({ ...securityForm, watermarkDownloads: e.target.checked })
                }
                className="h-4.5 w-4.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
            </label>
          </div>

          <div className="grid gap-4 pt-2 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Session Timeout (minutes)
              </label>
              <input
                type="number"
                min={5}
                max={240}
                value={securityForm.sessionTimeoutMinutes}
                onChange={(e) =>
                  setSecurityForm({
                    ...securityForm,
                    sessionTimeoutMinutes: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Audit Log Retention (days)
              </label>
              <input
                type="number"
                min={30}
                max={3650}
                value={securityForm.auditLogRetentionDays}
                onChange={(e) =>
                  setSecurityForm({
                    ...securityForm,
                    auditLogRetentionDays: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Max Upload Size (MB)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={securityForm.maxUploadSizeMb}
                onChange={(e) =>
                  setSecurityForm({
                    ...securityForm,
                    maxUploadSizeMb: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Save className="h-4 w-4" />
              Save Security Settings
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
