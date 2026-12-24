import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { hydrateFromEmbeddedState } from './lib/localDemoStore';

try {
  hydrateFromEmbeddedState();
  const rootEl = document.getElementById('root');
  if (!rootEl) {
    throw new Error('Root mount element #root not found.');
  }
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
} catch (err) {
  console.error('BioPulse startup error:', err);
  throw err;
}
