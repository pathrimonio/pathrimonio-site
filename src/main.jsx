import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { normalizePathname } from './config/siteConfig';
import { OAUTH_CONSENT_PATH } from './lib/oauth/consentRequest';
import './index.css';

const OAuthConsentPage = lazy(() => import('./components/oauth/OAuthConsentPage'));

const PRERENDERED_PATHS = new Set([
  '/',
  '/pathcom',
  '/legal/aviso-legal',
  '/legal/privacidad',
  '/legal/cookies',
  '/legal/libro-reclamaciones'
]);

const rootEl = document.getElementById('root');
const initialPath = typeof window !== 'undefined' ? window.location.pathname : '/';
const normalizedInitialPath = normalizePathname(initialPath);

const hasPrerenderedChildren = Array.from(rootEl.childNodes).some(
  (node) => node.nodeType === 1
);

// Solo hidratar cuando el HTML estático corresponde exactamente a la ruta prerenderizada
if (normalizedInitialPath === OAUTH_CONSENT_PATH) {
  rootEl.innerHTML = '';
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <Suspense fallback={null}>
        <OAuthConsentPage />
      </Suspense>
    </React.StrictMode>
  );
} else if (hasPrerenderedChildren && PRERENDERED_PATHS.has(normalizedInitialPath)) {
  ReactDOM.hydrateRoot(
    rootEl,
    <React.StrictMode>
      <App initialPath={initialPath} />
    </React.StrictMode>
  );
} else {
  if (hasPrerenderedChildren) {
    rootEl.innerHTML = '';
  }
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <App initialPath={initialPath} />
    </React.StrictMode>
  );
}
