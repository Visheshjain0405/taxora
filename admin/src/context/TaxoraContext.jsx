import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { taxoraService } from '../services/taxoraService';

const TaxoraContext = createContext(null);

export function TaxoraProvider({ children }) {
  const [clients, setClients] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [settings, setSettings] = useState(null);
  const [monthlyAnalytics, setMonthlyAnalytics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let active = true;
    taxoraService.getInitialBundle().then((bundle) => {
      if (!active) return;
      setClients(bundle.clients);
      setDocuments(bundle.documents);
      setCategories(bundle.categories);
      setActivityLogs(bundle.activityLogs);
      setSettings(bundle.settings);
      setMonthlyAnalytics(bundle.monthlyAnalytics);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const appendLog = useCallback(
    ({ action, actionType, clientName = '—', documentName = '—' }) => {
      const currentAdmin = settings?.adminProfile?.fullName || 'CA Vishesh Jain';
      const currentRole = settings?.adminProfile?.designation || 'Managing Partner';
      const newLog = {
        id: `log-${Date.now().toString().slice(-6)}`,
        user: currentAdmin,
        userRole: currentRole,
        action,
        actionType,
        clientName,
        documentName,
        timestamp: new Date().toISOString(),
      };
      setActivityLogs((prev) => [newLog, ...prev]);
    },
    [settings]
  );

  const addClient = useCallback(
    async (clientData) => {
      const created = await taxoraService.createClient(clientData);
      setClients((prev) => [created, ...prev]);
      appendLog({
        action: 'Added new client',
        actionType: 'create',
        clientName: created.fullName,
      });
      showToast(`Client "${created.fullName}" added to session.`);
      return created;
    },
    [appendLog, showToast]
  );

  const updateClient = useCallback(
    async (id, updates) => {
      await taxoraService.updateClient(id, updates);
      setClients((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
      // Keep clientName synced on documents if fullName changed
      if (updates.fullName) {
        setDocuments((prev) =>
          prev.map((d) => (d.clientId === id ? { ...d, clientName: updates.fullName } : d))
        );
      }
      appendLog({
        action: 'Updated client profile',
        actionType: 'update',
        clientName: updates.fullName || 'Client',
      });
      showToast('Client details updated.');
    },
    [appendLog, showToast]
  );

  const toggleClientStatus = useCallback(
    async (id) => {
      const target = clients.find((c) => c.id === id);
      if (!target) return;
      const nextStatus = target.status === 'active' ? 'inactive' : 'active';
      await taxoraService.updateClient(id, { status: nextStatus });
      setClients((prev) => prev.map((c) => (c.id === id ? { ...c, status: nextStatus } : c)));
      appendLog({
        action: nextStatus === 'active' ? 'Activated client' : 'Deactivated client',
        actionType: 'status',
        clientName: target.fullName,
      });
      showToast(
        `${target.fullName} marked as ${nextStatus === 'active' ? 'Active' : 'Inactive'}.`,
        'info'
      );
    },
    [clients, appendLog, showToast]
  );

  const uploadDocument = useCallback(
    async (docPayload, onProgress) => {
      const uploadedBy = settings?.adminProfile?.fullName || 'CA Vishesh Jain';
      const created = await taxoraService.uploadDocument(
        { ...docPayload, uploadedBy },
        onProgress
      );
      setDocuments((prev) => [created, ...prev]);
      setMonthlyAnalytics((prev) => {
        if (!prev.length) return prev;
        const copy = [...prev];
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = { ...last, uploads: last.uploads + 1 };
        return copy;
      });
      appendLog({
        action: 'Uploaded document',
        actionType: 'upload',
        clientName: created.clientName,
        documentName: created.name,
      });
      showToast(`"${created.name}" uploaded successfully.`);
      return created;
    },
    [settings, appendLog, showToast]
  );

  const deleteDocument = useCallback(
    async (id) => {
      const target = documents.find((d) => d.id === id);
      if (!target) return;
      await taxoraService.deleteDocument(id);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
      appendLog({
        action: 'Deleted document',
        actionType: 'delete',
        clientName: target.clientName,
        documentName: target.name,
      });
      showToast(`"${target.name}" removed from session.`, 'info');
    },
    [documents, appendLog, showToast]
  );

  const recordDocumentDownload = useCallback(
    (doc) => {
      appendLog({
        action: 'Downloaded document',
        actionType: 'download',
        clientName: doc.clientName,
        documentName: doc.name,
      });
      showToast(`Prepared "${doc.name}" preview/download.`, 'info');
    },
    [appendLog, showToast]
  );

  const updateSettingsSection = useCallback(
    async (section, data) => {
      await taxoraService.updateSettings(section, data);
      setSettings((prev) => ({ ...prev, [section]: data }));
      const labelMap = {
        firmInfo: 'Updated firm information',
        adminProfile: 'Updated admin profile',
        security: 'Updated security settings',
      };
      appendLog({
        action: labelMap[section] || 'Updated settings',
        actionType: 'settings',
      });
      showToast('Settings saved for current session.');
    },
    [appendLog, showToast]
  );

  const addCategory = useCallback(
    (cat) => {
      const newCat = {
        id: `cat-${Date.now().toString().slice(-5)}`,
        ...cat,
      };
      setCategories((prev) => [...prev, newCat]);
      appendLog({
        action: `Added category "${newCat.name}"`,
        actionType: 'settings',
      });
      showToast(`Category "${newCat.name}" added.`);
    },
    [appendLog, showToast]
  );

  const removeCategory = useCallback(
    (id) => {
      const target = categories.find((c) => c.id === id);
      if (!target) return;
      setCategories((prev) => prev.filter((c) => c.id !== id));
      appendLog({
        action: `Removed category "${target.name}"`,
        actionType: 'settings',
      });
      showToast(`Category "${target.name}" removed.`, 'info');
    },
    [categories, appendLog, showToast]
  );

  const value = useMemo(
    () => ({
      clients,
      documents,
      categories,
      activityLogs,
      settings,
      monthlyAnalytics,
      loading,
      toasts,
      showToast,
      dismissToast,
      addClient,
      updateClient,
      toggleClientStatus,
      uploadDocument,
      deleteDocument,
      recordDocumentDownload,
      updateSettingsSection,
      addCategory,
      removeCategory,
    }),
    [
      clients,
      documents,
      categories,
      activityLogs,
      settings,
      monthlyAnalytics,
      loading,
      toasts,
      showToast,
      dismissToast,
      addClient,
      updateClient,
      toggleClientStatus,
      uploadDocument,
      deleteDocument,
      recordDocumentDownload,
      updateSettingsSection,
      addCategory,
      removeCategory,
    ]
  );

  return <TaxoraContext.Provider value={value}>{children}</TaxoraContext.Provider>;
}

export function useTaxora() {
  const ctx = useContext(TaxoraContext);
  if (!ctx) throw new Error('useTaxora must be used inside TaxoraProvider');
  return ctx;
}
