// Keeps the site itself for offline use. Models are stored separately by the engine, and other sites are never touched.
// The build fills in the version and the list of files.
const VERSION = 'dev', FILES = []
// Servers may answer with "Vary: Origin", which would hide a stored file from the page that needs it.
const SAME = { ignoreVary: true }
const NAME = 'jl-site-' + VERSION
self.addEventListener('install', e => { e.waitUntil(caches.open(NAME).then(c => c.addAll(['./', './icon-32.png', './icon-192.png', './manifest.webmanifest', ...FILES])).then(() => self.skipWaiting())) })
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('jl-site-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())) })
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return
  const keep = r => { if (r.ok) { const c = r.clone(); caches.open(NAME).then(x => x.put(e.request, c)) } return r }
  // The page: newest first, stored copy when offline. Files with a hash in their name never change.
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(e.request, SAME).then(r => r || caches.match('./'))))
  else if (u.pathname.includes('/assets/')) e.respondWith(caches.match(e.request, SAME).then(r => r || fetch(e.request).then(keep)))
  else e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(e.request, SAME)))
})
