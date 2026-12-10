/**
 * sw.js — ホーム画面に追加（インストール）できるようにするための仕組み
 *
 * 方針：画面のファイルは「毎回ネットから最新を取りに行く」。電波が無いときだけ、前回の控えを使う。
 * （控えを優先すると、アプリを更新しても古い画面が出続けるため）
 * 注文などの通信（GAS）には一切関わらない。
 */
const CACHE = 'bento-shell-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // 同じサイトの GET（画面のファイル）だけを扱う。GAS など他のサイトへの通信は素通し
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-cache' }); // 毎回、更新があるか確認する
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
      if (hit) return hit;
      throw err;
    }
  })());
});
