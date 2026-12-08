// 체육관에서 인터넷 없이도 열리도록 앱 파일을 캐시. www 파일을 고치면 CACHE 번호를 올린다.
// github.io 주소를 다른 앱과 같이 쓰므로 'hooplog-' 로 시작하는 캐시만 지운다.
var CACHE = 'hooplog-v4';
var CORE = ['./', './index.html', './app.css', './core.js', './store.js', './views.js', './app.js', './mid.js', './midvs.js', './guide.js', './manifest.json', './fonts/num.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', function (e) {
  // cache:'reload' = 브라우저가 기억해 둔 예전 파일을 쓰지 말고 꼭 새로 받기
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(CORE.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('hooplog-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (/\/mid\.enc$/.test(req.url.split('?')[0])) return; // 중학교 기록은 앱이 직접 새로 받고 IndexedDB 에 보관
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req, { cache: 'no-cache' }).then(function (res) { if (res.ok) c.put(req, res.clone()); return res; });
      return hit ? (net.catch(function () {}), hit) : net;
    });
  }));
});
