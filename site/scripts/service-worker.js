// The copy of the site that a browser keeps, so that trips open without a signal. scripts/offline.mjs fills in FILES and PAGE.
//
// A page never gets files from two versions. Every address here has its content in its name ("?v=" or a name from the build), so one
// cache can hold several versions. What comes from the server is checked before it is kept or used.

/** What a trip needs: the addresses, each with the start of its SHA-256. */
const FILES = '__FILES__'
/** The page itself. It is in this file because the host changes HTML on its way. */
const PAGE = '__PAGE__'
const CACHE = 'museumspark-site'
/** How long a visitor waits for the newest page before the saved one opens, in milliseconds. */
const PATIENCE = 4000

async function load(address, expected) {
  const response = await fetch(address, { cache: 'no-cache' })
  if (!response.ok) throw new Error(`${address}: ${response.status}`)
  const bytes = await response.arrayBuffer()
  if (expected) {
    const sum = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (byte) => byte.toString(16).padStart(2, '0')).join('')
    if (!sum.startsWith(expected)) throw new Error(`${address} is from another version of the site`)
  }
  return new Response(bytes, { headers: { 'Content-Type': response.headers.get('Content-Type') ?? '' } })
}

async function file(address) {
  const cache = await caches.open(CACHE)
  const kept = await cache.match(address)
  if (kept) return kept
  const response = await load(address, new URL(address, self.location.href).searchParams.get('v'))
  if (address.startsWith('/assets/')) await cache.put(address, response.clone())
  return response
}

/** The newest page, with its script and styles already here: without them it would stay empty on a weak signal. */
async function newest() {
  const response = await fetch('/', { cache: 'no-cache' })
  if (!response.ok || response.redirected) throw new Error(`The page: ${response.status}`)
  const html = await response.text()
  await Promise.all([...new Set(html.match(/\/assets\/[\w.-]+\.(?:js|css)/g))].map(file))
  return html
}

async function page(event) {
  const fresh = newest().catch(() => null)
  event.waitUntil(fresh)
  const html = await Promise.race([fresh, new Promise((done) => setTimeout(done, PATIENCE))])
  return new Response(html || PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}

self.addEventListener('install', (event) => event.waitUntil((async () => {
  // All of them, or this version is not used and the browser tries again at the next visit
  const cache = await caches.open(CACHE)
  await Promise.all(Object.entries(FILES).map(async ([address, sum]) => {
    if (!await cache.match(address)) await cache.put(address, await load(address, sum))
  }))
  await self.skipWaiting()
})()))

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  // A newer version that is being saved right now may already have files here
  if (!self.registration.installing) {
    const cache = await caches.open(CACHE)
    const old = (await cache.keys()).filter(({ url }) => !(new URL(url).pathname + new URL(url).search in FILES))
    await Promise.all(old.map((request) => cache.delete(request)))
  }
  await self.clients.claim()
})()))

self.addEventListener('fetch', (event) => {
  const { request } = event
  const { origin, pathname, search, searchParams } = new URL(request.url)
  if (request.method !== 'GET' || origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    // Addresses of pages have no dot. The rest are files, such as /art-institute.html
    if (!/^\/(data|assets|cdn-cgi)\/|\.[^/]*$/.test(pathname)) event.respondWith(page(event))
  } else if (pathname.startsWith('/assets/') || (pathname.startsWith('/data/') && searchParams.has('v'))) {
    event.respondWith(file(pathname + search))
  }
})
