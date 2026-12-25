import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ChatbotWidget } from './components/chatbot/ChatbotWidget';
import { HomePage } from './pages/HomePage';
import { LegalPlaceholderPage } from './pages/LegalPlaceholderPage';

function CanonicalSync() {
  useEffect(() => {
    const siteUrl = (import.meta.env.VITE_SITE_URL || '').trim().replace(/\/+$/, '');
    if (!siteUrl) return;
    let link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }
    link.setAttribute('href', `${siteUrl}${window.location.pathname}`);
  }, []);

  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <CanonicalSync />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route
          path="/privacy-policy"
          element={
            <LegalPlaceholderPage
              title="Privacy Policy"
              summary="Taxora's full Privacy Policy is currently being finalized for public release."
            />
          }
        />
        <Route
          path="/terms-of-service"
          element={
            <LegalPlaceholderPage
              title="Terms of Service"
              summary="Taxora's full Terms of Service for early-access CA firms are currently being finalized."
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ChatbotWidget />
    </BrowserRouter>
  );
}
