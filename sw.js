// Gyoshido sur iPhone : reçoit les notifications (envoyées par Gyoshido sur le PC, ou par la tâche GitHub quand le
// PC est éteint), garde le dernier résumé et l'historique pour le tableau de bord, et l'app hors ligne.
const V = "gy-50";
const SHELL = ["./", "index.html", "app.js", "write.js", "draw.js", "moves.js", "share.js", "fonts/outfit.woff2", "manifest.webmanifest", "vapid.txt", "icons/icon-180.png", "icons/icon-192.png"];

self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: "reload"})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== "gy-state").map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // réseau d'abord (nouvelle version), cache si hors ligne
  // « no-cache » : GitHub laisse sinon l'iPhone garder l'ancienne version 10 min
  e.respondWith(fetch(e.request.url, {cache: "no-cache"}).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true})));
});

async function getState() {
  const r = await (await caches.open("gy-state")).match("state");
  return r ? r.json() : {log: []};
}
async function setState(s) {
  await (await caches.open("gy-state")).put("state", new Response(JSON.stringify(s), {headers: {"Content-Type": "application/json"}}));
}

self.addEventListener("push", e => {
  let d = {};
  try { d = e.data.json(); } catch (_) { d = {t: "Gyoshido", b: e.data ? e.data.text() : ""}; }
  e.waitUntil((async () => {
    const s = await getState();
    if (d.snap && !d.snap.sh && s.snap && s.snap.sh && s.snap.day === d.snap.day) d.snap.sh = s.snap.sh;   // notification trop pleine : on garde de quoi partager
    if (d.snap && (!s.snap || (d.snap.ts || 0) >= (s.snap.ts || 0))) s.snap = d.snap;
    if (d.snap && d.snap.gh) s.gh = d.snap.gh;   // clé d'envoi des scènes (seulement dans les notifications venues du PC)
    s.log = [{t: d.t, b: d.b, ts: d.ts || Math.floor(Date.now() / 1000), u: d.u}, ...(s.log || [])].slice(0, 40);
    s.got = Date.now();
    await setState(s);
    // pastille sur l'icône : pages qui restent aujourd'hui (arrondi au-dessus) ; l'app la tient à jour ensuite
    try {
      const sn = d.snap || {}, per = sn.ol && sn.base > 0 ? sn.ol.mg / sn.base : 1;   // phase Outline : minutes qui restent
      const left = sn.target ? Math.ceil(Math.max(0, sn.target - sn.done) * per - 0.005) : 0;
      if (d.snap && self.navigator.setAppBadge) left ? self.navigator.setAppBadge(left) : self.navigator.clearAppBadge();
    } catch (_) {}
    await self.registration.showNotification(d.t || "Gyoshido", {body: d.b || "", tag: d.tag || undefined, data: {u: d.u || ""},
      icon: "icons/icon-192.png"});
    for (const c of await self.clients.matchAll({type: "window"})) c.postMessage({gy: "update"});
  })());
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({type: "window", includeUncontrolled: true});
    if (cs.length) return cs[0].focus();
    return self.clients.openWindow("./");
  })());
});
