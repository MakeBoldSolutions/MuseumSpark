// Replaces the saved copy of the site when VITE_OFFLINE is "off". A browser that kept one gets this at its next visit and deletes it.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  await caches.delete('museumspark-site')
  await self.registration.unregister()
})()))
