const CACHE_NAME = 'tasweya-pwa-v3';
const APP_SHELL = ['./', './index.html', './manifest.json'];
const OPTIONAL_ASSETS = ['./icon-192.png', './icon-512.png', './Icon.png'];
const FIREBASE_ASSETS = [
  'https://www.gstatic.com/firebasejs/10.7.0/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.7.0/firebase-database-compat.js'
];
const toAbsolute = path => new URL(path, self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // الملفات الأساسية فقط هي التي تتحكم في نجاح تثبيت التطبيق.
    await cache.addAll(APP_SHELL.map(toAbsolute));
    // الأيقونات وملفات Firebase اختيارية حتى لا يفشل التثبيت بسبب ملف ناقص أو اتصال متقطع.
    await Promise.allSettled([
      ...OPTIONAL_ASSETS.map(path => cache.add(toAbsolute(path))),
      ...FIREBASE_ASSETS.map(url => cache.add(url))
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith('tasweya-pwa-') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const scopeUrl = new URL(self.registration.scope);
  const isFirebaseAsset = FIREBASE_ASSETS.includes(request.url);

  // احتفظ بنسخة من ملفات Firebase حتى تفتح واجهة التطبيق بعد زيارة ناجحة بالإنترنت.
  if (isFirebaseAsset) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && (response.ok || response.type === 'opaque')) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        return cached || Response.error();
      }
    })());
    return;
  }

  if (url.origin !== scopeUrl.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(toAbsolute('./index.html'), response.clone());
        }
        return response;
      } catch (error) {
        return (await caches.match(toAbsolute('./index.html'))) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      return Response.error();
    }
  })());
});
