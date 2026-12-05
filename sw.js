/* 오늘의 근력 — 오프라인용 서비스 워커
   - 앱 파일(같은 주소): 네트워크 먼저(HTTP 캐시도 건너뜀), 안 되면 저장본 → 배포하면 바로 새 버전
   - 글꼴 등 외부 파일: 저장본 먼저, 뒤에서 새로 받기
   앱을 고쳐 배포하면 아래 버전과 index.html의 APP_VER를 함께 올리세요. */
const C = 'oneul-v11';
const NET_TIMEOUT = 4000; /* 네트워크가 이보다 늦으면 저장본으로 */

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* 페이지가 자기 주소와 필수 파일을 알려주면 미리 담아 둠 */
self.addEventListener('message', e => {
  const urls = e.data && Array.isArray(e.data.cache) ? e.data.cache : [];
  e.waitUntil(caches.open(C).then(c => Promise.all(urls.map(u =>
    fetch(u, { cache: 'no-cache' }).then(res => res.ok && c.put(u, res)).catch(() => {})))));
});

function networkFirst(e, c) {
  const r = e.request;
  const fromCache = () => c.match(r, { ignoreSearch: true })
    .then(hit => hit || c.match(new URL('./', self.registration.scope).href));
  const net = fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
    if (res && res.ok) e.waitUntil(c.put(r, res.clone()));
    return res;
  });
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (!done && v) { done = true; resolve(v); } };
    /* 네트워크가 되면 그것, 실패하면 저장본 */
    net.then(finish, () => fromCache().then(hit => finish(hit || Response.error())));
    /* 네트워크가 너무 느리면 저장본 먼저(받은 새 버전은 다음에 열 때 반영) */
    setTimeout(() => fromCache().then(hit => finish(hit)), NET_TIMEOUT);
  });
}

function staleWhileRevalidate(e, c) {
  const r = e.request;
  return c.match(r).then(hit => {
    const net = fetch(r).then(res => {
      if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone());
      return res;
    }).catch(() => hit || Response.error());
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  });
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || !/^https?:/.test(r.url)) return;
  const same = new URL(r.url).origin === self.location.origin;
  e.respondWith(caches.open(C).then(c => same ? networkFirst(e, c) : staleWhileRevalidate(e, c)));
});
