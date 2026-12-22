// Mouvements de caméra : l'app apprend la façon dont on les dessine (quelques exemples, comme une empreinte), les reconnaît,
// et pose à la place un tracé prédéfini, à la même place, à la même taille et dans le même sens.
// MV : la reconnaissance, sans écran. Un dessin = des traits [[x, y], …] ; ni l'ordre des traits ni leur nombre ne comptent.
const MV = (() => {
  const N = 40, WT = .42;   // points par dessin ; poids de l'orientation locale du trait (distingue la pointe d'une flèche de sa tige)
  const len = s => { let d = 0; for (let i = 1; i < s.length; i++) d += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); return d; };
  function cloud(strokes) {   // N points régulièrement espacés, centrés, d'étendue 1 ; [x, y, cos 2θ, sin 2θ]
    const tot = strokes.reduce((a, s) => a + len(s), 0); if (!(tot > 0)) return null;
    const step = tot / (N - .001), P = []; let need = step / 2;
    for (const s of strokes) for (let i = 1; i < s.length; i++) {
      const [ax, ay] = s[i - 1], [bx, by] = s[i], d = Math.hypot(bx - ax, by - ay); if (!d) continue; let u = need;
      const t = 2 * Math.atan2(by - ay, bx - ax), c = Math.cos(t), n = Math.sin(t);
      while (u <= d && P.length < N) { P.push([ax + (bx - ax) * u / d, ay + (by - ay) * u / d, c, n]); u += step; }
      need = u - d;
    }
    while (P.length < N) P.push([...P[P.length - 1]]);
    // orientation adoucie : un tremblement ne compte pas
    const cx = P.reduce((a, p) => a + p[0], 0) / N, cy = P.reduce((a, p) => a + p[1], 0) / N, r = Math.sqrt(P.reduce((a, p) => a + (p[0] - cx) ** 2 + (p[1] - cy) ** 2, 0) / N) || 1;
    const Q = P.map((p, i) => { let c = 0, n = 0; for (let k = Math.max(0, i - 1); k <= Math.min(N - 1, i + 1); k++) { c += P[k][2]; n += P[k][3]; } const h = Math.hypot(c, n) || 1; return [(p[0] - cx) / r, (p[1] - cy) / r, c / h, n / h]; });
    const a = strokes[0][0], z = strokes[0][strokes[0].length - 1]; Q.dir = [(z[0] - a[0]) / r, (z[1] - a[1]) / r]; Q.r = r; Q.k = tot / r;
    return Q;
  }
  function turn(C, a, m) {   // miroir (gauche-droite) d'abord, puis rotation
    const c = Math.cos(a), s = Math.sin(a), c2 = Math.cos(2 * a), s2 = Math.sin(2 * a), k = m ? -1 : 1;
    const Q = C.map(p => { const x = p[0] * k, n = p[3] * k; return [x * c - p[1] * s, x * s + p[1] * c, p[2] * c2 - n * s2, p[2] * s2 + n * c2]; }), [dx, dy] = C.dir;
    Q.dir = [dx * k * c - dy * s, dx * k * s + dy * c]; Q.k = C.k; return Q;
  }
  const used = new Uint8Array(N);
  function pass(A, B, st, max) {   // chaque point de A va au plus proche encore libre de B
    used.fill(0); let sum = 0;
    for (let k = 0; k < N; k++) {
      const p = A[(st + k) % N]; let b = 1e9, j = 0;
      for (let q = 0; q < N; q++) if (!used[q]) { const o = B[q], dx = p[0] - o[0], dy = p[1] - o[1], d = dx * dx + dy * dy + WT * (1 - p[2] * o[2] - p[3] * o[3]) / 2; if (d < b) { b = d; j = q; } }
      used[j] = 1; sum += (1 - k / N) * Math.sqrt(b); if (sum > max) return 1e9;
    }
    return sum;
  }
  const W = (N + 1) / 2;
  function dist(A, B, max = 1e9) {
    let m = max * W; for (let s = 0; s < N; s += 6) m = Math.min(m, pass(A, B, s, m), pass(B, A, s, m));
    const la = Math.hypot(...A.dir), lb = Math.hypot(...B.dir), k = la * lb ? (A.dir[0] * B.dir[0] + A.dir[1] * B.dir[1]) / (la * lb) : 1;
    return m / W + (la > .8 && lb > .8 && k < 0 ? .03 : 0);   // à égalité, le sens du geste départage
  }
  const thin = C => C.half || (C.half = Object.assign(C.filter((_, i) => i % 2), {dir: C.dir}));
  const gap = (p, o) => { const dx = p[0] - o[0], dy = p[1] - o[1]; return dx * dx + dy * dy + WT * (1 - p[2] * o[2] - p[3] * o[3]) / 2; };
  function chamfer(A, B) { let s = 0; for (const [P, Q] of [[A, B], [B, A]]) for (const p of P) { let b = 1e9; for (const q of Q) { const d = gap(p, q); if (d < b) b = d; } s += Math.sqrt(b); } return s / A.length / 2; }   // écart grossier, pour trouver l'angle
  function odd(A, B) {   // ce qui dépasse le plus d'un côté ou de l'autre : une pointe de flèche en trop ou en moins
    let w = 0; for (const [P, Q] of [[A, B], [B, A]]) { const l = P.map(p => { let b = 1e9; for (const q of Q) { const d = gap(p, q); if (d < b) b = d; } return Math.sqrt(b); }).sort((a, b) => b - a); w = Math.max(w, (l[0] + l[1] + l[2] + l[3]) / 4); } return w;
  }
  const ink = (A, B) => Math.max(0, Math.abs(Math.log(A.k / B.k)) - .08);   // quantité de trait pour la même étendue : une ligne n'est pas une double flèche
  function match(C, T, free, max = 1e9) {   // {d, a, m} : miroir m puis rotation a amènent C sur T
    const extra = ink(C, T) * .3; if (extra > max) return {d: max, a: 0, m: false};
    let best = {d: max, a: 0, m: false}, l = [[0, false]];
    if (free) {
      l = []; const c = thin(C), t = thin(T); for (const m of [false, true]) for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; l.push([a, m, chamfer(turn(c, a, m), t) + (m ? .012 : 0)]); }
      l.sort((a, b) => a[2] - b[2]); l = l.slice(0, 4);
    }
    const go = (a, m) => { const pen = extra + (m ? .012 : 0), X = turn(C, a, m); let d = pen; if (d >= best.d) return; d += .5 * dist(X, T, (best.d - pen) * 2); if (d < best.d) d += .3 * odd(X, T); if (d < best.d) best = {d, a, m}; };
    for (const [a, m] of l) go(a, m);
    const {a, m} = best; if (best.d < 1e9) for (const e of free ? [-.13, -.065, .065, .13] : [-.2, -.1, .1, .2]) go(a + e, m);
    return best;
  }
  // un mouvement appris : {s : exemples, free : s'oriente comme on le dessine, thr : écart accepté}
  const cs = new WeakMap(), clouds = g => { let c = cs.get(g.s); if (!c || c.length !== g.s.length) cs.set(g.s, c = g.s.map(cloud)); return c; };
  function near(C, g, max) {   // l'exemple le plus proche ; si le sens est libre, seuls les plus ressemblants sont examinés de près
    let b = {d: max ?? 1e9}; clouds(g).forEach((T, i) => { const r = match(C, T, g.free, b.d); if (r.d < b.d) b = {...r, i}; }); return b;
  }
  function learn(s, force) {   // direction libre ou fixe, écart accepté, exemple le plus typique
    const C = s.map(cloud), n = C.length, dm = (free) => C.map((a, i) => C.map((b, j) => i === j ? 0 : match(a, b, free).d)), F = dm(false), R = dm(true), md = M => M.map((r, i) => Math.min(...r.filter((_, j) => j !== i)));
    // tourné ou retourné d'un exemple à l'autre : sans rotation, l'écart avec les autres explose
    const mean = M => M.flat().reduce((a, b) => a + b, 0) / (n * (n - 1) || 1), lone = md(F).some((d, i) => d > .2 && d > md(R)[i] * 1.4), free = force ?? (lone || mean(F) > mean(R) * 1.35 && mean(F) - mean(R) > .06),   // un seul exemple dans l'autre sens suffit
      M = free ? R : F, near1 = md(M);
    const av = near1.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(near1.reduce((a, b) => a + (b - av) ** 2, 0) / n), tot = M.map(r => r.reduce((a, b) => a + b, 0));
    return {free, thr: Math.max(.13, Math.min(.3, (av + 2 * sd) * 1.3)), typ: tot.indexOf(Math.min(...tot))};
  }
  function find(strokes, list) {   // {g, d, a, m, sure} ; g absent : rien de connu
    const C = cloud(strokes); if (!C) return {};
    const l = list.map(g => { const r = near(C, g, g.thr * 1.6); return {...r, g, q: r.d / g.thr}; }).sort((a, b) => a.q - b.q), [a, b] = l;
    if (!a) return {}; const sure = Math.max(0, Math.min(1, 1.12 - a.q * .45 - (b ? Math.max(0, .25 - (b.q - a.q)) : 0)));
    if (a.q > 1) return {close: a.q < 1.3 ? a.g : null};
    return {...a, sure, or: b && b.q <= 1 && b.q - a.q < .08 ? b.g : null};
  }
  // pose du tracé V (traits, dans son repère) sur le dessin C : même centre, même taille, même sens
  const box = s => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const t of s) for (const [x, y] of t) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return {x: (a + c) / 2, y: (b + d) / 2, r: Math.hypot(c - a, d - b) || 1}; };
  const spin = (s, a, m) => { const c = Math.cos(a), n = Math.sin(a), k = m ? -1 : 1; return s.map(t => t.map(([x, y]) => [(x * k) * c - y * n, (x * k) * n + y * c])); };
  function pose(strokes, V, r, g) {   // r : résultat de find ; g.rot, g.flip : réglage du tracé sur l'exemple
    let v = spin(V, g.rot || 0, g.flip); v = spin(v, -r.a, false); if (r.m) v = spin(v, 0, true);
    const c = box(strokes), b = box(v), k = c.r / b.r; return v.map(t => t.map(([x, y]) => [c.x + (x - b.x) * k, c.y + (y - b.y) * k]));
  }
  function fit(V, s) { const r = match(cloud(V), cloud(s), true), q = Math.PI / 12; return {rot: Math.round(r.a / q) * q, flip: r.m}; }   // sens de départ du tracé
  function smooth(s) {   // un trait remis au propre
    return s.map(t => { if (t.length < 3) return t; const L = len(t), n = Math.max(3, Math.min(48, Math.round(t.length))), o = [t[0]]; let i = 1, acc = 0, k = 1;
      while (i < t.length && k < n) { const d = Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]), w = L * k / n; if (d && acc + d >= w) { const u = (w - acc) / d; o.push([t[i - 1][0] + (t[i][0] - t[i - 1][0]) * u, t[i - 1][1] + (t[i][1] - t[i - 1][1]) * u]); k++; } else { acc += d; i++; } }
      o.push(t[t.length - 1]); let p = o; for (let z = 0; z < 3; z++) p = p.map((q, j) => j && j < p.length - 1 ? [(p[j - 1][0] + 2 * q[0] + p[j + 1][0]) / 4, (p[j - 1][1] + 2 * q[1] + p[j + 1][1]) / 4] : q); return p; });
  }
  return {cloud, match, learn, find, near, pose, fit, smooth, box, spin, len};
})();
if (typeof module !== "undefined") module.exports = MV;

