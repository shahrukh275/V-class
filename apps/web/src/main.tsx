import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './styles.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const hadWorker = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // a new build replaced the offline copy: load it once so nobody keeps a stale shell
    if (hadWorker) window.location.reload();
  });
  window.addEventListener('load', () => {
    // updateViaCache none: never let an HTTP-cached worker keep serving an old build
    void navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((registration) => registration.update())
      .catch((e) => console.warn('[vclass] offline shell unavailable', e));
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
