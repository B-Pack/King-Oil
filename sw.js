const BUILD_ID = '14c1550a35f9300da9af', SHELL_FILES = ["assets/Board-CJO59G4f.js","assets/Phone-BLx1Cnw5.js","assets/Phone-Q7mqeNDI.css","assets/alfa-slab-one-latin-400-normal-CbTZiZTW.woff2","assets/alfa-slab-one-latin-400-normal-UIGeWgec.woff","assets/barlow-condensed-latin-600-normal-BFJEwTuo.woff","assets/barlow-condensed-latin-600-normal-DepVgxBB.woff2","assets/barlow-condensed-latin-700-normal-Dmwat-ge.woff","assets/barlow-condensed-latin-700-normal-v1xN8_Wq.woff2","assets/browser-BSELKwVo.js","assets/dm-sans-latin-400-normal-BwCSEQnW.woff","assets/dm-sans-latin-400-normal-CW0RaeGs.woff2","assets/dm-sans-latin-500-normal-B9HHJjqV.woff2","assets/dm-sans-latin-500-normal-Dr3UlScf.woff","assets/dm-sans-latin-600-normal-Aqo67rzb.woff2","assets/dm-sans-latin-600-normal-BmdmIIQ2.woff","assets/dm-sans-latin-700-normal-CUSSCpQX.woff","assets/dm-sans-latin-700-normal-DvUfVpUG.woff2","assets/effects-DxcdTcV8.mp3","assets/index-2MSKNUti.js","assets/index-BWB2xBzR.css","icons/king-oil-180.png","icons/king-oil-192.png","icons/king-oil-512.png","icons/king-oil.svg","index.html","manifest.webmanifest"]
/* global self, caches, Request, Response, Headers, URL, fetch, SHELL_FILES, BUILD_ID */
// Vite injects only the finished public files for this particular build.
const scope = self.registration.scope
const prefix = 'king-oil:' + scope + ':'
const cacheName = prefix + BUILD_ID
const url = (file) => new URL(file, scope).href
const index = url('index.html')
const files = new Set(SHELL_FILES.map(url))
const board = SHELL_FILES.filter((file) => file.startsWith('assets/Board-')).map(url)
const staticRequest = (address) =>
  new Request(address, { credentials: 'omit', cache: 'reload', redirect: 'error' })

self.addEventListener('install', (event) => {
  // Only activate a complete shell. Leave the heavy 3D board lazy on phones.
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      await cache.addAll([...files].filter((file) => !board.includes(file)).map(staticRequest))
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((name) => name.startsWith(prefix) && name !== cacheName)
      await Promise.all(old.map((name) => caches.delete(name)))
      await self.clients.claim()
    })(),
  )
})

async function asset(address) {
  const cache = await caches.open(cacheName)
  const saved = await cache.match(address)
  if (saved) return saved
  const response = await fetch(staticRequest(address))
  if (response.ok) {
    // Eviction or a full cache must not break a live table.
    await cache.put(address, response.clone()).catch(() => {})
  }
  return response
}

self.addEventListener('message', (event) => {
  // The board can render on desktop before the first worker takes control.
  if (event.data === 'cache-board') event.waitUntil(Promise.allSettled(board.map(asset)))
})

// A device on a local network can report online even without Internet.
// Mark only the fallback copy so a remote table can offer the offline rules.
async function offlinePage() {
  const saved = await asset(index)
  const headers = new Headers(saved.headers)
  headers.delete('content-encoding')
  headers.delete('content-length')
  headers.set('cache-control', 'no-store')
  const body = (await saved.text()).replace('</head>', '<meta name="king-oil-offline" content="true"></head>')
  return new Response(body, { headers })
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('authorization') || request.headers.has('range')) return
  const address = request.url
  if (address === scope || address === index) {
    // Always ask for the latest HTML. A fallback is for network failures only.
    if (request.mode === 'navigate') {
      event.respondWith(fetch(request, { cache: 'no-cache' }).catch(offlinePage))
    }
  } else if (files.has(address)) {
    // Exact URL membership keeps APIs, queries, accounts and sockets out.
    event.respondWith(asset(address))
  }
})
