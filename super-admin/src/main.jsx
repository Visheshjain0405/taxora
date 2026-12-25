import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { SuperAdminAuthProvider } from './contexts/SuperAdminAuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { App } from './App';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <SuperAdminAuthProvider>
          <App />
        </SuperAdminAuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>
);
