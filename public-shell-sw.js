// 캐시에는 공개 화면을 구성하는 정적 파일만 넣습니다.
const cacheName = 'elysium-public-shell-v3';
const root = new URL('./', self.location.href);
const home = new URL('index.html', root).href;
const assets = [
  'index.html', 'design-core.css', 'archive.css?v=category-select',
  'archive-media.js?v=portrait-preview-1', 'character-profile.js?v=portrait-preview-1', 'archive-order.js'
].map(path => new URL(path, root).href);
const allowed = new Set(assets);

self.addEventListener('install', event => {
  // 첫 접속에서 이미 받아 둔 파일을 브라우저의 HTTP 캐시에서 재사용합니다.
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(assets.map(url => new Request(url, {cache:'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('elysium-public-shell-') && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const navigation = req.mode === 'navigate' && url.origin === root.origin &&
    (url.pathname === root.pathname || url.pathname === new URL(home).pathname) && !url.search;
  if (!navigation && !allowed.has(req.url)) return;
  const key = navigation ? home : req.url;
  // 화면을 즉시 열고 다음 방문에 사용할 최신 파일을 같은 요청에서 받아 둡니다.
  const cacheReady = caches.open(cacheName);
  const stored = cacheReady.then(cache => cache.match(key));
  const update = fetch(req).then(async response => {
    if (response.ok && response.type === 'basic' && !response.redirected) {
      const copy = response.clone();
      await (await cacheReady).put(key, copy);
    }
    return response;
  });
  event.waitUntil(update.catch(() => {}));
  event.respondWith(stored.then(hit => hit || update, () => update));
});
