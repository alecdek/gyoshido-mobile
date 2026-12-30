// Dessiner : l'iPhone comme tablette graphique de Storyboarder, à l'horizontale et en plein écran.
// L'app dépose une demande chiffrée (branche « inbox » du dépôt, comme les scènes) ; Gyoshido sur le PC répond, puis l'app
// et Storyboarder se parlent en direct (WebRTC, chiffré). Points et commandes dans un sens, image de la planche dans l'autre.
const DR = {open: false};
function openDraw() {
  if (DR.open) return;
  const box = document.createElement("div"); box.id = "draw";
  box.innerHTML = `<div class="dr"><canvas class="dimg"></canvas><canvas class="dink"></canvas><button class="dzoom" hidden></button>
    <div class="dtx"></div><div class="dtip" hidden></div><div class="dpal" hidden></div><button class="dpop" hidden></button><div class="dmsg"></div><div class="dbar"></div></div>`;
  const pageY = scrollY; document.documentElement.classList.add("drawing"); scrollTo(0, 0);   // la page derrière ne peut plus défiler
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
    if (lift) drop(false);
    if (pc) { const p = pc; say({bye: 1}); dc.onclose = dc.onmessage = null; setTimeout(() => p.close(), 200); }   // le PC rend la main tout de suite
    pc = dc = null; ok = false; cur = null; pts.clear(); ges = null; }
  async function connect() {
    const me = ++run; hang(); trail = []; sent = inPic = navs = 0; hdr = null; asked.clear();
    if (!ST.gh || !ST.snap || !ST.snap.ln) return msg(L("Dessin pas encore disponible", "Drawing isn't set up yet"), L("Dans Gyoshido sur le PC : Réglages → iPhone, relie cet iPhone et ajoute la clé d'écriture.", "In Gyoshido on your PC, go to Settings → iPhone, link this iPhone and add the writing key."));
    if (!window.RTCPeerConnection) return msg(L("Mets l'iPhone à jour pour dessiner ici.", "Update your iPhone to draw here."));
    msg(L("Connexion à Storyboarder…", "Connecting to Storyboarder…"), L("Quelques secondes. Un storyboard doit être ouvert sur le PC.", "This takes a few seconds. Keep a storyboard open on your PC."));
    let r; try { r = await dial(me); } catch (e) { r = String(e.message || e); }
    if (me !== run || closed) return;
    if (r === "open") { live = now(); return; }
    hang();
    if (r === "none") msg(L("Le PC ne répond pas", "Your PC isn't responding"), L("Gyoshido doit tourner et Storyboarder être ouvert.", "Make sure Gyoshido is running and Storyboarder is open."), true);
    else if (r === "empty") msg(L("Ouvre un storyboard sur le PC", "Open a storyboard on your PC"), "", true);
    else if (r === "net") msg(L("Le PC répond, mais ce réseau bloque la liaison directe", "Your PC responds, but this network blocks the connection"), L("Relie le PC au partage de connexion de l'iPhone, puis réessaie.", "Connect your PC to your iPhone's hotspot, then try again."), true);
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
    else if (m.s === "empty") { ok = false; msg(L("Ouvre un storyboard sur le PC", "Open a storyboard on your PC"), L("Le dessin démarre tout seul.", "You'll be able to draw right away.")); }
    else if (m.s === "taken" || m.s === "off") { run++; hang(); msg(m.s === "taken" ? L("Un autre iPhone a pris la main", "Another iPhone took over") : L("Liaison fermée par le PC", "Your PC closed the connection"), "", true); }
  }
  const say = o => { if (dc && dc.readyState === "open") dc.send(JSON.stringify(o)); };
  let out = [], sent = 0, inPic = 0;
  function push(e) { if (!out.length) queueMicrotask(() => { say({e: out}); out = []; }); out.push(e); }
  function cmd(...c) { flush(); if (ok) push(c); }
  const beat = setInterval(() => {   // signe de vie ; sans nouvelles du PC : on rappelle
    if (!dc || dc.readyState !== "open" || document.hidden) return;
    say({h: 1}); if (now() - live > 14000) lost();
  }, 2500);

  // ---------------------------------------------------------------- mise en page : toujours à l'horizontale
  let pic = null, sharp = false, sx = 0, ar = 16 / 9, W = 1, H = 1, D = 1, Z = 1, ox = 0, oy = 0, turned = false, rise = 0, A = {x: 0, y: 0, w: 1, h: 1};   // A : place de la planche ; rise : remontée quand le clavier cacherait le texte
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
    if (ed) { mode(); typed(); }
  }
  const loc = e => { const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return turned ? [y, r.width - x] : [x, y]; };
  function base() { const w = Math.min(A.w, A.h * ar) * Z, h = w / ar; return {w, h, x: A.x + (A.w - w) / 2 + ox + sx, y: A.y + (A.h - h) / 2 + oy - rise}; }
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
    place_(b); drawInk();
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
    if (lift) return void (late = [l, w]);   // une slide est au bout du doigt : on attend qu'elle soit posée
    const old = id(), o = big.get(old); film = l.b; at = Math.max(0, film.findIndex(f => f[0] === l.c)); if (l.z) sizes = l.z; if (l.k) for (const k in l.k) colors[k] = "#" + (k === "note-pen" && l.m !== undefined && !l.mc ? 0x43a047 : l.k[k]).toString(16).padStart(6, "0"); mvOn = l.m !== 0; if (l.mr !== mvGen) { if (mvGen !== undefined) { for (const u of [...big.keys()]) if (u !== l.c) big.delete(u); small.clear(); asked.clear(); tint = null; } mvGen = l.mr; }   /* mc : couleur déjà réglée ; avant, vert */ tx = l.x || {};
    if (temp(old)) { if (o) keep(id(), o); if (small.has(old)) small.set(id(), small.get(old)); }
    else if (old !== id()) show();   // changée depuis le PC
    for (const m of [big, small]) for (const k of m.keys()) if (temp(k)) m.delete(k);
    if (stale.size) { ask([...stale].map(u => [u, 1])); stale.clear(); }
    build(!temp(old) && old !== id()); near(); draw(); paint(); texts();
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
    flush(); const u = id(), b = base(); let last = pic;
    if (pic && sharp) {   // la slide quittée garde ses derniers traits, même pas encore revenus du PC
      if (trail.length) { last = sheet(1280, Math.round(1280 / ar), pic); strokes(last.getContext("2d"), {x: 0, y: 0, w: last.width, h: last.height}, last.width / b.w); }
      keep(u, last); thumb(u, last); if (inPic < sent && !temp(u)) stale.add(u);
    }
    const from = at; navs++; k === "goto" ? cmd(k, film[to][0]) : cmd(k);
    if (k === "new" || k === "dup") { const t = "?" + ++tmp; film.splice(at + 1, 0, [t, ""]); at++; const c = sheet(1280, Math.round(1280 / ar), k === "dup" ? last : null); big.set(t, c); thumb(t, c); if (k === "dup" && tx[u]) tx[t] = tx[u]; }
    else at = k === "goto" ? to : at + (k === "next" ? 1 : -1);
    show(); texts(); Z = 1; ox = oy = 0; clamp(); pop(-1); build(); near();
    const d = at > from ? 1 : -1; sx += d * (Math.min(A.w, A.h * ar) + GAP); slide();
  }
  let af = 0;
  function slide() { cancelAnimationFrame(af); const s0 = sx, t0 = now(), step = () => { const t = Math.min(1, (now() - t0) / 190); sx = t < 1 ? s0 * Math.pow(1 - t, 3) : 0; draw(); if (t < 1) af = requestAnimationFrame(step); }; step(); }
  function build(center = true) {
    const n = film.length; built = TW; strip_.innerHTML = "";
    film.forEach(([u], i) => { const e = document.createElement("div"); e.className = "dsl" + (i === at ? " on" : ""); e.style.height = TW / ar + "px"; if (small.has(u)) e.append(small.get(u)); const b = document.createElement("b"); b.textContent = i + 1; e.append(b); strip_.append(e); });
    place(center);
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
  function hatch(g, b) {   // les mêmes hachures que sur le PC, au même endroit
    const c = col("note-pen"); if (!strokes.t || strokes.t.c !== c) { const s = sheet(40, 40), q = s.getContext("2d"); q.clearRect(0, 0, 40, 40); q.fillStyle = c; for (const x of [-40, 0, 40]) { q.beginPath(); q.moveTo(x + 40, 0); q.lineTo(x + 64, 0); q.lineTo(x + 24, 40); q.lineTo(x, 40); q.fill(); } strokes.t = {c, s}; }
    const p = g.createPattern(strokes.t.s, "repeat"); p.setTransform(new DOMMatrix([b.h * .02 / 40, 0, 0, b.h * .02 / 40, b.x, b.y])); return p;
  }
  // ombre : grandes taches floues (six fois l'épaisseur réglée), posées d'un seul voile léger, comme sur le PC
  const SOFT = 6, VEIL = .25; let ws = null;
  function blob(c) {
    if (blob.c !== c) { const s = sheet(128, 128), q = s.getContext("2d"), f = q.createRadialGradient(64, 64, 0, 64, 64, 64); q.clearRect(0, 0, 128, 128); for (let i = 0; i <= 16; i++) f.addColorStop(i / 16, c + Math.round(255 * Math.pow(1 - i * i / 256, 2)).toString(16).padStart(2, "0")); q.fillStyle = f; q.fillRect(0, 0, 128, 128); blob.c = c; blob.s = s; }
    return blob.s;
  }
  function wash(g, b) {   // le voile garde ce qui est déjà peint : seuls les points nouveaux s'ajoutent
    const w = 480, h = Math.round(w / ar), z = px() * h / 900, R = z * SOFT / 2, key = [col(tool), px(), h].join();
    if (!trail.length) { ws = null; return; }
    if (!ws || ws.key !== key || ws.first !== trail[0] || ws.last !== trail[ws.n - 1]) { ws = {key, first: trail[0], n: 0, left: 0, s: sheet(w, h)}; ws.s.getContext("2d").clearRect(0, 0, w, h); }
    const q = ws.s.getContext("2d"), s = blob(col(tool)), step = z * .6, dot = (x, y, p) => { q.globalAlpha = .221 * p; q.drawImage(s, x - R, y - R, R * 2, R * 2); };
    for (; ws.n < trail.length; ws.n++) { const c = trail[ws.n], a = c.m || !ws.n ? null : trail[ws.n - 1], X = c.x * w, Y = c.y * h; if (!a) { dot(X, Y, c.p); ws.left = step; continue; }
      const x = a.x * w, y = a.y * h, d = Math.hypot(X - x, Y - y); let i = ws.left; for (; i <= d; i += step) dot(x + (X - x) * i / d, y + (Y - y) * i / d, c.p); ws.left = i - d; }
    ws.last = trail[ws.n - 1]; g.globalAlpha = VEIL; g.drawImage(ws.s, b.x, b.y, b.w, b.h); g.globalAlpha = 1;
  }
  function strokes(g, b, k) {
    if (tool === "tone") return wash(g, b);
    g.lineCap = "round"; g.strokeStyle = col(tool) + ({eraser: "f2", pencil: "b0"}[tool] || "cc"); const mv = tool === "note-pen"; if (mv) g.strokeStyle = hatch(g, b);
    for (let i = 0; i < trail.length; i++) { const c = trail[i], n = trail[i + 1], a = c.m || !i ? c : trail[i - 1]; if (c.m && n && !n.m) continue;
      g.lineWidth = mv ? Math.max(2, px() * b.h / 900 * (.35 + .65 * c.p)) : (tool === "eraser" ? 8 : .6 + c.p * 2.2) * k; g.beginPath(); g.moveTo(b.x + a.x * b.w, b.y + a.y * b.h); g.lineTo(b.x + c.x * b.w + (a === c ? .01 : 0), b.y + c.y * b.h); g.stroke(); }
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
  // un point qui saute d'un coup à l'autre bout de l'écran n'est pas un geste : ignoré, sauf si le doigt y est vraiment (le suivant le confirme)
  function odd(c, e) {
    const d = Math.hypot(e.clientX - c.cx, e.clientY - c.cy), dt = Math.max(1, Math.min(40, e.timeStamp - c.ts)), r = box.getBoundingClientRect();
    const out = e.clientX < r.left - 2 || e.clientY < r.top - 2 || e.clientX > r.right + 2 || e.clientY > r.bottom + 2;
    if (!out && (d < 90 || d / dt < 10)) { c.odd = null; return false; }
    if (!out && c.odd && Math.hypot(e.clientX - c.odd[0], e.clientY - c.odd[1]) < 60) { c.odd = null; return false; }
    c.odd = [e.clientX, e.clientY]; return true;
  }
  function add(c, e, type) {
    if (type === 1 && odd(c, e)) return;
    const [X, Y] = loc(e), b = base(), x = (X - b.x) / b.w, y = (Y - b.y) / b.h, p = press(e, c); c.ts = e.timeStamp; c.cx = e.clientX; c.cy = e.clientY;
    const ev = [type, lim(x), lim(y), +Math.min(1, p).toFixed(3)], o = {x, y, p, m: type === 0, n: 0}; trail.push(o); c.last = ev;
    if (c.live) { push(ev); o.n = ++sent; } else c.buf.push([ev, o]);
  }
  function full(c) { c.p = 1; c.buf.forEach(([ev, o]) => { ev[3] = o.p = 1; }); }   // un point seul (un œil…) : pression maximale
  function solid(c) {   // repasse sur place, pour un point bien plein
    const [, x, y] = c.last; const d = tool === "tone" ? px() * .15 / 900 / ar : .001; for (let i = 0; i < 24; i++) push([1, lim(x + (i % 2 ? 0 : d)), y, 1]), sent++;
  }
  function begin(c) { if (c.live || c.off) return; if (!c.far && !c.pen) full(c); if (c === cur) flush(); c.live = true; c.buf.forEach(([ev, o]) => { push(ev); o.n = ++sent; }); c.buf = []; }
  function end(c) { clearTimeout(c.tm); begin(c); if (c.live) { if (!c.far && !c.pen) solid(c); push([2, c.last[1], c.last[2], 0]); sent++; } }
  // trois petits coups au même endroit : un texte. Un coup seul reste un point, envoyé une fois sûr qu'un autre ne suit pas
  let taps = [], tpt = 0;
  function flush() { clearTimeout(tpt); const l = taps; taps = []; l.forEach(t => end(t.c)); }
  function tapped(c, e) {
    const [x, y] = loc(e), a = taps[0]; if (a && Math.hypot(a.x - x, a.y - y) > 30) flush();
    taps.push({c, x, y}); clearTimeout(tpt);
    if (taps.length < 3) return void (tpt = setTimeout(flush, 300));
    const gone = new Set([].concat(...taps.map(t => t.c.buf.map(b => b[1])))); taps = []; trail = trail.filter(p => !gone.has(p)); drawInk();
    const b = base(); edit(null, Math.max(0, Math.min(.9, (x - b.x) / b.w)), Math.max(0, Math.min(.92, (y - b.y) / b.h - .03)));
  }
  function mid() { const a = [...pts.values()].slice(0, 2); return a.length < 2 ? {} : {mx: (a[0].x + a[1].x) / 2, my: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)}; }
  ink.addEventListener("pointerdown", e => {
    e.preventDefault(); if (!P.hidden || !pp.hidden) { pal(false); pop(-1); return; }   // un panneau ouvert : ce toucher ne fait que le fermer
    if (!ok || td) return; if (sx && !pts.size) { cancelAnimationFrame(af); sx = 0; draw(); }
    if ([...pts.values()].some(p => p.pen) && e.pointerType !== "pen") return;   // paume pendant un trait au stylet
    try { ink.setPointerCapture(e.pointerId); } catch (_) {}
    const [x, y] = loc(e); pts.set(e.pointerId, {x, y, x0: x, y0: y, pen: e.pointerType === "pen"});
    if (pts.size === 1) { const c = cur = {id: e.pointerId, pen: e.pointerType === "pen", buf: [], live: false, p: .8, ts: e.timeStamp, cx: e.clientX, cy: e.clientY, X: e.clientX, Y: e.clientY, t0: now(), edge: e.pointerType !== "pen" && y > H - 24 && {x, y}}; clearTimeout(tpt);
      add(c, e, 0); if (c.edge) c.tm = setTimeout(() => { c.edge = null; begin(c); }, 300); else if (e.pointerType === "pen") begin(c); else c.tm = setTimeout(() => { if (c.far) begin(c); else c.tm = setTimeout(() => begin(c), 200); }, HOLD); return drawInk(); }
    if (cur) { const c = cur; cur = null; if (c.live) end(c); else { c.off = true; clearTimeout(c.tm); trail = trail.filter(p => p.n); } }
    ges = {n: Math.max(ges ? ges.n : 0, pts.size), t: ges ? ges.t : now(), moved: ges ? ges.moved : 0, mode: ges ? ges.mode : "", ...mid()}; if (!ges.mode) { ges.x0 = ges.mx; ges.d0 = ges.d; } drawInk();
  });
  ink.addEventListener("pointermove", e => {
    const p = pts.get(e.pointerId); if (!p) return; e.preventDefault();
    if (cur && cur.id === e.pointerId) { const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const x of l.length ? l : [e]) add(cur, x, 1);
      if (cur.edge) {   // parti du bord du bas : un geste vif vers le haut ferme le dessin ; tout autre geste est un trait
        const [x, y] = loc(e), dx = Math.abs(x - cur.edge.x), dy = cur.edge.y - y; if (dy > H * .25 && dy > dx * 2) { const c = cur; clearTimeout(c.tm); cur = null; pts.clear(); trail = trail.filter(p => p.n); flush(); return void setTimeout(close); }
        if (dx < 16 || dy > dx * 2) { cur.far = cur.far || Math.hypot(dx, dy) > 6; return; } clearTimeout(cur.tm); cur.edge = null; cur.far = true; begin(cur); return drawInk();
      }
      if (!cur.far && Math.hypot(e.clientX - cur.X, e.clientY - cur.Y) > 6) { cur.far = true; if (now() - cur.t0 > HOLD) { clearTimeout(cur.tm); begin(cur); } } return drawInk(); }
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
    if (cur && cur.id === e.pointerId) { const c = cur; cur = null; if (e.type === "pointercancel" && !c.live) { c.off = true; clearTimeout(c.tm); trail = trail.filter(p => p.n); } else if (!c.live && !c.far) { clearTimeout(c.tm); if (!c.pen) full(c); drawInk(); tapped(c, e); } else end(c); return; }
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
  // un double appui ne doit jamais faire glisser l'écran : seuls les boutons et les listes gardent les gestes d'iOS
  box.addEventListener("touchstart", e => { if (!e.target.closest("button,textarea,.mvg,.mvl")) e.preventDefault(); }, {passive: false});
  // et si iOS décale quand même l'écran, il revient aussitôt à sa place (sous le clavier d'iOS, seule la hauteur est libre)
  const home = () => {
    if (closed || pts.size) return; const vv = window.visualViewport, typing = ed && !turned;
    for (const n of [box, root]) if (n.scrollLeft || n.scrollTop) n.scrollLeft = n.scrollTop = 0;
    const x = scrollX || (vv && vv.offsetLeft), y = scrollY || (vv && vv.offsetTop);
    if (Math.abs(x) >= 1 || (!typing && Math.abs(y) >= 1)) scrollTo(0, typing ? scrollY : 0);
  };
  box.addEventListener("scroll", home, true); box.addEventListener("pointerdown", home, true); box.addEventListener("pointerup", () => setTimeout(home), true);
  addEventListener("scroll", home); if (window.visualViewport) visualViewport.addEventListener("scroll", home);
  for (const n of ["gesturestart", "contextmenu", "dblclick"]) box.addEventListener(n, e => e.preventDefault());

  // ---------------------------------------------------------------- colonne : fermer, pelure d'oignon, pellicule, nouvelle slide, outil, annuler
  const col = k => k !== "eraser" && colors[k] || SHOW[k][0];
  let mvOn = true, mvGen, colors = {}, tool = localStorage.gyTool || "light-pencil", onion = localStorage.gyOnion === "1", sizes = {};
  const ico = s => `<svg viewBox="0 0 24 24">${s}</svg>`, SHOW = {"light-pencil": ["#90cbf9", 5, 1], pencil: ["#3a3a3a", 3, .9], "note-pen": ["#43a047", 9, 1], brush: ["#90cbf9", 10, .8], tone: ["#162a3f", 26, .12], eraser: ["#fff", 11, 1]};
  const T = [["light-pencil", L("Crayon clair", "Light pencil")], ["pencil", L("Crayon", "Pencil")], ["note-pen", L("Mouvement", "Movement")], ["brush", L("Pinceau", "Brush")], ["tone", L("Ombre", "Shading")], ["eraser", L("Gomme", "Eraser")]];
  if (!SHOW[tool]) tool = "light-pencil";
  const wave = (k, h = 34) => { const [, w, o] = SHOW[k], c = col(k), n = wave.n = (wave.n || 0) + 1;   // un motif par icône : celui d'un panneau fermé ne s'affiche pas ailleurs
    return `<svg class="wv" viewBox="0 0 90 ${h}">${k === "eraser" ? `<path d="M6 ${h / 2}h78" stroke="#9aa0a6" stroke-width="${h * .6}"/>` : ""}${k === "tone" ? [20, 14, 8].map(v => `<path d="M10 ${h * .62}C26 ${h * .1} 38 ${h * .1} 48 ${h * .5}S70 ${h * .9} 80 ${h * .36}" stroke="${c}" stroke-width="${v}" opacity=".14"/>`).join("") : ""}<path d="M10 ${h * .62}C26 ${h * .1} 38 ${h * .1} 48 ${h * .5}S70 ${h * .9} 80 ${h * .36}" stroke="${k === "note-pen" ? `url(#gyh${n})` : c}" stroke-width="${k === "note-pen" && h > 34 ? 14 : w}" opacity="${o}"/>${k === "note-pen" ? `<defs><pattern id="gyh${n}" width="${h > 34 ? 12 : 5}" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${h > 34 ? 8 : 3}" height="5" fill="${c}"/></pattern></defs>` : ""}</svg>`; };
  bar.innerHTML = `<div class="drow"><button data-k="x" aria-label="${L("Fermer", "Close")}">${ico('<path d="M6 6l12 12M18 6L6 18"/>')}</button><button data-k="onion" aria-label="${L("Pelure d'oignon : voir le board d'avant", "Onion skin: see the previous board")}">${ico('<rect x="3" y="4" width="13" height="10" rx="2" stroke-dasharray="2.4 2.4"/><rect x="8" y="10" width="13" height="10" rx="2"/>')}</button></div>
    <div class="dfilm"><div></div></div>
    <div class="drow"><button class="dtool" data-k="tool" aria-label="${L("Outil", "Tool")}"></button><button class="dnew" data-k="new" aria-label="${L("Nouveau board", "New board")}">${ico('<path d="M12 5v14M5 12h14"/>')}</button></div>
    <button class="dundo" data-k="undo" aria-label="${L("Annuler", "Undo")}">${ico('<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6"/>')}</button>`;
  const filmBox = q(".dfilm"), strip_ = filmBox.firstElementChild, P = q(".dpal"), pp = q(".dpop"), key = k => bar.querySelector(`[data-k=${k}]`);
  const COL = ["#000000", "#5f6368", "#9aa0a6", "#d0d3d8", "#8d5a3b", "#e8b98a", "#e53935", "#ff7a00", "#ffc400", "#43a047", "#00a99d", "#162a3f", "#90cbf9", "#1e88e5", "#3949ab", "#7e57c2", "#d81b60", "#f48fb1"];
  P.innerHTML = `<div class="dtl">${T.map(([k, n]) => `<button data-t="${k}" aria-label="${n}">${wave(k)}<small>${n}</small></button>`).join("")}</div>
    <div class="dcl" hidden>${COL.map(c => `<button data-c="${c}" style="background:${c}" aria-label="${L("Couleur", "Color")} ${c}"></button>`).join("")}</div>
    <div class="dsz"><svg viewBox="0 0 200 30" preserveAspectRatio="none"><path d="M4 15L196 3v24z" fill="#48484a" stroke="none"/></svg><i></i></div>
    <button class="dmv" role="switch"><span>${L("Afficher et exporter les mouvements", "Show and export camera moves")}</span><i></i></button>`;
  const sz = P.querySelector(".dsz"), knob = sz.querySelector("i"), MAX = 120, px = () => sizes[tool] || 20;
  function paint() {
    key("tool").innerHTML = wave(tool, 40); key("onion").classList.toggle("on", onion);
    P.querySelectorAll("[data-t]").forEach(b => { b.classList.toggle("on", b.dataset.t === tool); b.querySelector("svg").outerHTML = wave(b.dataset.t); });
    P.querySelectorAll("[data-c]").forEach(b => b.classList.toggle("on", b.dataset.c === col(tool)));
    const mw = P.querySelector(".dmv"); mw.classList.toggle("on", mvOn); mw.setAttribute("aria-checked", mvOn);
    knob.style.left = Math.log(px()) / Math.log(MAX) * 100 + "%";
  }
  function pal(v, c) { P.hidden = !v; P.querySelector(".dcl").hidden = !c; P.querySelector(".dtl").hidden = !!c; key("tool").classList.toggle("on", v); }
  function pop(i) { pp.hidden = i < 0; if (i >= 0) pp.style.top = Math.max(8, Math.min(H - 60, filmBox.offsetTop + i * step_() - fy)) + "px"; }
  pp.innerHTML = ico('<rect x="4" y="4" width="12" height="12" rx="2"/><path d="M20 9v9a2 2 0 0 1-2 2H9"/>') + L("Dupliquer", "Duplicate"); pp.onclick = () => go("dup");
  P.querySelector(".dmv").onclick = () => { mvOn = !mvOn; cmd("mv", mvOn ? 1 : 0); paint(); tip(mvOn ? L("Mouvements visibles, et dans les exports", "Camera moves on, exports included") : L("Mouvements masqués, gardés dans le storyboard", "Camera moves hidden, but still in the storyboard")); };
  function pick(k) { if (k === "note-pen") mvOn = true; tool = localStorage.gyTool = k; cmd("tool", tool); paint(); }
  function dye(c) { colors[tool] = c; cmd("tool", tool); cmd("color", tool, parseInt(c.slice(1), 16)); paint(); setTimeout(() => pal(false), 160); }
  function hold(b, tap, long) {   // maintenu : les couleurs ; on peut lâcher directement sur l'une d'elles
    let t = 0, on = false, x = 0, y = 0;
    b.addEventListener("pointerdown", e => { on = false; x = e.clientX; y = e.clientY; clearTimeout(t); t = setTimeout(() => { on = true; long(); }, 380); });
    b.addEventListener("pointermove", e => { if (!on && Math.hypot(e.clientX - x, e.clientY - y) > 12) clearTimeout(t); });
    b.addEventListener("pointercancel", () => clearTimeout(t));
    b.addEventListener("pointerup", e => { clearTimeout(t); if (!on) return; const c = document.elementFromPoint(e.clientX, e.clientY), s = c && c.closest("[data-c]"); if (s) dye(s.dataset.c); });
    b.onclick = () => { if (on) on = false; else tap(); };
  }
  P.querySelectorAll("[data-t]").forEach(b => hold(b, () => { pick(b.dataset.t); setTimeout(() => pal(false), 160); }, () => { pick(b.dataset.t); pal(true, tool !== "eraser"); }));
  P.querySelectorAll("[data-c]").forEach(b => b.onclick = () => dye(b.dataset.c));
  key("x").onclick = () => close(); key("undo").onclick = () => cmd("undo"); key("new").onclick = () => { pal(false); go("new"); }; hold(key("tool"), () => { pop(-1); pal(P.hidden); }, () => { pop(-1); pal(true, tool !== "eraser"); });
  key("onion").onclick = () => { onion = !onion; localStorage.gyOnion = onion ? "1" : "0"; near(); paint(); draw(); tip(onion ? at ? L("Board d'avant en transparence", "Onion skin on: you can see the previous board") : L("Pelure d'oignon : visible dès le deuxième board", "Onion skin: starts with your second board") : L("Pelure d'oignon masquée", "Onion skin off")); };
  let tt = 0; function tip(t, ms = 1600) { const e = q(".dtip"); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, ms); }
  function hint() { const n = +localStorage.gyDrawTip || 0; if (n < 2) { localStorage.gyDrawTip = n + 1; tip(L("Glisse à deux doigts vers la gauche : board suivant", "Swipe left with two fingers: next board"), 4500); } }
  // épaisseur : on glisse, et le vrai diamètre s'affiche sur la planche
  let sd = false; const size = e => {
    const r = sz.getBoundingClientRect(), v = turned ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width, n = Math.round(Math.exp(Math.max(0, Math.min(1, v)) * Math.log(MAX)));
    sizes[tool] = Math.max(1, n); paint(); drawInk(); const b = base(), t = tool === "tone", R = Math.max(.7, px() * b.h / 900 / 2) * (t ? SOFT : 1), X = A.x + A.w * .4, Y = A.y + A.h / 2; if (t) gk.drawImage(blob(col(tool)), X - R, Y - R, R * 2, R * 2); gk.beginPath(); gk.arc(X, Y, R, 0, 7); gk.fillStyle = col(tool); if (!t) gk.fill(); gk.lineWidth = 1; gk.strokeStyle = "rgba(0,0,0,.45)"; gk.stroke();
  };
  sz.onpointerdown = e => { e.preventDefault(); sd = true; try { sz.setPointerCapture(e.pointerId); } catch (_) {} size(e); }; sz.onpointermove = e => sd && size(e);
  sz.onpointerup = sz.onpointercancel = () => { if (!sd) return; sd = false; cmd("z", px()); drawInk(); };
  // ---------------------------------------------------------------- textes : tx[slide] = [[id, x, y, texte]…], x et y de 0 à 1
  let tx = {}, td = null, ed = null; const TB = q(".dtx");
  const wrap = t => [].concat(...t.split("\n").map(p => { const o = [""]; for (const w of p.split(" ")) { const l = o[o.length - 1]; if (l && (l + " " + w).replace("\u2060", "").length > 30) o.push(w); else o[o.length - 1] = l ? l + " " + w : w; } return o; })).join("\n");
  function texts() {
    if (td) return; TB.innerHTML = "";
    for (const it of tx[id()] || []) {
      if (ed && ed.it && ed.it[0] === it[0]) continue;   // en train d'être réécrit
      const e = document.createElement("div"); e.textContent = wrap(it[3]); e.style.left = it[1] * 100 + "%"; e.style.top = it[2] * 100 + "%"; TB.append(e);
      e.onpointerdown = v => { v.preventDefault(); v.stopPropagation(); if (!ok || pts.size || td || ed) return; flush(); pal(false); pop(-1); try { e.setPointerCapture(v.pointerId); } catch (_) {} const [x, y] = loc(v); td = {e, x, y, X: it[1], Y: it[2], m: false}; };
      e.onpointermove = v => { if (!td || td.e !== e) return; const [x, y] = loc(v), b = base(); if (Math.hypot(x - td.x, y - td.y) > 6) td.m = true; if (!td.m) return; e.classList.add("up");
        td.X = Math.max(0, Math.min(.96, it[1] + (x - td.x) / b.w)); td.Y = Math.max(0, Math.min(.94, it[2] + (y - td.y) / b.h)); e.style.left = td.X * 100 + "%"; e.style.top = td.Y * 100 + "%"; };
      e.onpointerup = e.onpointercancel = v => { if (!td || td.e !== e) return; const d = td; td = null; if (v.type === "pointerup" && !d.m) return edit(it, it[1], it[2]); if (d.m && v.type === "pointerup") put(it[0], d.X, d.Y, it[3]); else texts(); };
      e.addEventListener("touchend", focus);
    }
    if (ed && (id() === ed.u || temp(ed.u))) typed();
  }
  function place_(b) { TB.hidden = !!sx; TB.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;font-size:${b.h * .04}px`; }
  function put(i, x, y, t) {
    const u = id(), r = v => +v.toFixed(4); if (!ok || !u) { texts(); return tip(L("Pas relié au PC : texte non enregistré", "Not connected to your PC: text not saved")); }
    tx[u] = (tx[u] || []).filter(e => e[0] !== i); if (t) tx[u].push([i, r(x), r(y), t]); navs++; cmd("text", temp(u) ? "" : u, i, r(x), r(y), t); texts();
  }
  // écrire : directement sur la planche, à sa place. Toucher ailleurs pour finir ; vider le texte le supprime.
  // iPhone tourné : le clavier d'iOS, déjà à l'horizontale. Rotation verrouillée : celui d'iOS resterait debout, d'où le nôtre.
  function edit(it, x, y) {
    if (ed) return; const w = document.createElement("div"); w.className = "ded"; w.innerHTML = `<textarea maxlength="400" aria-label="${L("Texte", "Text")}"></textarea>`; const kb = document.createElement("div"); kb.className = "dkb";
    const ta = w.querySelector("textarea"), v = it ? it[3] : ""; ed = {it, x, y, u: id(), w, kb, ta, v, c: v.length, sh: 0, pg: "abc", t: now()}; ta.value = v; root.append(w, kb);
    ta.oninput = sync; w.onpointerdown = e => { e.preventDefault(); if (e.target === w && now() - ed.t > 350) done(); };
    mode(); auto(); texts();
  }
  function sync() { if (!ed || turned) return; ed.v = ed.ta.value; ed.c = ed.ta.selectionStart; typed(); }
  function focus() { if (ed && !turned) ed.ta.focus({preventScroll: true}); }
  function mode() { if (!ed) return; const k = ed.kb; k.hidden = !turned; if (turned) { ed.ta.blur(); keys(); } else { ed.ta.value = ed.v; focus(); ed.ta.setSelectionRange(ed.c, ed.c); } }
  function typed() {   // le texte en cours, avec son curseur
    if (!ed) return; let e = ed.e; if (!e || e.parentNode !== TB) { e = ed.e = document.createElement("div"); e.className = "wr"; TB.append(e); e.onpointerdown = v => { v.preventDefault(); v.stopPropagation(); if (v.target.closest("button")) done(""); }; e.addEventListener("touchend", focus); }
    const [a, b] = wrap(ed.v.slice(0, ed.c) + "\u2060" + ed.v.slice(ed.c)).split("\u2060"), k = document.createElement("i"); e.textContent = ""; e.append(a, k, b);
    if (!ed.v) { const s = document.createElement("s"); s.textContent = L("Écris ici", "Type here"); e.append(s); }
    if (ed.it) e.insertAdjacentHTML("beforeend", `<button aria-label="${L("Supprimer", "Delete")}">✕</button>`);
    e.style.left = ed.x * 100 + "%"; e.style.top = ed.y * 100 + "%";
    const vv = window.visualViewport, free = turned ? H - KH() - 52 : vv ? Math.min(H, vv.offsetTop + vv.height) : H, b0 = base(), bot = b0.y + rise + ed.y * b0.h + e.offsetHeight, n = free < H - 40 ? Math.max(0, bot + 12 - free) : 0;
    if (Math.abs(n - rise) > 1) { rise = n; draw(); }
  }
  function done(t) {
    if (!ed) return; if (t === undefined && !ok) return tip(L("Reconnexion au PC… réessaie dans un instant", "Reconnecting to your PC… try again in a moment"));
    const {it, x, y, u, w, kb, ta} = ed, v = t === undefined ? ed.v.trim() : t; clearInterval(kr); clearTimeout(kh); if (kp && kp.alt) kp.alt.remove(); kp = null; ed = null; rise = 0; ta.blur(); w.remove(); kb.remove(); scrollTo(0, 0);
    if ((id() === u || temp(u)) && (it ? v !== it[3] : v)) put(it ? it[0] : Math.random().toString(36).slice(2, 9), x, y, v); else texts();
    draw();
  }
  ink.addEventListener("touchend", focus);   // iOS n'ouvre le clavier que depuis un vrai toucher
  const vk = () => typed(), sel = () => ed && document.activeElement === ed.ta && sync();
  if (window.visualViewport) visualViewport.addEventListener("resize", vk); document.addEventListener("selectionchange", sel);

  // clavier couché : maintenir une lettre = ses accents, glisser sur la barre d'espace = déplacer le curseur
  const KB = {abc: L(["azertyuiop⌫", "qsdfghjklm↵", "⇧wxcvbnéèà'"], ["qwertyuiop⌫", "asdfghjkl'↵", "⇧zxcvbnm-é!"]), num: ["1234567890⌫", "-/:;()€&@\"↵", "«»…+=*%#!°'"]};
  const ALT = {a: "àâæ", c: "ç", e: "éèêë", i: "îï", n: "ñ", o: "ôœö", u: "ùûü", y: "ÿ", "?": "!", ".": "…:", ",": ";", "'": "\"«»", "-": "—"}, KH = () => Math.min(188, H * .48);
  let cells = [], kp = null, kh = 0, kr = 0;
  function keys() {
    const k = ed.kb, h = KH() / 4, u = A.w / 11, big = ed.sh && ed.pg === "abc"; k.style.cssText = `left:${A.x}px;width:${A.w}px;height:${h * 4}px`; cells = [];
    KB[ed.pg].forEach((r, y) => [...r].forEach((c, x) => cells.push({c, x: x * u, y: y * h, w: u, h})));
    let x = 0; for (const [c, n] of [["pg", 1.5], [",", 1], [" ", 5], [".", 1], ["?", 1], ["ok", 1.5]]) { cells.push({c, x: x * u, y: 3 * h, w: n * u, h}); x += n; }
    k.innerHTML = cells.map(q => `<span class="${q.c === "ok" ? "ok" : /^(⌫|↵|⇧|pg)$/.test(q.c) ? "sp" : ""}${q.c === "⇧" && ed.sh ? " on" : ""}" style="left:${q.x}px;top:${q.y}px;width:${q.w}px;height:${q.h}px"><b>${{ok: "OK", pg: ed.pg === "abc" ? "123" : "ABC", " ": "", "&": "&amp;", "⇧": ed.sh === 2 ? "⇪" : "⇧"}[q.c] ?? (big ? q.c.toUpperCase() : q.c)}</b></span>`).join("");
    cells.forEach((q, i) => q.e = k.children[i]);
  }
  function ins(t) { if (ed.v.length + t.length > 400) return; ed.v = ed.v.slice(0, ed.c) + t + ed.v.slice(ed.c); ed.c += t.length; auto(); typed(); }
  function del() { const a = ed.v.slice(0, ed.c), b = [...a].slice(0, -1).join(""); ed.v = b + ed.v.slice(ed.c); ed.c = b.length; auto(); typed(); }
  function auto() { const a = ed.v.slice(0, ed.c), n = ed.sh === 2 ? 2 : !a || /[.!?…]\s+$|\n$/.test(a) ? 1 : 0; if (n !== ed.sh) { ed.sh = n; if (turned) keys(); } }
  const up_ = c => ed.sh && ed.pg === "abc" ? c.toUpperCase() : c;
  function strike() {   // la touche enfoncée fait son effet
    if (!kp || !ed) return; const {q, alt, i, moved} = kp, c = q.c; clearTimeout(kh); clearInterval(kr); q.e.classList.remove("dn"); if (alt) alt.remove(); const s = alt ? kp.l[i] : c; kp = null;
    if (moved || c === "⌫") return;
    if (c === "ok") return done();
    if (c === "pg") { ed.pg = ed.pg === "abc" ? "num" : "abc"; return keys(); }
    if (c === "⇧") { ed.sh = ed.sh === 1 && now() - ed.st < 320 ? 2 : ed.sh ? 0 : 1; ed.st = now(); return keys(); }
    if (c === " " && /[^\s.!?…,;:] $/.test(ed.v.slice(0, ed.c)) && now() - ed.sp < 320) { ed.v = ed.v.slice(0, ed.c - 1) + ed.v.slice(ed.c); ed.c--; ins(". "); return; }
    if (c === " ") ed.sp = now();
    ins(c === "↵" ? "\n" : up_(s));
    if (ed.pg === "num" && (c === " " || c === "↵")) { ed.pg = "abc"; keys(); }
  }
  root.addEventListener("pointerdown", e => {
    if (!ed || !turned || !e.target.closest(".dkb")) return; e.preventDefault(); e.stopPropagation(); strike(); if (!ed) return;
    const [x, y] = loc(e), X = x - A.x, Y = y - (H - KH()), q = cells.find(q => X >= q.x && X < q.x + q.w && Y >= q.y && Y < q.y + q.h); if (!q) return;
    kp = {q, id: e.pointerId, x, c: ed.c}; q.e.classList.add("dn"); try { root.setPointerCapture(e.pointerId); } catch (_) {}
    if (q.c === "⌫") { del(); let n = 0; kh = setTimeout(() => kr = setInterval(() => { del(); if (++n > 14) { del(); del(); } }, 85), 380); }
    else if (ALT[q.c] && ed.pg === "abc") kh = setTimeout(() => {   // accents : on glisse sur le bon, puis on lâche
      const l = [...ALT[q.c]], a = document.createElement("div"), w = Math.max(44, q.w); a.className = "dalt"; a.innerHTML = l.map(c => `<b style="width:${w}px">${up_(c)}</b>`).join("");
      const x0 = Math.max(A.x + 4, Math.min(A.x + A.w - w * l.length - 4, A.x + q.x)); a.style.cssText = `left:${x0}px;top:${H - KH() + q.y - 50}px`; root.append(a); Object.assign(kp, {alt: a, l, x0, w}); hover(x);
    }, 330);
  });
  function hover(x) { kp.i = Math.max(0, Math.min(kp.l.length - 1, Math.floor((x - kp.x0) / kp.w))); [...kp.alt.children].forEach((b, i) => b.classList.toggle("on", i === kp.i)); }
  root.addEventListener("pointermove", e => {
    if (!kp || !ed || e.pointerId !== kp.id) return; const [x] = loc(e); if (kp.alt) return hover(x);
    if (kp.q.c === " " && (kp.moved || Math.abs(x - kp.x) > 12)) { kp.moved = true; ed.c = Math.max(0, Math.min(ed.v.length, kp.c + Math.round((x - kp.x) / 9))); typed(); }
  });
  for (const t of ["pointerup", "pointercancel"]) root.addEventListener(t, e => { if (kp && e.pointerId === kp.id) { if (t === "pointercancel") kp.moved = true; strike(); } });

  // toucher maintenu sur une slide : elle se soulève et suit le doigt, les autres s'écartent ; près d'un bord, la pellicule défile
  let lift = null, late = null;
  function raise(f) {
    const i = Math.floor((f.y0 - filmBox.offsetTop + fy) / step_()); if (fd !== f || f.m || !film[i] || film.some(x => temp(x[0]))) return;
    pop(-1); lift = {i, to: i, y: f.y0, g: f.y0 + fy, e: strip_.children[i]}; lift.e.classList.add("up"); strip_.classList.add("mv"); carry();
  }
  function carry() {
    if (!lift) return; const l = lift, s = step_(), a = l.y - filmBox.offsetTop, h = filmBox.clientHeight, f0 = fy;
    if (l.y !== l.g - fy || l.go) { l.go = true; if (a < 30) fy -= (30 - a) / 5; else if (a > h - 30) fy += (a - h + 30) / 5; if (fy !== f0) place(); }
    const d = Math.max(-l.i * s, Math.min((film.length - 1 - l.i) * s, l.y + fy - l.g)); l.to = Math.round((l.i * s + d) / s);
    [...strip_.children].forEach((e, k) => e.style.transform = k === l.i ? `translateY(${d}px) scale(1.05)` : k > l.i && k <= l.to ? `translateY(${-s}px)` : k < l.i && k >= l.to ? `translateY(${s}px)` : "");
    l.r = requestAnimationFrame(carry);
  }
  function drop(yes) {
    const {i, to, r} = lift, u = id(), q = late; lift = late = null; cancelAnimationFrame(r); strip_.classList.remove("mv");
    if (yes && ok && to !== i) { navs++; cmd("move", film[i][0], to); film.splice(to, 0, film.splice(i, 1)[0]); at = film.findIndex(f => f[0] === u); near(); draw(); }
    build(false); if (q) slides(...q);
  }
  // pellicule : glisser pour défiler, toucher pour ouvrir ; toucher la slide ouverte propose de la dupliquer
  let fd = null, fr = 0; filmBox.onpointerdown = e => { e.preventDefault(); pal(false); cancelAnimationFrame(fr); try { filmBox.setPointerCapture(e.pointerId); } catch (_) {} const y = loc(e)[1]; fd = {y, y0: y, f: fy, v: 0, t: now(), m: false}; const f = fd; f.h = setTimeout(() => raise(f), 380); };
  filmBox.onpointermove = e => { if (!fd) return; const y = loc(e)[1], t = now(); if (lift) { lift.y = y; return; } if (Math.abs(y - fd.y0) > 7) { clearTimeout(fd.h); fd.m = true; pop(-1); } if (!fd.m) return; fd.v = (fd.y - y) / Math.max(1, t - fd.t); fd.t = t; fd.y = y; fy = fd.f + fd.y0 - y; place(); };
  filmBox.onpointerup = filmBox.onpointercancel = e => { const f = fd; fd = null; if (!f) return; clearTimeout(f.h); if (lift) return drop(e.type === "pointerup");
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
    closed = true; run++; hang(); clearInterval(beat); ro.disconnect(); document.removeEventListener("visibilitychange", vis); removeEventListener("orientationchange", layout); document.removeEventListener("selectionchange", sel); if (window.visualViewport) visualViewport.removeEventListener("resize", vk);
    try { lock && lock.release(); } catch (_) {} cancelAnimationFrame(af); cancelAnimationFrame(fr); clearTimeout(tt); box.remove(); DR.open = false;
    removeEventListener("scroll", home); if (window.visualViewport) visualViewport.removeEventListener("scroll", home);
    document.documentElement.classList.remove("drawing"); scrollTo(0, pageY);
  }
  DR.state = () => ({ok, mvOn, sent, inPic, trail: trail.length, Z, tool, at, n: film.length, film: film.map(f => f[0]), navs, lift: lift && [lift.i, lift.to], tx: tx[id()] || [], colors, ed: ed && [ed.v, ed.c], rise, fy, onion, sizes, sx, sharp, big: [...big.keys()], small: small.size});
  layout(); awake(); connect();
}
