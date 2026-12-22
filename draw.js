// Dessiner : l'iPhone comme tablette graphique de Storyboarder, à l'horizontale et en plein écran.
// L'app dépose une demande chiffrée (branche « inbox » du dépôt, comme les scènes) ; Gyoshido sur le PC répond, puis l'app
// et Storyboarder se parlent en direct (WebRTC, chiffré). Points et commandes dans un sens, image de la planche dans l'autre.
const DR = {open: false};
function openDraw() {
  if (DR.open) return;
  const box = document.createElement("div"); box.id = "draw";
  box.innerHTML = `<div class="dr"><canvas class="dimg"></canvas><canvas class="dink"></canvas><button class="dzoom" hidden></button>
    <div class="dmsg"></div><div class="dbar"></div></div>`;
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
    const me = ++run; hang(); trail = []; sent = inPic = 0; need = 0;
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
  let need = 0, parts = [], got = 0, picN = 0;
  function receive(x) {
    live = now();
    if (typeof x !== "string") { parts.push(x); got += x.byteLength; if (got >= need) frame(new Blob(parts, {type: "image/jpeg"}), picN); return; }
    const m = JSON.parse(x);
    if (m.f) { need = m.f; got = 0; parts = []; picN = m.i; }
    else if (m.i !== undefined) { trim(m.i); drawInk(); }
    else if (m.s === "ok") { ok = true; msg(""); cmd("tool", tool); }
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
  let pic = null, ar = 16 / 9, W = 1, H = 1, D = 1, Z = 1, ox = 0, oy = 0, turned = false, A = {x: 0, y: 0, w: 1, h: 1};   // A : place de la planche
  const inset = k => parseFloat(getComputedStyle(box).getPropertyValue("padding-" + k)) || 0;
  function layout() {
    const r = box.getBoundingClientRect(); turned = r.height > r.width;   // rotation verrouillée : on tourne l'écran nous-mêmes
    W = turned ? r.height : r.width; H = turned ? r.width : r.height; D = Math.min(3, devicePixelRatio || 1);
    root.style.cssText = `width:${W}px;height:${H}px;` + (turned ? `transform:translateX(${H}px) rotate(90deg)` : "");
    // l'encoche d'un côté, les boutons de l'autre
    const flip = !turned && (window.orientation === -90 || (screen.orientation && screen.orientation.angle === 270));
    const notch = turned ? inset("top") : inset(flip ? "right" : "left"), strip = Math.max(92, Math.min(150, W - notch - H * ar));
    root.classList.toggle("flip", flip); bar.style.width = strip + "px";
    A = {x: flip ? strip : notch, y: 0, w: W - notch - strip, h: H};
    for (const c of [img, ink]) { c.width = W * D; c.height = H * D; }
    clamp(); draw();
  }
  const loc = e => { const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return turned ? [y, r.width - x] : [x, y]; };
  function base() { const w = Math.min(A.w, A.h * ar) * Z, h = w / ar; return {w, h, x: A.x + (A.w - w) / 2 + ox, y: A.y + (A.h - h) / 2 + oy}; }
  function clamp() {
    Z = Math.max(1, Math.min(8, Z)); const b = base(), mx = Math.max(0, (b.w - A.w) / 2), my = Math.max(0, (b.h - A.h) / 2);
    ox = Math.max(-mx, Math.min(mx, ox)); oy = Math.max(-my, Math.min(my, oy));
    const z = q(".dzoom"); z.hidden = Z < 1.05; z.textContent = "× " + fp(Z) + " ✕"; z.style.left = A.x + 12 + "px";
  }
  function draw() {
    gi.setTransform(D, 0, 0, D, 0, 0); gi.fillStyle = "#000"; gi.fillRect(0, 0, W, H); const b = base();
    if (pic) { gi.imageSmoothingQuality = "high"; gi.drawImage(pic, b.x, b.y, b.w, b.h); } drawInk();
  }
  let url = null;
  function frame(blob, n) {
    const u = URL.createObjectURL(blob), i = new Image();
    i.onload = () => { pic = i; const a = i.naturalWidth / i.naturalHeight; if (url) URL.revokeObjectURL(url); url = u; trim(n); if (Math.abs(a - ar) > .01) { ar = a; layout(); } else draw(); say({k: 1}); };
    i.onerror = () => { URL.revokeObjectURL(u); say({k: 1}); }; i.src = u;
  }

  // ---------------------------------------------------------------- trait affiché tout de suite, en attendant l'image du PC
  let trail = [];   // {x, y (0..1), p, t, m : début de trait, n : numéro d'envoi}
  function trim(n) { inPic = n; let k = -1; trail.forEach((p, i) => { if (p.n && p.n <= n) k = i; }); if (k >= 0) trail.splice(0, k === trail.length - 1 && !cur ? k + 1 : k); }
  function drawInk() {
    gk.setTransform(D, 0, 0, D, 0, 0); gk.clearRect(0, 0, W, H); gk.lineCap = "round"; const b = base();
    gk.strokeStyle = {eraser: "rgba(255,255,255,.95)", pencil: "rgba(70,70,70,.7)", pen: "rgba(30,30,30,.85)", tone: "rgba(120,120,130,.25)"}[tool] || "rgba(120,185,245,.8)";
    for (let i = 1; i < trail.length; i++) { const a = trail[i - 1], c = trail[i]; if (c.m) continue;
      gk.lineWidth = (tool === "eraser" ? 8 : .6 + c.p * 2.2) * Math.sqrt(Z); gk.beginPath(); gk.moveTo(b.x + a.x * b.w, b.y + a.y * b.h); gk.lineTo(b.x + c.x * b.w, b.y + c.y * b.h); gk.stroke(); }
  }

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
    e.preventDefault(); if (!ok) return;
    if ([...pts.values()].some(p => p.pen) && e.pointerType !== "pen") return;   // paume pendant un trait au stylet
    try { ink.setPointerCapture(e.pointerId); } catch (_) {}
    const [x, y] = loc(e); pts.set(e.pointerId, {x, y, pen: e.pointerType === "pen"});
    if (pts.size === 1) { const c = cur = {id: e.pointerId, buf: [], live: false, p: .8, ts: e.timeStamp, cx: e.clientX, cy: e.clientY};
      add(c, e, 0); if (e.pointerType === "pen") begin(c); else c.tm = setTimeout(() => begin(c), HOLD); return drawInk(); }
    if (cur) { const c = cur; cur = null; if (c.live) end(c); else { c.off = true; clearTimeout(c.tm); trail = trail.filter(p => p.n); } }
    ges = {n: Math.max(ges ? ges.n : 0, pts.size), t: ges ? ges.t : now(), moved: ges ? ges.moved : 0, ...mid()}; drawInk();
  });
  ink.addEventListener("pointermove", e => {
    const p = pts.get(e.pointerId); if (!p) return; e.preventDefault();
    if (cur && cur.id === e.pointerId) { const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const x of l.length ? l : [e]) add(cur, x, 1); return drawInk(); }
    [p.x, p.y] = loc(e);
    if (ges && pts.size >= 2) { const m = mid(), k = ges.d > 10 ? m.d / ges.d : 1, z0 = Z, CX = A.x + A.w / 2, CY = A.y + A.h / 2; ges.moved += Math.hypot(m.mx - ges.mx, m.my - ges.my) + Math.abs(m.d - ges.d);
      if (ges.moved > 14) { Z = Math.max(1, Math.min(8, Z * k)); const f = Z / z0; ox = m.mx - CX - (ges.mx - CX - ox) * f; oy = m.my - CY - (ges.my - CY - oy) * f; clamp(); draw(); }
      Object.assign(ges, m); }
  });
  const up = e => {
    if (!pts.delete(e.pointerId)) return; e.preventDefault();
    if (cur && cur.id === e.pointerId) { const c = cur; cur = null; if (e.type === "pointercancel" && !c.live) { c.off = true; clearTimeout(c.tm); trail = trail.filter(p => p.n); } else end(c); return; }
    if (ges && !pts.size) { if (e.type === "pointerup" && ges.moved < 14 && now() - ges.t < 350) cmd(ges.n === 2 ? "undo" : "redo"); ges = null; }
    else if (ges && pts.size >= 2) Object.assign(ges, mid());
  };
  ink.addEventListener("pointerup", up); ink.addEventListener("pointercancel", up);
  q(".dzoom").onclick = () => { Z = 1; ox = oy = 0; clamp(); draw(); };
  box.addEventListener("touchmove", e => e.preventDefault(), {passive: false});
  ink.addEventListener("touchstart", e => e.preventDefault(), {passive: false});
  for (const n of ["gesturestart", "contextmenu", "dblclick"]) box.addEventListener(n, e => e.preventDefault());

  // ---------------------------------------------------------------- boutons
  let tool = localStorage.gyTool || "light-pencil";
  const B = [["light-pencil", L("Crayon clair", "Light pencil"), '<path d="M4 20l1-5L16 4l4 4L9 19z" stroke-dasharray="2.5 2.5"/>'], ["pencil", L("Crayon", "Pencil"), '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M14 6l4 4"/>'],
    ["pen", L("Plume", "Pen"), '<path d="M12 21l-5-9 5-9 5 9z"/><path d="M12 21v-8"/><circle cx="12" cy="12" r="1.3"/>'], ["brush", L("Pinceau", "Brush"), '<path d="M20 4c-5 2-9 6-10.5 9.5l2 2C15 14 18 9 20 4z"/><path d="M8.5 14.5c-3 0-3 3-5 5 3 1 7 0 7-3z"/>'],
    ["tone", L("Ombre", "Tone"), '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M15 5v14M18 7.5v9"/>'], ["eraser", L("Gomme", "Eraser"), '<path d="M8 20l-4.5-4.5a1.5 1.5 0 0 1 0-2L13 4l7 7-9 9z"/><path d="M8.5 8.5l7 7M8 20h12"/>'],
    ["-", L("Trait plus fin", "Thinner"), '<circle cx="12" cy="12" r="2.5" fill="currentColor"/>', () => cmd("size", -1)], ["+", L("Trait plus épais", "Thicker"), '<circle cx="12" cy="12" r="6.5" fill="currentColor"/>', () => cmd("size", 1)],
    ["undo", L("Annuler", "Undo"), '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6"/>', () => cmd("undo")], ["redo", L("Rétablir", "Redo"), '<path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 0 0-6 6"/>', () => cmd("redo")],
    ["prev", L("Case précédente", "Previous board"), '<path d="M15 5l-7 7 7 7"/>', () => cmd("prev")], ["next", L("Case suivante", "Next board"), '<path d="M9 5l7 7-7 7"/>', () => cmd("next")],
    ["new", L("Nouvelle case", "New board"), '<rect x="3.500" y="6" width="17" height="12" rx="2"/><path d="M12 9v6M9 12h6"/>', () => cmd("new")], ["x", L("Fermer", "Close"), '<path d="M6 6l12 12M18 6L6 18"/>', () => close()]];
  if (!B.slice(0, 6).some(b => b[0] === tool)) tool = "light-pencil";
  const mark = () => bar.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.k === tool));
  bar.innerHTML = B.map(([k, n, s]) => `<button data-k="${k}" aria-label="${n}"><svg viewBox="0 0 24 24">${s}</svg></button>`).join("");
  bar.querySelectorAll("button").forEach((b, i) => b.onclick = B[i][3] || (() => { tool = localStorage.gyTool = B[i][0]; cmd("tool", tool); mark(); }));
  mark();

  // ---------------------------------------------------------------- ouverture, veille, fermeture
  const awake = async () => { try { lock = await navigator.wakeLock.request("screen"); } catch (_) {} };
  const vis = () => { if (document.hidden) return; awake(); layout(); if (dc && dc.readyState === "open" && now() - live < 9000) say({all: 1}); else connect(); };
  const ro = new ResizeObserver(layout); ro.observe(box);
  document.addEventListener("visibilitychange", vis); addEventListener("orientationchange", layout);
  function close() {
    closed = true; run++; hang(); clearInterval(beat); ro.disconnect(); document.removeEventListener("visibilitychange", vis); removeEventListener("orientationchange", layout);
    try { lock && lock.release(); } catch (_) {} if (url) URL.revokeObjectURL(url); box.remove(); DR.open = false;
  }
  DR.state = () => ({ok, sent, inPic, trail: trail.length, Z, tool});
  layout(); awake(); connect();
}