// ------------------------------------------------------------------ tracés prédéfinis, dans un repère de -1 à 1, vers la droite
const VEC = (() => {
  const line = (a, b, n = 12) => Array.from({length: n}, (_, i) => [a[0] + (b[0] - a[0]) * i / (n - 1), a[1] + (b[1] - a[1]) * i / (n - 1)]);
  const arc = (x, y, r, a, b, n = 28) => Array.from({length: n}, (_, i) => { const t = a + (b - a) * i / (n - 1); return [x + r * Math.cos(t), y + r * Math.sin(t)]; });
  const head = (x, y, a = 0, l = .34) => [...line([x - l * Math.cos(a - .6), y - l * Math.sin(a - .6)], [x, y], 6), ...line([x, y], [x - l * Math.cos(a + .6), y - l * Math.sin(a + .6)], 6)];
  const rect = (w, h) => [...line([-w, -h], [w, -h]), ...line([w, -h], [w, h]), ...line([w, h], [-w, h]), ...line([-w, h], [-w, -h])], four = (a, b) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, y]) => { const A = [x * a, y * a * .6], B = [x * b, y * b * .6]; return [line(A, B, 6), head(...B, Math.atan2(B[1] - A[1], B[0] - A[0]), .16)]; });
  const wavy = Array.from({length: 40}, (_, i) => [i / 39 * 1.8 - 1, .2 * Math.sin(i / 39 * Math.PI * 5)]), bow = [arc(0, .75, 1.25, -2.42, -.72), head(.94, -.075, .85)];
  return {
    pan: {n: ["Panoramique", "Pan"], s: bow}, tilt: {n: ["Panoramique vertical", "Tilt"], s: MV.spin(bow, -Math.PI / 2)},
    trav: {n: ["Travelling latéral", "Tracking shot"], s: [line([-1, 0], [1, 0]), head(1, 0, 0, .4)]},
    in: {n: ["Travelling avant", "Dolly in"], s: [line([-1, -.55], [.55, -.12]), line([-1, .55], [.55, .12]), head(1, 0, 0, .5)]},
    out: {n: ["Travelling arrière", "Dolly out"], s: [line([-1, -.1], [.45, -.4]), line([-1, .1], [.45, .4]), head(1, 0, 0, .75)]},
    zin: {n: ["Zoom avant", "Zoom in"], s: [rect(.36, .22), ...four(1, .52)]}, zout: {n: ["Zoom arrière", "Zoom out"], s: [rect(.36, .22), ...four(.52, 1)]},
    crane: {n: ["Grue", "Crane"], s: [[...line([-.7, .8], [-.7, 0]), ...arc(0, 0, .7, Math.PI, Math.PI * 1.5), ...line([0, -.7], [.8, -.7])], head(.8, -.7), line([-1, .8], [-.4, .8])]},
    arc: {n: ["Travelling circulaire", "Arc shot"], s: [arc(0, 0, .9, -2.9, 1.9, 40), head(-.29, .85, 3.35)]},
    follow: {n: ["Suivi", "Follow"], s: [arc(-.8, 0, .2, 0, 6.29, 20), line([-.45, 0], [-.2, 0], 4), line([-.05, 0], [.2, 0], 4), line([.35, 0], [1, 0], 6), head(1, 0)]},
    hand: {n: ["Caméra à l'épaule", "Handheld"], s: [wavy, head(1, .02, .3)]},
    whip: {n: ["Filé", "Whip pan"], s: [line([-1, 0], [1, 0]), head(1, 0, 0, .4), line([-.85, -.25], [.2, -.25]), line([-.6, .25], [.2, .25])]},
  };
})();
// lissé en courbes, prêt pour un <path>
const vPath = s => s.map(t => t.length < 3 ? "M" + t.map(p => p.map(v => v.toFixed(2)).join(" ")).join("L") : "M" + t[0].map(v => v.toFixed(2)).join(" ") + t.slice(1, -1).map((p, i) => `Q${p[0].toFixed(2)} ${p[1].toFixed(2)} ${((p[0] + t[i + 2][0]) / 2).toFixed(2)} ${((p[1] + t[i + 2][1]) / 2).toFixed(2)}`).join("") + "L" + t[t.length - 1].map(v => v.toFixed(2)).join(" ")).join("");
const vIcon = (s, w = 46, h = 28, k = 3) => { const b = MV.box(s), m = Math.min(...s.map(t => Math.min(...t.map(p => p[0])))), M = Math.max(...s.map(t => Math.max(...t.map(p => p[0])))), y = Math.min(...s.map(t => Math.min(...t.map(p => p[1])))), Y = Math.max(...s.map(t => Math.max(...t.map(p => p[1])))), z = Math.min((w - 8) / (M - m || 1), (h - 8) / (Y - y || 1)); return `<svg class="vi" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path stroke-width="${k}" d="${vPath(s.map(t => t.map(p => [w / 2 + (p[0] - b.x) * z, h / 2 + (p[1] - b.y) * z])))}"/></svg>`; };

