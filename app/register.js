// Service-worker registration + online/offline status pill for the hub page.
// In the Capacitor APK there is no service worker (assets ship inside the APK);
// registration is simply skipped for non-http(s) origins.
const pill = document.getElementById('netStatus');

function setStatus() {
  if (!pill) return;
  const on = navigator.onLine;
  pill.classList.toggle('offline', !on);
  pill.querySelector('b').textContent = on ? 'online' : 'offline';
  pill.title = on
    ? 'Connected — everything is saved for offline play.'
    : 'No network — the games still work.';
}

addEventListener('online', setStatus);
addEventListener('offline', setStatus);
setStatus();

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(setStatus).catch(() => {
      /* offline-first still works from cache; ignore registration failures */
    });
  });
}