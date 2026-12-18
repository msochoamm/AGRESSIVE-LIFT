// SW v36: la app se pide SIEMPRE a la red primero (así ves las actualizaciones al instante) y usa la caché sin conexión
// o cuando la red tarda más de 3 s (mala señal en el gimnasio): así nunca salta la pantalla de error de 7 s de index.html.
// Este archivo debe quedarse en la raíz (junto a index.html): su carpeta define el alcance del service worker.
const C = 'al-v36', ICON = 'assets/icon-192.png', NET_MS = 3000;
const SHELL = ['./', 'index.html', 'manifest.json', 'css/styles.css',
  'js/app.js', 'js/engine.js', 'js/store.js', 'js/supabase.js', 'js/nutrition.js', 'js/pdf.js', 'js/exdb.js', 'js/session.js',
  'assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/icon-maskable.png', 'assets/logo.png'];
const EXT = ['esm.sh', 'raw.githubusercontent.com']; // librería e imágenes de ejercicios: caché primero
// Instalación tolerante: si un archivo falla (404/red), los demás se guardan igual y el SW se instala (con addAll, un solo fallo cancelaba todo).
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => Promise.allSettled(SHELL.map(u => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), same = u.origin === location.origin;
  if (e.request.method !== 'GET' || (!same && !EXT.includes(u.hostname))) return;
  e.respondWith(caches.open(C).then(async c => {
    if (same) {
      // Copia de respaldo: el mismo archivo o, si es una navegación, index.html. Sin copia (primera instalación) se espera a la red sin límite.
      const backup = (await c.match(e.request)) || (e.request.mode === 'navigate' ? await c.match('index.html') : null);
      const ctl = new AbortController(), timer = backup ? setTimeout(() => ctl.abort(), NET_MS) : 0;
      try {
        const r = await fetch(e.request, { cache: 'no-cache', signal: ctl.signal });
        if (r.ok) { c.put(e.request, r.clone()); return r; }
        return ((r.status === 404 || r.status >= 500) && backup) || r;
      } catch { return backup || Response.error(); } // sin red o > 3 s: versión en caché al instante
      finally { clearTimeout(timer); }
    }
    const hit = await c.match(e.request); if (hit) return hit;
    const r = await fetch(e.request); if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r;
  }));
});

/* Aviso de fin de descanso. La página manda {type:'rest', at, body}; el SW intenta avisar si la app no está a la vista.
   Mejor esfuerzo: iOS/Android pueden suspender el SW (la página también avisa al volver a primer plano). iOS exige PWA instalada (16.4+). */
let rt, rs;
self.addEventListener('message', e => {
  const m = e.data || {}; clearTimeout(rt); rs?.(); rs = null;
  if (m.type !== 'rest') return;
  e.waitUntil(new Promise(res => { rs = res; rt = setTimeout(async () => {
    const cs = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!cs.some(c => c.visibilityState === 'visible')) await self.registration.showNotification('⏱ ¡Descanso terminado!', { body: m.body || 'Vuelve a la barra: toca la siguiente serie.', tag: 'rest', renotify: true, vibrate: [300, 100, 300, 100, 500], icon: ICON, badge: ICON }).catch(() => {});
    res(); }, Math.min(Math.max(0, m.at - Date.now()), 3e5)); }));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => (cs[0] ? cs[0].focus() : clients.openWindow('./')))); });