// ------------------------------------------------------------------ banc d'essai
const MO = {open: false};
const moves = () => { try { return JSON.parse(localStorage.gyMoves) || {list: []}; } catch (_) { return {list: []}; } };
const vecOf = g => g.look === "mine" ? MV.smooth(g.s[g.typ]) : VEC[g.kind].s;   // le tracé posé : celui du catalogue, ou son propre dessin au propre
function placeMove(strokes, r) {   // r : résultat de MV.find
  const g = r.g, V = vecOf(g), T = g.s[r.i], C = MV.match(MV.cloud(T), MV.cloud(g.s[g.typ]), g.free);   // du dessin à l'exemple le plus proche, puis à l'exemple type, dont le tracé a été réglé
  return MV.pose(strokes, MV.pose(T, V, C, g.look === "mine" ? {} : g), r, {});
}
function openMoves() {
  if (MO.open || DR.open) return;
  const FULL = 8, box_ = document.createElement("div"); box_.id = "draw"; box_.className = "mvx"; const tx = (fr, en) => esc(L(fr, en));
  box_.innerHTML = `<div class="dr"><canvas class="dink"></canvas><svg class="mvv"></svg><div class="mvt"></div><div class="mvb"></div><div class="mvg" hidden></div><div class="dbar"></div></div>`;
  document.body.append(box_); MO.open = true;
  const q = s => box_.querySelector(s), root = q(".dr"), ink = q(".dink"), g2 = ink.getContext("2d"), bar = q(".dbar"), top_ = q(".mvt"), bot = q(".mvb"), grid = q(".mvg"), vv = q(".mvv");
  const ico = s => `<svg viewBox="0 0 24 24">${s}</svg>`, name = g => g.name || L(...VEC[g.kind].n);
  let D = moves(), W = 1, H = 1, R = 1, A = {x: 0, w: 1}, turned = false, mode = "test", strokes = [], cur = null, tm = 0, en = null, sel = null, last = null, bad = 0, busy = false;
  D.stats = D.stats || {ok: 0, bad: 0};

  // enregistré sur l'iPhone, avec une copie chiffrée pour le PC
  let pt = 0; function save() {
    localStorage.gyMoves = JSON.stringify(D); clearTimeout(pt);
    pt = setTimeout(async () => { try { if (ST.gh && ST.snap && ST.snap.ln) await putFile("moves", await seal({ts: Date.now(), ...D}), "tab"); } catch (_) {} }, 2500);
  }

  function layout() {
    const inset = k => parseFloat(getComputedStyle(box_).getPropertyValue("padding-" + k)) || 0, r = box_.getBoundingClientRect(); turned = r.height > r.width;
    W = turned ? r.height : r.width; H = turned ? r.width : r.height; R = Math.min(3, devicePixelRatio || 1);
    root.style.cssText = `width:${W}px;height:${H}px;--s:128px;` + (turned ? `transform:translateX(${H}px) rotate(90deg)` : "");
    const flip = !turned && (window.orientation === -90 || (screen.orientation && screen.orientation.angle === 270)), notch = turned ? inset("top") : inset(flip ? "right" : "left"); root.classList.toggle("flip", flip);
    A = {x: flip ? 128 : notch, w: W - notch - 128}; for (const e of [top_, bot, grid]) { e.style.left = A.x + "px"; e.style.width = A.w + "px"; }
    ink.width = W * R; ink.height = H * R; vv.setAttribute("viewBox", `0 0 ${W} ${H}`); paint();
  }
  const loc = e => { const r = box_.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return turned ? [y, r.width - x] : [x, y]; };
  function paint(fade) {
    g2.setTransform(R, 0, 0, R, 0, 0); g2.clearRect(0, 0, W, H); g2.fillStyle = "#fff"; g2.fillRect(A.x, 0, A.w, H); g2.lineCap = g2.lineJoin = "round"; g2.lineWidth = 3; g2.strokeStyle = fade ? "rgba(60,60,67,.22)" : "#1c1c1e";
    for (const s of strokes) { g2.beginPath(); s.forEach((p, i) => i ? g2.lineTo(...p) : g2.moveTo(...p)); g2.stroke(); }
  }
  function vector(s) {   // le tracé se dessine tout seul
    vv.innerHTML = s ? `<path pathLength="1" stroke-width="${Math.max(4, Math.min(9, MV.box(s).r * .03)).toFixed(1)}" d="${vPath(s)}"/>` : "";
  }
  const say = (t, s) => { top_.innerHTML = t ? `<b>${t}</b>${s ? `<small>${s}</small>` : ""}` : ""; };

  // ---------------------------------------------------------------- colonne de droite
  function side() {
    const cl = `<div class="drow"><button data-k="x" aria-label="${tx("Fermer", "Close")}">${ico('<path d="M6 6l12 12M18 6L6 18"/>')}</button>${mode === "test" ? "" : `<button data-k="back" aria-label="${tx("Retour", "Back")}">${ico('<path d="M10 6l-6 6 6 6M4 12h16"/>')}</button>`}</div>`;
    if (mode === "enrol") {
      const n = en.s.length, c = i => { const a = i / FULL * Math.PI * 2 - Math.PI / 2 + .09, b = (i + 1) / FULL * Math.PI * 2 - Math.PI / 2 - .09; return `<path class="${i < n ? "on" : ""}" d="M${50 + 45 * Math.cos(a)} ${50 + 45 * Math.sin(a)}A45 45 0 0 1 ${50 + 45 * Math.cos(b)} ${50 + 45 * Math.sin(b)}"/>`; };
      const T0 = en.s[0] && MV.cloud(en.s[0]), pr = en.s.map(s => { const r = MV.match(MV.cloud(s), T0, true); let v = MV.spin(s, r.a, r.m); const b = MV.box(v), k = 58 / b.r; return vPath(v.map(t => t.map(p => [50 + (p[0] - b.x) * k, 50 + (p[1] - b.y) * k]))); });
      bar.innerHTML = cl + `<div class="mvr"><svg viewBox="0 0 100 100">${Array.from({length: FULL}, (_, i) => c(i)).join("")}<g>${pr.map(d => `<path d="${d}"/>`).join("")}</g></svg><b>${n} / ${FULL}</b></div><button class="mvo" data-k="undo" ${n ? "" : "disabled"}>${tx("Refaire le dernier", "Redo last one")}</button>`;
    } else bar.innerHTML = cl + `<div class="mvl">${D.list.map(g => `<button data-g="${g.id}" class="${sel === g ? "on" : ""}">${vIcon(vecOf(g).length && g.look !== "mine" ? MV.spin(vecOf(g), g.rot || 0, g.flip) : vecOf(g), 96, 34)}<small>${esc(name(g))}</small></button>`).join("")}</div><button class="dnew" data-k="new" aria-label="${tx("Apprendre un mouvement", "Teach a move")}">${ico('<path d="M12 5v14M5 12h14"/>')}</button>`;
  }
  bar.onclick = e => {
    const b = e.target.closest("button"); if (!b) return; const k = b.dataset.k;
    if (k === "x") return close(); if (k === "back") return test(); if (k === "new") return choose();
    if (k === "undo") { en.s.pop(); clear(); ask(); return side(); }
    const g = D.list.find(g => g.id === b.dataset.g); if (g) card(g);
  };
  const clear = () => { clearTimeout(tm); strokes = []; cur = null; last = null; vector(); paint(); };

  // ---------------------------------------------------------------- 1. choisir le mouvement
  function choose() {
    mode = "choose"; sel = null; clear(); say(); bot.innerHTML = ""; side(); grid.hidden = false;
    grid.innerHTML = `<h3>${tx("Quel mouvement veux-tu m'apprendre ?", "Which move do you want to teach me?")}</h3><div>${Object.entries(VEC).map(([k, v]) => `<button data-v="${k}" class="${D.list.some(g => g.kind === k && !g.name) ? "ok" : ""}">${vIcon(v.s, 70, 38)}<small>${esc(L(...v.n))}</small></button>`).join("")}<button data-v="">${ico('<path d="M12 5v14M5 12h14"/>')}<small>${tx("Autre…", "Other…")}</small></button></div>`;
    grid.onclick = e => {
      const b = e.target.closest("[data-v]"); if (!b) return; let k = b.dataset.v, n = "";
      if (!k) { n = (prompt(L("Nom de ce mouvement", "Name of this move")) || "").trim().slice(0, 30); if (!n) return; k = "trav"; }
      const g = D.list.find(g => g.kind === k && (g.name || "") === n); if (g) return card(g); enrol(k, n);
    };
  }

  // ---------------------------------------------------------------- 2. enregistrer, comme une empreinte
  function enrol(kind, nm, old) { mode = "enrol"; grid.hidden = true; en = {kind, name: nm, s: [], old}; bad = 0; clear(); bot.innerHTML = ""; side(); ask(); }
  function ask(err) {
    const n = en.s.length, w = esc(en.name || L(...VEC[en.kind].n));
    if (err) return say(tx("Trop différent des précédents", "Too different from the others"), bad > 2 ? tx("Reviens en arrière avec « Refaire le dernier » si le premier était raté.", "Use “Redo last one” if the first one was off.") : tx("Celui-ci ne compte pas, recommence.", "That one doesn't count, try again."));
    if (!n) say(w, tx("Dessine-le comme sur tes storyboards, puis lève le doigt.", "Draw it the way you do on your boards, then lift your finger."));
    else if (n < 5) say([tx("Encore une fois", "Once more"), tx("Encore", "Again"), tx("Continue", "Keep going"), tx("Encore un", "One more")][n - 1], tx("Naturellement, sans t'appliquer.", "Naturally, no need to be neat."));
    else say([tx("Maintenant, plus petit", "Now smaller"), tx("Plus grand", "Bigger"), tx("Dans une autre direction", "In another direction")][n - 5], n === 7 ? tx("Vers le haut, par exemple. S'il ne tourne jamais, redessine-le simplement.", "Upwards, for instance. If it never turns, just draw it again.") : tx("Et à un autre endroit.", "And somewhere else."));
  }
  function sample(s) {
    if (en.s.length) { const C = MV.cloud(s), d = Math.min(...en.s.map(o => MV.match(C, MV.cloud(o), true).d)); if (d > .36) { bad++; root.classList.add("no"); setTimeout(() => root.classList.remove("no"), 420); clear(); return ask(true); } }
    bad = 0; en.s.push(s); side(); clear(); if (en.s.length < FULL) return ask();
    const g = {id: Math.random().toString(36).slice(2, 8), kind: en.kind, name: en.name, look: "std", s: en.s, ...MV.learn(en.s)}; Object.assign(g, MV.fit(VEC[g.kind].s, g.s[g.typ]));
    if (en.old) D.list[D.list.indexOf(en.old)] = Object.assign(g, {id: en.old.id, look: en.old.look}); else D.list.push(g);
    save(); card(g, true);
  }

  // ---------------------------------------------------------------- 3. régler le tracé posé à la place
  function card(g, fresh) {
    mode = "card"; sel = g; grid.hidden = true; clear(); side();
    const twin = D.list.find(o => o !== g && MV.near(MV.cloud(g.s[g.typ]), o, o.thr).i !== undefined), T = g.s[g.typ], b = MV.box(T), k = Math.min(A.w * .5, (H - 170) * 1.3) / b.r;
    strokes = T.map(t => t.map(p => [A.x + A.w / 2 + (p[0] - b.x) * k, H * .47 + (p[1] - b.y) * k])); paint(true);
    vector(MV.pose(strokes, vecOf(g), {a: 0, m: false}, g.look === "mine" ? {} : g));
    say((fresh ? tx("Appris : ", "Learned: ") : "") + esc(name(g)), twin ? L("Attention : il ressemble beaucoup à ", "Careful: it looks a lot like ") + esc(name(twin)) + "." : tx("En gris ton dessin, en orange ce qui prendra sa place.", "Your drawing in grey, what replaces it in orange."));
    bot.innerHTML = `<div class="mvs"><button data-a="std" class="${g.look === "std" ? "on" : ""}">${tx("Tracé type", "Standard")}</button><button data-a="mine" class="${g.look === "mine" ? "on" : ""}">${tx("Le mien, au propre", "Mine, cleaned up")}</button></div>
      ${g.look === "std" ? `<button data-a="next">${tx("Autre tracé", "Next shape")}</button><button data-a="rot" aria-label="${tx("Tourner", "Rotate")}">${ico('<path d="M20 12a8 8 0 1 1-3-6.200"/><path d="M20 3v5h-5"/>')}</button><button data-a="flip" aria-label="${tx("Miroir", "Mirror")}">${ico('<path d="M12 3v18M8 7L3 17h5zM16 7l5 10h-5z"/>')}</button>` : ""}
      <button data-a="free">${g.free ? tx("Tous les sens", "Any direction") : tx("Un seul sens", "One direction")}</button><button data-a="del" aria-label="${tx("Supprimer", "Delete")}">${ico('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>')}</button><button data-a="redo">${tx("Refaire", "Redo")}</button><button data-a="ok" class="pri">${tx("Essayer", "Try it")}</button>`;
    bot.onclick = e => {
      const a = (e.target.closest("[data-a]") || {dataset: {}}).dataset.a; if (!a) return;
      if (a === "ok") return test(); if (a === "redo") return enrol(g.kind, g.name, g);
      if (a === "del") { const b = e.target.closest("button"); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = L("Supprimer ?", "Delete?"); return; } D.list = D.list.filter(o => o !== g); save(); return test(); }
      if (a === "std" || a === "mine") g.look = a; if (a === "rot") g.rot = ((g.rot || 0) + Math.PI / 4) % (2 * Math.PI); if (a === "flip") g.flip = !g.flip;
      if (a === "next") { const K = Object.keys(VEC), n = name(g); if (!g.name) g.name = n; g.kind = K[(K.indexOf(g.kind) + 1) % K.length]; Object.assign(g, MV.fit(VEC[g.kind].s, g.s[g.typ])); if (L(...VEC[g.kind].n) === g.name) g.name = ""; }
      if (a === "free") Object.assign(g, MV.learn(g.s, !g.free));
      save(); card(g);
    };
  }

  // ---------------------------------------------------------------- 4. essayer
  function tally() { const {ok, bad: b} = D.stats, n = ok + b; return n ? `${L("Juste", "Right")} : ${ok} / ${n}` : ""; }
  function test() {
    mode = "test"; sel = null; en = null; grid.hidden = true; clear(); side(); bot.innerHTML = "";
    if (!D.list.length) { say(tx("Apprends-moi tes mouvements de caméra", "Teach me your camera moves"), tx("Tu les dessines 8 fois, je les reconnais ensuite tout seul.", "Draw each one 8 times, then I recognise it by myself.")); bot.innerHTML = `<button class="pri" data-a="go">${tx("Commencer", "Start")}</button>`; bot.onclick = choose; }
    else say(tx("Dessine un mouvement, ou n'importe quoi d'autre", "Draw a move, or anything else"), tally());
  }
  function score(good) { if (!last || last.done) return; last.done = true; D.stats[good ? "ok" : "bad"]++; save(); }
  function guess(s) {
    const t0 = performance.now(), r = MV.find(s, D.list); last = {s, r, ms: Math.round(performance.now() - t0)};
    if (r.g) { paint(true); vector(placeMove(s, r)); say(`${esc(name(r.g))} <i>${Math.round(r.sure * 100)} %</i>`, r.or ? L("ou peut-être ", "or maybe ") + esc(name(r.or)) : tally()); }
    else say(tx("Un simple dessin", "Just a drawing"), r.close ? L("Presque ", "Almost ") + esc(name(r.close)) : tx("Aucun mouvement reconnu : il resterait tel quel.", "No move recognised: it would stay as is."));
    bot.innerHTML = `<button data-a="no">${r.g ? tx("Ce n'est pas ça", "That's not it") : tx("C'était un mouvement", "It was a move")}</button><button class="pri" data-a="yes">${tx("Juste", "Right")}</button>`;
    bot.onclick = e => { const a = (e.target.closest("[data-a]") || {dataset: {}}).dataset.a; if (a === "yes") { score(true); test(); } else if (a === "no") fix(); };
  }
  function fix() {   // la bonne réponse devient un exemple de plus
    const {s, r} = last, l = D.list.filter(g => g !== r.g); if (!l.length && r.g) return right("");
    function right(id) {
      score(false); if (r.g) { r.g.cap = Math.min(r.g.cap || 1, Math.max(.1, r.d * .95)); r.g.thr = Math.min(r.g.thr, r.g.cap); }
      const g = D.list.find(g => g.id === id); if (g) { if (g.s.length > 13) g.s.splice(FULL, 1); const o = g.s[g.typ]; g.s = [...g.s, s]; const n = MV.learn(g.s, g.free); g.thr = Math.min(g.cap || 1, g.thr * 1.1, Math.max(n.thr, g.thr)); g.typ = g.s.indexOf(o); }
      save(); test();
    }
    say(tx("C'était quoi ?", "What was it?"), tx("Je retiens ta réponse.", "I'll remember your answer."));
    bot.innerHTML = l.map(g => `<button data-i="${g.id}">${esc(name(g))}</button>`).join("") + (r.g ? `<button data-i="">${tx("Un simple dessin", "Just a drawing")}</button>` : "");
    bot.onclick = e => { const b = e.target.closest("[data-i]"); if (b) right(b.dataset.i); };
  }

  // ---------------------------------------------------------------- le doigt
  let pid = null;
  ink.addEventListener("pointerdown", e => {
    e.preventDefault(); if (pid !== null || busy || !(mode === "enrol" || mode === "test" && D.list.length)) return; const p = loc(e); if (p[0] < A.x || p[0] > A.x + A.w) return;
    if (last) { score(true); clear(); } clearTimeout(tm); if (!strokes.length) { bot.innerHTML = ""; if (mode === "test") say(); }
    pid = e.pointerId; try { ink.setPointerCapture(pid); } catch (_) {} cur = [p]; strokes.push(cur); paint();
  });
  ink.addEventListener("pointermove", e => { if (e.pointerId !== pid || !cur) return; const p = loc(e), o = cur[cur.length - 1]; if (Math.hypot(p[0] - o[0], p[1] - o[1]) < 2) return; cur.push(p); paint(); });
  for (const t of ["pointerup", "pointercancel"]) ink.addEventListener(t, e => {
    if (e.pointerId !== pid) return; pid = null; cur = null; clearTimeout(tm); tm = setTimeout(() => {
      const s = strokes.filter(t => t.length > 1).map(t => t.map(p => [+p[0].toFixed(1), +p[1].toFixed(1)])); if (!s.length || MV.box(s).r < 24) { clear(); return mode === "enrol" ? ask() : test(); }
      if (mode === "enrol") sample(s); else if (mode === "test") guess(s);
    }, 750);
  });

  const ro = new ResizeObserver(layout); ro.observe(box_); addEventListener("orientationchange", layout);
  function close() { clearTimeout(tm); ro.disconnect(); removeEventListener("orientationchange", layout); box_.remove(); MO.open = false; }
  MO.state = () => ({mode, n: en && en.s.length, bad, list: D.list.map(g => ({name: name(g), free: g.free, thr: +g.thr.toFixed(3), n: g.s.length, look: g.look})), last: last && {g: last.r.g && name(last.r.g), sure: last.r.sure, d: last.r.d, ms: last.ms}, stats: D.stats, top: top_.innerText, bot: bot.innerText});
  layout(); test();
}
