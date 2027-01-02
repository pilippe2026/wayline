// Wayline : fonctionnement hors ligne.
// Réseau d'abord (les mises à jour arrivent tout de suite), copie locale si pas de réseau.
const CACHE = 'wayline-2.9.0-202701021430'
const PRECACHE = ["./","./index.html","./styles.css?v=2.9.0","./js/data.js?v=2.9.0","./js/airports.js?v=2.9.0","./js/world.js?v=2.9.0","./js/engine.js?v=2.9.0","./js/sources.js?v=2.9.0","./js/app.js?v=2.9.0","./js/live.js?v=2.9.0","./js/offers.js?v=2.9.0","./js/door.js?v=2.9.0","./js/aide.js?v=2.9.0","./js/prix.js?v=2.9.0","./js/combi.js?v=2.9.0","./js/cloud.js?v=2.9.0","./js/secours.js?v=2.9.0","./assets/fonts/atkinson-400-latin.woff2","./assets/fonts/atkinson-400-latin-ext.woff2","./assets/fonts/atkinson-700-latin.woff2","./assets/fonts/atkinson-700-latin-ext.woff2","./assets/fonts/bricolage-latin.woff2","./assets/fonts/bricolage-latin-ext.woff2","./manifest.webmanifest","./favicon.svg","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./apple-touch-icon.png"]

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
  // Autres sites (GitHub pour la synchronisation, recherches réelles, Open-Meteo) : jamais mis en cache.
  if (url.origin !== location.origin) return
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
