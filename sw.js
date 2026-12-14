// 電波のない現場でも開けるように、画面のファイルを端末にしまっておく
const CACHE = "kfj-tenken-v3";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./kfj-logo.png",
  "./sample/s0-zenkei.jpg", "./sample/s1-panel.jpg", "./sample/s2-yane.jpg", "./sample/s3-yane2.jpg", "./sample/s4-koya.jpg", "./sample/s5-noki.jpg"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // 地図（国土地理院）は、いつも新しいものを使うので端末にしまわない
  if (url.hostname.endsWith("gsi.go.jp")) return;
  // 画面そのもの（index.html）は、まず新しい版を取りに行く。電波が無い・遅い（3.5秒）ときだけ、端末にしまった版を出す
  const isPage = req.mode === "navigate" || (url.origin === self.location.origin && /\/(index\.html)?$/.test(url.pathname));
  if (isPage) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([
          fetch(url.origin + url.pathname, { cache: "no-store", credentials: "same-origin" }),
          new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 3500))
        ]);
        if (res && res.ok) { cache.put(req, res.clone()); cache.put("./index.html", res.clone()); }
        return res;
      } catch (err) {
        return (await caches.match(req, { ignoreSearch: true })) || (await caches.match("./index.html")) || Response.error();
      }
    })());
    return;
  }
  // 自分のファイルと文字（フォント）は、まず端末から出し、裏で新しくする
  e.respondWith(
    caches.match(req, { ignoreSearch: url.origin === self.location.origin }).then(hit => {
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === "opaque")) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
