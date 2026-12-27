// Service-worker registration + online/offline status pill for the hub page.
// In the Capacitor APK there is no service worker (assets ship inside the APK);
// registration is simply skipped for non-http(s) origins.
import { t } from './js/i18n.js';

const pill = document.getElementById('netStatus');

function setStatus() {
  if (!pill) return;
  const on = navigator.onLine;
  pill.classList.toggle('offline', !on);
  pill.querySelector('b').textContent = t(on ? 'online' : 'offline');
  pill.title = t(on
    ? 'Connected — everything is saved for offline play.'
    : 'No network — the games still work.');
}

addEventListener('online', setStatus);
addEventListener('offline', setStatus);
setStatus();

// In the Capacitor APK the bundle is served from https://localhost and the
// assets ship inside the APK — no service worker needed there (registration
// would only shadow the bundled assets). Skip it for that origin; real PWA
// deployments (https on a normal domain, or the local http dev server) register.
const isApk = location.protocol === 'https:' && location.hostname === 'localhost';

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !isApk) {
  addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(setStatus).catch(() => {
      /* offline-first still works from cache; ignore registration failures */
    });
  });
}