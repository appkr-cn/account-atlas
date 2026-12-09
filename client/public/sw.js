// 账号星图 Vue3 版 · 网络优先的离线壳
// 构建产物带内容 hash，绝不缓存 JS/CSS/HTML，避免发版后加载到旧代码；仅缓存图标。
const CACHE = 'atlas-vue-v1';
const ICONS = ['./icon.png', './icon-512.png', './logo.svg', './manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ICONS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  // 图标走缓存优先；其余（含 index.html 与带 hash 的构建产物）一律网络优先
  const icon = /\.(png|svg|ico|webmanifest)(\?|$)/.test(u.pathname);
  if (!icon) { e.respondWith(fetch(r)); return; }
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => hit || fetch(r).then(n => {
    if (n && n.ok) { const c = n.clone(); caches.open(CACHE).then(x => x.put(r, c)); }
    return n;
  })));
});
