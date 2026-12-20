/*
 * 진안 버스 노선도 — 최소 서비스 워커 (PWA 설치 요건용)
 * 캐시하지 않고 네트워크 요청을 그대로 통과시켜 항상 최신 데이터를 보여줍니다.
 */
self.addEventListener('install', function () {
  self.skipWaiting();
});
self.addEventListener('activate', function (event) {
  if (self.clients && self.clients.claim) event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', function () {
  // respondWith 없이 브라우저 기본 네트워크 요청을 그대로 사용합니다.
});
