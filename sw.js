// Wayline : fonctionnement hors ligne.
// Réseau d'abord (les mises à jour arrivent tout de suite), copie locale si pas de réseau.
const CACHE = 'wayline-1.2.0-202611291620'
const PRECACHE = ["./","./index.html","./styles.css?v=1.2.0","./js/data.js?v=1.2.0","./js/world.js?v=1.2.0","./js/engine.js?v=1.2.0","./js/app.js?v=1.2.0","./manifest.webmanifest","./favicon.svg","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./apple-touch-icon.png"]

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))))
  self.clients.claim()
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET') return
  // Polices Google : copie locale si déjà vues.
  if (url.origin !== location.origin) {
    if (!/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res })))
    return
  }
  // La page elle-même est toujours redemandée au serveur (jamais une copie ancienne du navigateur).
  const fresh = e.request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html') || url.pathname.endsWith('.webmanifest')
  e.respondWith(
    fetch(e.request, fresh ? { cache: 'no-store' } : undefined)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(e.request, copy))
        }
        return res
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))),
  )
})
