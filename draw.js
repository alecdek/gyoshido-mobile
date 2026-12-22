// Dessiner : l'iPhone comme tablette graphique de Storyboarder, à l'horizontale et en plein écran.
// L'app dépose une demande chiffrée (branche « inbox » du dépôt, comme les scènes) ; Gyoshido sur le PC répond, puis l'app
// et Storyboarder se parlent en direct (WebRTC, chiffré). Points et commandes dans un sens, image de la planche dans l'autre.
const DR = {open: false};
function openDraw() {
  if (DR.open) return;
  const box = document.createElement("div"); box.id = "draw";
  box.innerHTML = `<div class="dr"><canvas class="dimg"></canvas><canvas class="dink"></canvas><button class="dzoom" hidden></button>
    <div class="dtip" hidden></div><div class="dpal" hidden></div><button class="dpop" hidden></button><div class="dmsg"></div><div class="dbar"></div></div>`;
  document.body.append(box); DR.open = true;
  const q = s => box.querySelector(s), root = q(".dr"), img = q(".dimg"), ink = q(".dink"), bar = q(".dbar"), gi = img.getContext("2d"), gk = ink.getContext("2d");
  const now = () => performance.now(), wait = ms => new Promise(r => setTimeout(r, ms));
  let ok = false, closed = false, pc = null, dc = null, run = 0, live = 0, lock = null;

  // ---------------------------------------------------------------- message au milieu
  function msg(t, s, retry) {
    const m = q(".dmsg"); m.hidden = !t;
    if (t) { m.innerHTML = `<div>${t}${s ? `<small>${s}</small>` : ""}${retry ? `<button>${L("Réessayer", "Try again")}</button>` : ""}</div>`; if (retry) m.querySelector("button").onclick = connect; }
  }

  // ---------------------------------------------------------------- liaison
  async function dial(me) {   // un appel : vrai si la liaison s'ouvre
    const p = pc = new RTCPeerConnection({iceServers: [{urls: "stun:stun.cloudflare.com:3478"}]}), d = dc = p.createDataChannel("gy");
    d.binaryType = "arraybuffer"; d.onmessage = e => me === run && receive(e.data); d.onclose = () => me === run && lost();
    await p.setLocalDescription(await p.createOffer());
    await new Promise(r => { setTimeout(r, 1200); p.onicegatheringstatechange = () => p.iceGatheringState === "complete" && r(); });
    const n = [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, "0")).join("");
    await putFile("call", await seal({n, ts: Date.now(), sdp: p.localDescription.sdp}), "tab");
    for (let t = now(); me === run && now() - t < 24000;) {
      await wait(700);
      const r = await gh("/contents/tab/answer.txt?ref=inbox", {headers: {"Accept": "application/vnd.github.raw"}});
      if (!r.ok) continue;
      const a = await unseal(await r.text()).catch(() => null);
      if (!a || a.n !== n || me !== run) continue;
      if (!a.sdp) return "empty";
      await p.setRemoteDescription({type: "answer", sdp: a.sdp});
      for (let u = now(); me === run && now() - u < 12000;) { if (d.readyState === "open") return "open"; await wait(50); }
      return "net";
    }
    return "none";
  }
  function hang() {
    if (pc) { const p = pc; say({bye: 1}); dc.onclose = dc.onmessage = null; setTimeout(() => p.close(), 200); }   // le PC rend la main tout de suite
    pc = dc = null; ok = false; cur = null; pts.clear(); ges = null; }
  async function connect() {
    const me = ++run; hang(); trail = []; sent = inPic = navs = 0; hdr = null; asked.clear();
    if (!ST.gh || !ST.snap || !ST.snap.ln) return msg(L("Dessin pas encore disponible", "Drawing isn't available yet"), L("Dans Gyoshido sur le PC : Réglages → iPhone, relie ce téléphone et ajoute la clé d'écriture.", "In Gyoshido on the PC: Settings → iPhone, link this phone and add the writing key."));
    if (!window.RTCPeerConnection) return msg(L("Mets l'iPhone à jour pour dessiner ici.", "Update your iPhone to draw here."));
    msg(L("Connexion à Storyboarder…", "Connecting to Storyboarder…"), L("Quelques secondes. Un storyboard doit être ouvert sur le PC.", "A few seconds. A storyboard must be open on the PC."));
    let r; try { r = await dial(me); } catch (e) { r = String(e.message || e); }
    if (me !== run || closed) return;
    if (r === "open") { live = now(); return; }
    hang();
    if (r === "none") msg(L("Le PC ne répond pas", "The PC isn't answering"), L("Gyoshido doit tourner et Storyboarder être ouvert.", "Gyoshido must be running and Storyboarder open."), true);
    else if (r === "empty") msg(L("Ouvre un storyboard sur le PC", "Open a storyboard on the PC"), "", true);
    else if (r === "net") msg(L("Le PC répond, mais ce réseau bloque la liaison directe", "The PC answers, but this network blocks the direct link"), L("Relie le PC au partage de connexion de l'iPhone, puis réessaie.", "Connect the PC to the iPhone's hotspot, then try again."), true);
    else msg(L("Connexion impossible", "Can't connect"), esc(r), true);
  }
  function lost() { if (closed) return; hang(); run++; if (!document.hidden) connect(); }
  let hdr = null, parts = [], got = 0;
  function receive(x) {
    live = now();
    if (typeof x !== "string") {
      if (!hdr) return; parts.push(x); got += x.byteLength; if (got < hdr.f) return;
      const h = hdr; hdr = null; return h.t ? filed(new Blob(parts), h) : frame(new Blob(parts, {type: "image/jpeg"}), h);
    }
    const m = JSON.parse(x);
    if (m.f) { hdr = m; got = 0; parts = []; }
    else if (m.l) slides(m.l, m.w);
    else if (m.i !== undefined) { trim(m.i); drawInk(); }
    else if (m.s === "ok") { ok = true; msg(""); cmd("tool", tool); hint(); }
    else if (m.s === "empty") { ok = false; msg(L("Ouvre un storyboard sur le PC", "Open a storyboard on the PC"), L("Le dessin démarre tout seul.", "Drawing starts by itself.")); }
    else if (m.s === "taken" || m.s === "off") { run++; hang(); msg(m.s === "taken" ? L("Un autre téléphone a pris la main", "Another phone took over") : L("Liaison fermée par le PC", "The PC closed the link"), "", true); }
  }
  const say = o => { if (dc && dc.readyState === "open") dc.send(JSON.stringify(o)); };
  let out = [], sent = 0, inPic = 0;
  function push(e) { if (!out.length) queueMicrotask(() => { say({e: out}); out = []; }); out.push(e); }
  function cmd(...c) { if (ok) push(c); }
  const beat = setInterval(() => {   // signe de vie ; sans nouvelles du PC : on rappelle
    if (!dc || dc.readyState !== "open" || document.hidden) return;
    say({h: 1}); if (now() - live > 14000) lost();
  }, 2500);

  // ---------------------------------------------------------------- mise en page : toujours à l'horizontale
  let pic = null, sharp = false, sx = 0, ar = 16 / 9, W = 1, H = 1, D = 1, Z = 1, ox = 0, oy = 0, turned = false, A = {x: 0, y: 0, w: 1, h: 1};   // A : place de la planche
  const inset = k => parseFloat(getComputedStyle(box).getPropertyValue("padding-" + k)) || 0;
  function layout() {
    const r = box.getBoundingClientRect(); turned = r.height > r.width;   // rotation verrouillée : on tourne l'écran nous-mêmes
    W = turned ? r.height : r.width; H = turned ? r.width : r.height; D = Math.min(3, devicePixelRatio || 1);
    root.style.cssText = `width:${W}px;height:${H}px;` + (turned ? `transform:translateX(${H}px) rotate(90deg)` : "");
    // l'encoche d'un côté, les boutons de l'autre
    const flip = !turned && (window.orientation === -90 || (screen.orientation && screen.orientation.angle === 270));
    const notch = turned ? inset("top") : inset(flip ? "right" : "left"), strip = Math.max(92, Math.min(150, W - notch - H * ar));
    root.classList.toggle("flip", flip); root.style.setProperty("--s", strip + "px"); TW = strip - 18;
    A = {x: flip ? strip : notch, y: 0, w: W - notch - strip, h: H};
    for (const c of [img, ink]) { c.width = W * D; c.height = H * D; }
    clamp(); draw(); if (built !== TW) build(); else place(true);
  }
  const loc = e => { const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return turned ? [y, r.width - x] : [x, y]; };
  function base() { const w = Math.min(A.w, A.h * ar) * Z, h = w / ar; return {w, h, x: A.x + (A.w - w) / 2 + ox + sx, y: A.y + (A.h - h) / 2 + oy}; }
  function clamp() {
    Z = Math.max(1, Math.min(8, Z)); const b = base(), mx = Math.max(0, (b.w - A.w) / 2), my = Math.max(0, (b.h - A.h) / 2);
    ox = Math.max(-mx, Math.min(mx, ox)); oy = Math.max(-my, Math.min(my, oy));
    const z = q(".dzoom"); z.hidden = Z < 1.05; z.textContent = "× " + fp(Z) + " ✕"; z.style.left = A.x + 12 + "px";
  }
  function draw() {
    gi.setTransform(D, 0, 0, D, 0, 0); gi.fillStyle = "#000"; gi.fillRect(0, 0, W, H); const b = base();
    gi.imageSmoothingQuality = "high";
    if (pic) gi.drawImage(pic, b.x, b.y, b.w, b.h);
    const o = onion && !sx && at > 0 && ghost(); if (o) { gi.globalAlpha = .7; gi.globalCompositeOperation = "multiply"; gi.drawImage(o, b.x, b.y, b.w, b.h); gi.globalAlpha = 1; gi.globalCompositeOperation = "source-over"; }
    if (sx) for (const d of [-1, 1]) {   // pendant un glissement : les slides d'à côté
      const x = b.x + d * (b.w + GAP), u = film[at + d]; if (!u && d < 0) continue;
      const p = u && (big.get(u[0]) || small.get(u[0])); gi.fillStyle = u ? "#fff" : "#1c1c1e"; gi.fillRect(x, b.y, b.w, b.h);
      if (p) gi.drawImage(p, x, b.y, b.w, b.h);
      else if (!u) { const cx = x + Math.min(b.w / 2, 90), cy = b.y + b.h / 2; gi.strokeStyle = -sx > b.w * PASS ? "#0a84ff" : "#8e8e93"; gi.lineWidth = 5; gi.lineCap = "round"; gi.beginPath(); gi.moveTo(cx - 20, cy); gi.lineTo(cx + 20, cy); gi.moveTo(cx, cy - 20); gi.lineTo(cx, cy + 20); gi.stroke(); }
    }
    drawInk();
  }
  const open_ = (blob, then) => { const u = URL.createObjectURL(blob), i = new Image(), end = v => { URL.revokeObjectURL(u); then(v); }; i.onload = () => end(i); i.onerror = () => end(null); i.src = u; };
  function frame(blob, h) {
    open_(blob, i => {
      say({k: 1}); if (!i || h.w < navs) return;   // image d'une slide qu'on vient de quitter
      pic = i; sharp = true; trim(h.i); if (id()) { keep(id(), i); thumb(id(), i); }
      const a = i.naturalWidth / i.naturalHeight; if (Math.abs(a - ar) > .01) { ar = a; built = 0; layout(); } else draw();
    });
  }

  // ---------------------------------------------------------------- slides : pellicule, passage de l'une à l'autre
  // film : [identifiant, plan] dans l'ordre ; big / small : grandes images (les dernières vues) et vignettes, par identifiant.
  // Tout s'affiche tout de suite ; Storyboarder suit, et sa liste remplace la nôtre une fois tous nos changements faits (navs).
  let film = [], at = 0, navs = 0, tmp = 0, built = 0, TW = 74, fy = 0, tint = null;
  const big = new Map(), small = new Map(), asked = new Set(), stale = new Set(), GAP = 14, PASS = .16, id = () => film[at] && film[at][0], temp = u => u && u[0] === "?";
  const sheet = (w, h, src) => { const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = w; c.height = h; g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = "high"; if (src) g.drawImage(src, 0, 0, w, h); return c; };
  // fonce les traits fins, que la réduction pâlit ; le blanc reste blanc
  function bold(g, c, n) { g.globalCompositeOperation = "multiply"; while (n--) g.drawImage(c, 0, 0); g.globalCompositeOperation = "source-over"; }
  function keep(u, i) { big.delete(u); big.set(u, i); if (tint && tint.u === u) tint = null; for (const k of big.keys()) { if (big.size <= 8) break; if (k !== id() && k !== (film[at - 1] || [])[0]) big.delete(k); } }
  function thumb(u, src) { let c = small.get(u); if (!c) { small.set(u, c = sheet(180, Math.round(180 / ar))); const e = film.findIndex(f => f[0] === u); if (e >= 0 && strip_.children[e]) strip_.children[e].prepend(c); } const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, c.width, c.height); bold(g, c, 2); }
  function ask(l) { l = l.filter(([u, b]) => !temp(u) && !asked.has(u + b)); l.forEach(([u, b]) => asked.add(u + b)); if (l.length) say({g: l}); }
  function filed(blob, h) {
    if (h.big) asked.delete(h.t + "1");
    open_(blob, i => { if (!i) return; if (h.big) { if (h.t !== id()) { keep(h.t, i); thumb(h.t, i); draw(); } } else if (!small.has(h.t)) thumb(h.t, i); });
  }
  function slides(l, w) {
    if (w < navs) return;
    const old = id(), o = big.get(old); film = l.b; at = Math.max(0, film.findIndex(f => f[0] === l.c)); if (l.z) sizes = l.z;
    if (temp(old)) { if (o) keep(id(), o); if (small.has(old)) small.set(id(), small.get(old)); }
    else if (old !== id()) show();   // changée depuis le PC
    for (const m of [big, small]) for (const k of m.keys()) if (temp(k)) m.delete(k);
    if (stale.size) { ask([...stale].map(u => [u, 1])); stale.clear(); }
    build(); near(); draw(); paint();
  }
  function show() { const u = id(); trail = []; pic = big.get(u) || small.get(u) || sheet(1280, Math.round(1280 / ar)); sharp = big.has(u); }
  function near() { if (onion && at > 0 && !big.has(film[at - 1][0])) ask([[film[at - 1][0], 1]]); }
  function ghost() {   // la slide d'avant, en orange : le bleu est déjà la couleur du crayon clair
    const u = film[at - 1][0], p = big.get(u); if (!p) return null;
    if (!tint || tint.u !== u) { const c = sheet(1280, Math.round(1280 / ar), p), g = c.getContext("2d"); bold(g, c, 2); g.globalCompositeOperation = "screen"; g.fillStyle = "#ff6a00"; g.fillRect(0, 0, c.width, c.height); tint = {u, c}; }
    return tint.c;
  }
  function go(k, to) {   // k : next, prev, goto, new, dup
    if (!ok || cur || (k === "next" && !film[at + 1]) || (k === "prev" && !at) || !film.length) return;
    const u = id(), b = base(); let last = pic;
    if (pic && sharp) {   // la slide quittée garde ses derniers traits, même pas encore revenus du PC
      if (trail.length) { last = sheet(1280, Math.round(1280 / ar), pic); strokes(last.getContext("2d"), {x: 0, y: 0, w: last.width, h: last.height}, last.width / b.w); }
      keep(u, last); thumb(u, last); if (inPic < sent && !temp(u)) stale.add(u);
    }
    const from = at; navs++; k === "goto" ? cmd(k, film[to][0]) : cmd(k);
    if (k === "new" || k === "dup") { const t = "?" + ++tmp; film.splice(at + 1, 0, [t, ""]); at++; const c = sheet(1280, Math.round(1280 / ar), k === "dup" ? last : null); big.set(t, c); thumb(t, c); }
    else at = k === "goto" ? to : at + (k === "next" ? 1 : -1);
    show(); Z = 1; ox = oy = 0; clamp(); pop(-1); build(); near();
    const d = at > from ? 1 : -1; sx += d * (Math.min(A.w, A.h * ar) + GAP); slide();
  }
  let af = 0;
  function slide() { cancelAnimationFrame(af); const s0 = sx, t0 = now(), step = () => { const t = Math.min(1, (now() - t0) / 190); sx = t < 1 ? s0 * Math.pow(1 - t, 3) : 0; draw(); if (t < 1) af = requestAnimationFrame(step); }; step(); }
  function build() {
    const n = film.length; built = TW; strip_.innerHTML = "";
    film.forEach(([u], i) => { const e = document.createElement("div"); e.className = "dsl" + (i === at ? " on" : ""); e.style.height = TW / ar + "px"; if (small.has(u)) e.append(small.get(u)); const b = document.createElement("b"); b.textContent = i + 1; e.append(b); strip_.append(e); });
    place(true);
  }
  const step_ = () => TW / ar + 7;
  function place(center) {   // fait suivre la pellicule et demande les vignettes visibles
    const h = filmBox.clientHeight, all = film.length * step_() - 7;
    if (center) fy = at * step_() - (h - TW / ar) / 2;
    fy = Math.max(0, Math.min(Math.max(0, all - h), fy)); strip_.style.transform = `translateY(${-fy}px)`;
    if (ok) ask(film.slice(Math.max(0, Math.floor(fy / step_()) - 3), Math.ceil((fy + h) / step_()) + 3).filter(f => !small.has(f[0])).map(f => [f[0], 0]));
  }

  // ---------------------------------------------------------------- trait affiché tout de suite, en attendant l'image du PC
  let trail = [];   // {x, y (0..1), p, t, m : début de trait, n : numéro d'envoi}
  function trim(n) { inPic = n; let k = -1; trail.forEach((p, i) => { if (p.n && p.n <= n) k = i; }); if (k >= 0) trail.splice(0, k === trail.length - 1 && !cur ? k + 1 : k); }
  function strokes(g, b, k) {
    g.lineCap = "round"; g.strokeStyle = {eraser: "rgba(255,255,255,.95)", pencil: "rgba(70,70,70,.7)", pen: "rgba(30,30,30,.85)", tone: "rgba(120,120,130,.25)"}[tool] || "rgba(120,185,245,.8)";
    for (let i = 1; i < trail.length; i++) { const a = trail[i - 1], c = trail[i]; if (c.m) continue;
      g.lineWidth = (tool === "eraser" ? 8 : .6 + c.p * 2.2) * k; g.beginPath(); g.moveTo(b.x + a.x * b.w, b.y + a.y * b.h); g.lineTo(b.x + c.x * b.w, b.y + c.y * b.h); g.stroke(); }
  }
  function drawInk() { gk.setTransform(D, 0, 0, D, 0, 0); gk.clearRect(0, 0, W, H); strokes(gk, base(), Math.sqrt(Z)); }

  // ---------------------------------------------------------------- doigts : un = dessiner, deux = zoomer / déplacer
  const pts = new Map(), HOLD = 55; let cur = null, ges = null;   // HOLD : on attend de voir si un deuxième doigt arrive
  const lim = v => +Math.max(-1.9, Math.min(2.9, v)).toFixed(5);
  function press(e, c) {   // stylet : sa pression ; doigt : un geste lent appuie plus fort qu'un geste vif
    if (e.pointerType === "pen" && e.pressure > 0) return e.pressure;
    const dt = Math.max(1, e.timeStamp - c.ts), v = Math.hypot(e.clientX - c.cx, e.clientY - c.cy) / dt, want = Math.max(.6, Math.min(1, 1 - v * .28));
    return c.p += (want - c.p) * Math.min(1, dt / 60);
  }
  function add(c, e, type) {
    const [X, Y] = loc(e), b = base(), x = (X - b.x) / b.w, y = (Y - b.y) / b.h, p = press(e, c); c.ts = e.timeStamp; c.cx = e.clientX; c.cy = e.clientY;
    const ev = [type, lim(x), lim(y), +Math.min(1, p).toFixed(3)], o = {x, y, p, m: type === 0, n: 0}; trail.push(o); c.last = ev;
    if (c.live) { push(ev); o.n = ++sent; } else c.buf.push([ev, o]);
  }
  function begin(c) { if (c.live || c.off) return; c.live = true; c.buf.forEach(([ev, o]) => { push(ev); o.n = ++sent; }); c.buf = []; }
  function end(c) { clearTimeout(c.tm); begin(c); if (c.live) { push([2, c.last[1], c.last[2], 0]); sent++; } }
  function mid() { const a = [...pts.values()].slice(0, 2); return a.length < 2 ? {} : {mx: (a[0].x + a[1].x) / 2, my: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)}; }
  ink.addEventListener("pointerdown", e => {
    e.preventDefault(); if (!ok) return; pal(false); pop(-1); if (sx && !pts.size) { cancelAnimationFrame(af); sx = 0; draw(); }
    if ([...pts.values()].some(p => p.pen) && e.pointerType !== "pen") return;   // paume pendant un trait au stylet
    try { ink.setPointerCapture(e.pointerId); } catch (_) {}
    const [x, y] = loc(e); pts.set(e.pointerId, {x, y, x0: x, y0: y, pen: e.pointerType === "pen"});
    if (pts.size === 1) { const c = cur = {id: e.pointerId, buf: [], live: false, p: .8, ts: e.timeStamp, cx: e.clientX, cy: e.clientY};
      add(c, e, 0); if (e.pointerType === "pen") begin(c); else c.tm = setTimeout(() => begin(c), HOLD); return drawInk(); }
    if (cur) { const c = cur; cur = null; if (c.live) end(c); else { c.off = true; clearTimeout(c.tm); trail = trail.filter(p => p.n); } }
    ges = {n: Math.max(ges ? ges.n : 0, pts.size), t: ges ? ges.t : now(), moved: ges ? ges.moved : 0, mode: ges ? ges.mode : "", ...mid()}; if (!ges.mode) { ges.x0 = ges.mx; ges.d0 = ges.d; } drawInk();
  });
  ink.addEventListener("pointermove", e => {
    const p = pts.get(e.pointerId); if (!p) return; e.preventDefault();
    if (cur && cur.id === e.pointerId) { const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const x of l.length ? l : [e]) add(cur, x, 1); return drawInk(); }
    [p.x, p.y] = loc(e);
    if (ges && pts.size >= 2) { const m = mid(), k = ges.d > 10 ? m.d / ges.d : 1, z0 = Z, CX = A.x + A.w / 2, CY = A.y + A.h / 2; ges.moved += Math.hypot(m.mx - ges.mx, m.my - ges.my) + Math.abs(m.d - ges.d);
      if (!ges.mode && ges.moved > 14) {   // les deux doigts du même côté : glisser ; sinon, zoom (ils n'avancent jamais tout à fait ensemble)
        const [a, b] = [...pts.values()].map(p => p.x - p.x0), both = Math.min(Math.abs(a), Math.abs(b)), dd = Math.abs(m.d - ges.d0);
        if (Z > 1.04 || dd > 34 || (both > 5 && a * b < 0)) ges.mode = "zoom"; else if (both > 9 && a * b > 0) ges.mode = "swipe"; }
      if (ges.mode === "swipe") { sx = m.mx - ges.x0; if (sx > 0 && !at) sx *= .25; draw(); }
      if (ges.mode === "zoom") { Z = Math.max(1, Math.min(8, Z * k)); const f = Z / z0; ox = m.mx - CX - (ges.mx - CX - ox) * f; oy = m.my - CY - (ges.my - CY - oy) * f; clamp(); draw(); }
      Object.assign(ges, m); }
  });
  const up = e => {
    if (!pts.delete(e.pointerId)) return; e.preventDefault();
    if (cur && cur.id === e.pointerId) { const c = cur; cur = null; if (e.type === "pointercancel" && !c.live) { c.off = true; clearTimeout(c.tm); trail = trail.filter(p => p.n); } else end(c); return; }
    if (ges && ges.mode === "swipe" && pts.size < 2) {   // assez loin, ou d'un geste vif : slide suivante (neuve après la dernière) ou précédente
      ges.mode = "done"; const w = base().w, far = Math.abs(sx) > w * PASS || (Math.abs(sx) > 40 && now() - ges.t < 320), k = sx < 0 ? (film[at + 1] ? "next" : "new") : "prev";
      if (far && e.type === "pointerup" && (k !== "prev" || at)) go(k); else slide();
    }
    if (ges && !pts.size) { if (e.type === "pointerup" && ges.moved < 14 && now() - ges.t < 350) cmd(ges.n === 2 ? "undo" : "redo"); ges = null; }
    else if (ges && pts.size >= 2) Object.assign(ges, mid());
  };
  ink.addEventListener("pointerup", up); ink.addEventListener("pointercancel", up);
  q(".dzoom").onclick = () => { Z = 1; ox = oy = 0; clamp(); draw(); };
  box.addEventListener("touchmove", e => e.preventDefault(), {passive: false});
  ink.addEventListener("touchstart", e => e.preventDefault(), {passive: false});
  for (const n of ["gesturestart", "contextmenu", "dblclick"]) box.addEventListener(n, e => e.preventDefault());

  // ---------------------------------------------------------------- colonne : fermer, pelure d'oignon, pellicule, nouvelle slide, outil, annuler
  let tool = localStorage.gyTool || "light-pencil", onion = localStorage.gyOnion === "1", sizes = {};
  const ico = s => `<svg viewBox="0 0 24 24">${s}</svg>`, SHOW = {"light-pencil": ["#90cbf9", 5, 1], pencil: ["#3a3a3a", 3, .9], pen: ["#000", 2.4, 1], brush: ["#90cbf9", 10, .8], tone: ["#162a3f", 16, .3], eraser: ["#fff", 11, 1]};
  const T = [["light-pencil", L("Crayon clair", "Light pencil")], ["pencil", L("Crayon", "Pencil")], ["pen", L("Plume", "Pen")], ["brush", L("Pinceau", "Brush")], ["tone", L("Ombre", "Tone")], ["eraser", L("Gomme", "Eraser")]];
  if (!SHOW[tool]) tool = "light-pencil";
  const wave = (k, h = 34) => { const [c, w, o] = SHOW[k]; return `<svg class="wv" viewBox="0 0 90 ${h}">${k === "eraser" ? `<path d="M6 ${h / 2}h78" stroke="#9aa0a6" stroke-width="${h * .6}"/>` : ""}<path d="M10 ${h * .62}C26 ${h * .1} 38 ${h * .1} 48 ${h * .5}S70 ${h * .9} 80 ${h * .36}" stroke="${c}" stroke-width="${w}" opacity="${o}"/></svg>`; };
  bar.innerHTML = `<div class="drow"><button data-k="x" aria-label="${L("Fermer", "Close")}">${ico('<path d="M6 6l12 12M18 6L6 18"/>')}</button><button data-k="onion" aria-label="${L("Pelure d'oignon : voir la slide d'avant", "Onion skin: see the previous slide")}">${ico('<rect x="3" y="4" width="13" height="10" rx="2" stroke-dasharray="2.4 2.4"/><rect x="8" y="10" width="13" height="10" rx="2"/>')}</button></div>
    <div class="dfilm"><div></div></div><button class="dnew" data-k="new" aria-label="${L("Nouvelle slide", "New slide")}">${ico('<path d="M12 5v14M5 12h14"/>')}</button>
    <div class="drow"><button class="dtool" data-k="tool" aria-label="${L("Outil", "Tool")}"></button><button data-k="undo" aria-label="${L("Annuler", "Undo")}">${ico('<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6"/>')}</button></div>`;
  const filmBox = q(".dfilm"), strip_ = filmBox.firstElementChild, P = q(".dpal"), pp = q(".dpop"), key = k => bar.querySelector(`[data-k=${k}]`);
  P.innerHTML = `<div class="dtl">${T.map(([k, n]) => `<button data-t="${k}" aria-label="${n}">${wave(k)}<small>${n}</small></button>`).join("")}</div>
    <div class="dsz"><svg viewBox="0 0 200 30" preserveAspectRatio="none"><path d="M4 15L196 3v24z" fill="#48484a" stroke="none"/></svg><i></i></div>
    <div class="dhl">${L("Deux doigts : glisser change de slide, pincer zoome, toucher annule. Trois doigts : rétablir.", "Two fingers: swipe changes slide, pinch zooms, tap undoes. Three fingers: redo.")}</div>`;
  const sz = P.querySelector(".dsz"), knob = sz.querySelector("i"), MAX = 120, px = () => sizes[tool] || 20;
  function paint() {
    key("tool").innerHTML = wave(tool, 40); key("onion").classList.toggle("on", onion);
    P.querySelectorAll("[data-t]").forEach(b => b.classList.toggle("on", b.dataset.t === tool));
    knob.style.left = Math.log(px()) / Math.log(MAX) * 100 + "%";
  }
  function pal(v) { P.hidden = !v; key("tool").classList.toggle("on", v); }
  function pop(i) { pp.hidden = i < 0; if (i >= 0) pp.style.top = Math.max(8, Math.min(H - 60, filmBox.offsetTop + i * step_() - fy)) + "px"; }
  pp.innerHTML = ico('<rect x="4" y="4" width="12" height="12" rx="2"/><path d="M20 9v9a2 2 0 0 1-2 2H9"/>') + L("Dupliquer", "Duplicate"); pp.onclick = () => go("dup");
  P.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { tool = localStorage.gyTool = b.dataset.t; cmd("tool", tool); paint(); setTimeout(() => pal(false), 160); });
  key("x").onclick = () => close(); key("undo").onclick = () => cmd("undo"); key("new").onclick = () => { pal(false); go("new"); }; key("tool").onclick = () => { pop(-1); pal(P.hidden); };
  key("onion").onclick = () => { onion = !onion; localStorage.gyOnion = onion ? "1" : "0"; near(); paint(); draw(); tip(onion ? at ? L("Slide d'avant en transparence", "Previous slide shows through") : L("Pelure d'oignon : visible dès la deuxième slide", "Onion skin: shows from the second slide on") : L("Pelure d'oignon masquée", "Onion skin off")); };
  let tt = 0; function tip(t, ms = 1600) { const e = q(".dtip"); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, ms); }
  function hint() { const n = +localStorage.gyDrawTip || 0; if (n < 2) { localStorage.gyDrawTip = n + 1; tip(L("Glisse à deux doigts vers la gauche : slide suivante", "Swipe left with two fingers: next slide"), 4500); } }
  // épaisseur : on glisse, et le vrai diamètre s'affiche sur la planche
  let sd = false; const size = e => {
    const r = sz.getBoundingClientRect(), v = turned ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width, n = Math.round(Math.exp(Math.max(0, Math.min(1, v)) * Math.log(MAX)));
    sizes[tool] = Math.max(1, n); paint(); drawInk(); const b = base(), R = Math.max(.7, px() * b.h / 900 / 2); gk.beginPath(); gk.arc(A.x + A.w * .4, A.y + A.h / 2, R, 0, 7); gk.fillStyle = SHOW[tool][0]; gk.fill(); gk.lineWidth = 1; gk.strokeStyle = "rgba(0,0,0,.45)"; gk.stroke();
  };
  sz.onpointerdown = e => { e.preventDefault(); sd = true; try { sz.setPointerCapture(e.pointerId); } catch (_) {} size(e); }; sz.onpointermove = e => sd && size(e);
  sz.onpointerup = sz.onpointercancel = () => { if (!sd) return; sd = false; cmd("z", px()); drawInk(); };
  // pellicule : glisser pour défiler, toucher pour ouvrir ; toucher la slide ouverte propose de la dupliquer
  let fd = null, fr = 0; filmBox.onpointerdown = e => { e.preventDefault(); pal(false); cancelAnimationFrame(fr); try { filmBox.setPointerCapture(e.pointerId); } catch (_) {} const y = loc(e)[1]; fd = {y, y0: y, f: fy, v: 0, t: now(), m: false}; };
  filmBox.onpointermove = e => { if (!fd) return; const y = loc(e)[1], t = now(); if (Math.abs(y - fd.y0) > 7) { fd.m = true; pop(-1); } if (!fd.m) return; fd.v = (fd.y - y) / Math.max(1, t - fd.t); fd.t = t; fd.y = y; fy = fd.f + fd.y0 - y; place(); };
  filmBox.onpointerup = filmBox.onpointercancel = e => { const f = fd; fd = null; if (!f) return;
    if (f.m) { let v = now() - f.t < 60 ? f.v * 16 : 0; const roll = () => { if (Math.abs(v) < .3) return; fy += v; v *= .94; place(); fr = requestAnimationFrame(roll); }; return roll(); }
    if (e.type !== "pointerup") return; const i = Math.floor((f.y0 - filmBox.offsetTop + fy) / step_()); if (!film[i]) return;
    if (i === at) pop(pp.hidden ? i : -1); else if (!temp(film[i][0])) go("goto", i); };
  paint();

  // ---------------------------------------------------------------- ouverture, veille, fermeture
  const awake = async () => { try { lock = await navigator.wakeLock.request("screen"); } catch (_) {} };
  const vis = () => { if (document.hidden) return; awake(); layout(); if (dc && dc.readyState === "open" && now() - live < 9000) say({all: 1}); else connect(); };
  const ro = new ResizeObserver(layout); ro.observe(box);
  document.addEventListener("visibilitychange", vis); addEventListener("orientationchange", layout);
  function close() {
    closed = true; run++; hang(); clearInterval(beat); ro.disconnect(); document.removeEventListener("visibilitychange", vis); removeEventListener("orientationchange", layout);
    try { lock && lock.release(); } catch (_) {} cancelAnimationFrame(af); cancelAnimationFrame(fr); clearTimeout(tt); box.remove(); DR.open = false;
  }
  DR.state = () => ({ok, sent, inPic, trail: trail.length, Z, tool, at, n: film.length, film: film.map(f => f[0]), navs, onion, sizes, sx, sharp, big: [...big.keys()], small: small.size});
  layout(); awake(); connect();
}
