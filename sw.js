/* 오늘의 근력 — 오프라인용 서비스 워커
   캐시를 먼저 보여주고 뒤에서 네트워크로 새로 받아 둡니다(stale-while-revalidate).
   앱을 고쳐 배포하면 아래 버전 숫자를 올리세요. */
const C = 'oneul-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* 페이지가 처음 열릴 때 자기 주소와 필수 파일을 알려주면 미리 담아 둠 */
self.addEventListener('message', e => {
  const urls = e.data && Array.isArray(e.data.cache) ? e.data.cache : [];
  e.waitUntil(caches.open(C).then(c => Promise.all(urls.map(u => c.add(u).catch(() => {})))));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || !/^https?:/.test(r.url)) return;
  e.respondWith(caches.open(C).then(async c => {
    const hit = await c.match(r, { ignoreSearch: r.mode === 'navigate' });
    const net = fetch(r).then(res => {
      if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone());
      return res;
    }).catch(() => hit || Response.error());
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});
