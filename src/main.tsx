import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { SettingsProvider } from './hooks/useSettings';
import './index.css';

if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {
    // Storage persistence is optional and browser-dependent
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      <App />
    </SettingsProvider>
  </StrictMode>,
);
