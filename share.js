// Partager : tes stats en blanc sur fond transparent, à coller dans une story (comme Strava), ou posées sur une photo.
// Rien des autres joueurs ; le nom du projet seulement si on le demande.
const SH = {i: 0, name: false, photo: null, pos: .72, list: [], blobs: [], out: null};
const SH_FONT = `-apple-system,"SF Pro Display",system-ui,"Segoe UI",sans-serif`;
const SH_K = 1.25;
const shInt = n => Math.round(n).toLocaleString(EN() ? "en" : "fr");

// icônes au trait (grille de 24) : elles remplacent les titres
const SH_IC = {
  page: "M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM14 3v5h5M9 13h6M9 17h4",
  pen: "M4 20l1.200-4.800L16 4.400a1.900 1.900 0 0 1 2.700 0l.900.900a1.900 1.900 0 0 1 0 2.700L8.800 18.800zM13.500 7l3.500 3.500",
  clock: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7.500V12l3 2",
  bolt: "M13 3L5 13.500h6L10 21l9-11h-6.500z",
  check: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM8 12.300l2.800 2.800L16 9.500",
  list: "M9 6h11M9 12h11M9 18h11M4.500 6h.010M4.500 12h.010M4.500 18h.010",
  up: "M3 17l6-6 4 4 8-8M15 7h6v6", down: "M3 7l6 6 4-4 8 8M15 17h6v-6",
  flame: "M12 3c.500 3.500 5.500 5.500 5.500 11a5.500 5.500 0 0 1-11 0c0-2.200 1.200-3.700 2.300-4.700c.200 1.600.900 2.400 1.700 2.700C10 9 10.500 5.500 12 3z",
};

// les modèles qui ont quelque chose à montrer aujourd'hui : {k, name, hero: [icône, valeur], row: [[icône, valeur]], line: [cours], dots: [0|1]}
function shModels() {
  const s = view(), sh = s.sh && s.sh.d === s.day ? s.sh : {}, per = olPer(s), out = [], B = !s.est && s.bourse;
  if (s.done > 0.05) out.push({k: "day", name: s.proj, hero: per ? ["list", mn(s.done * per)] : ["page", fp(s.done)],
    row: [...(sh.w && !per ? [["pen", shInt(sh.w)]] : []), ...(s.mins ? [["clock", mn(s.mins)]] : [])], line: sh.c, base: 0});
  if (sh.sp) out.push({k: "sprint", name: sh.sp[4], hero: ["page", fp(sh.sp[0])], row: [["bolt", mn(sh.sp[1])], ...(sh.sp[2] ? [["check", ""]] : [])]});
  if (B && B.px != null && B.o) out.push({k: "bourse", hero: [B.c >= B.o ? "up" : "down", dpc(B.c, B.o)], line: (B.cs || []).slice(-30)});
  if (s.streak > 1) out.push({k: "streak", hero: ["flame", String(s.streak)], dots: (s.w7 || []).map(x => x[2])});
  if (sh.sp && Date.now() / 1000 - sh.sp[3] < 2 * 3600) out.sort((a, b) => (b.k === "sprint") - (a.k === "sprint"));   // on sort d'un sprint : il passe devant
  return out;
}

// une image serrée autour du contenu : une icône, un grand chiffre, le reste en petit
function shDraw(m) {
  const W = 760, c = document.createElement("canvas"), g = c.getContext("2d"), name = SH.name && m.name;
  const row = m.row || [], rowH = row.length ? 92 : 0, lineH = m.line && m.line.length > 1 ? 190 : 0, dotH = m.dots && m.dots.length ? 74 : 0;
  c.width = W; c.height = 314 + (name ? 62 : 0) + rowH + lineH + dotH + 84;
  g.fillStyle = g.strokeStyle = "#fff"; g.textBaseline = "alphabetic"; g.lineCap = g.lineJoin = "round";
  g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 16; g.shadowOffsetY = 1;   // reste lisible sur une photo claire
  const font = (w, px) => { g.font = `${w} ${px}px ${SH_FONT}`; };
  const icon = (k, x, y, px, lw) => { g.save(); g.translate(x, y); g.scale(px / 24, px / 24); g.lineWidth = lw * 24 / px; g.stroke(new Path2D(SH_IC[k])); g.restore(); };
  let y = 30;
  g.textAlign = "center";
  if (name) { let px = 32; do font(500, px--); while (g.measureText(m.name).width > W - 60 && px > 18); g.fillText(m.name, W / 2, y + 28); y += 62; }
  icon(m.hero[0], W / 2 - 31, y, 62, 4.5);
  let px = 176; do font(600, px -= 4); while (g.measureText(m.hero[1]).width > W - 80 && px > 60);
  g.fillText(m.hero[1], W / 2, y + 88 + 132); y += 284;
  if (rowH) {   // icône + valeur, côte à côte
    font(500, 46); const I = 42, G = 14, S = 54, ws = row.map(([, v]) => I + (v ? G + g.measureText(v).width : 0));
    let x = (W - ws.reduce((p, q) => p + q, 0) - S * (row.length - 1)) / 2; g.textAlign = "left";
    row.forEach(([k, v], i) => { icon(k, x, y + 5, I, 3.6); if (v) g.fillText(v, x + I + G, y + 42); x += ws[i] + S; }); y += rowH;
  }
  if (lineH) {
    const L0 = m.line, lo = m.base ?? Math.min(...L0), hi = Math.max(...L0), x0 = 150, w = W - 300, h = 116, n = L0.length - 1;
    const X = i => x0 + w * i / n, Y = v => y + 18 + h * (1 - (v - lo) / (hi - lo || 1));
    const D = L0.slice(1).map((v, i) => v - L0[i]), T = L0.map((_, i) => i === 0 ? D[0] : i === n ? D[n - 1] : D[i - 1] * D[i] <= 0 ? 0 : 2 * D[i - 1] * D[i] / (D[i - 1] + D[i]));
    const f = g.createLinearGradient(x0, 0, x0 + w, 0); f.addColorStop(0, "rgba(255,255,255,.25)"); f.addColorStop(.6, "#fff");
    g.strokeStyle = f; g.lineWidth = 5; g.beginPath(); g.moveTo(X(0), Y(L0[0]));
    for (let i = 1; i <= n; i++) { const e = w / n / 3; g.bezierCurveTo(X(i - 1) + e, Y(L0[i - 1] + T[i - 1] / 3), X(i) - e, Y(L0[i] - T[i] / 3), X(i), Y(L0[i])); }   // ronde, passe par chaque point sans dépasser
    g.stroke(); g.strokeStyle = "#fff"; g.beginPath(); g.arc(X(n), Y(L0[n]), 9, 0, 7); g.fill(); y += lineH;
  }
  if (dotH) { const n = m.dots.length, st = 40; m.dots.forEach((d, i) => { g.lineWidth = 3; g.beginPath(); g.arc(W / 2 + (i - (n - 1) / 2) * st, y + 18, d ? 9.5 : 8, 0, 7); d ? g.fill() : g.stroke(); }); y += dotH; }
  // anneau du logo + nom, en petit
  g.globalAlpha = .85; g.textAlign = "left"; font(600, 26); const tw = g.measureText("Gyoshido").width, lx = (W - tw - 36) / 2, cy = y + 32;
  g.lineWidth = 5; g.beginPath(); g.arc(lx + 12, cy, 10, -Math.PI / 2, Math.PI); g.stroke(); g.fillText("Gyoshido", lx + 36, cy + 9);
  return c;
}
const shBlob = (c, t = "image/png", q) => new Promise(r => c.toBlob(r, t, q));

function shareOpen() {
  Object.assign(SH, {i: 0, name: false, photo: null, pos: .72, out: null, list: shModels()});
  if (SH.list.length) shSheet();
}
function shSheet() {
  SH.photo = null;
  sheet(`<div class="shr" id="shr">${SH.list.map(() => `<div><img alt=""></div>`).join("")}</div>
    <div class="shd" id="shd">${SH.list.length > 1 ? SH.list.map(() => "<i></i>").join("") : ""}</div>
    <button class="shn" id="shn" onclick="SH.name=!SH.name;shRefresh()"></button>
    <button class="opt pri" id="shc" onclick="shCopy()">${L("Copier", "Copy")}</button>
    <label class="opt">${L("Sur une photo", "On a photo")}<input type="file" accept="image/*" hidden onchange="shPhoto(this)"></label>
    <div class="shm" id="shm"></div>`);
  const r = $("#shr"); r.scrollLeft = SH.i * r.clientWidth;
  r.onscroll = () => { const i = Math.max(0, Math.min(SH.list.length - 1, Math.round(r.scrollLeft / r.clientWidth))); if (i !== SH.i) { SH.i = i; shDots(); } };
  shRefresh();
}
function shDots() {
  document.querySelectorAll("#shd i").forEach((e, i) => e.classList.toggle("on", i === SH.i));
  const b = $("#shn"); b.style.visibility = SH.list[SH.i].name ? "" : "hidden"; b.textContent = SH.name ? L("Masquer le projet", "Hide project") : L("Afficher le projet", "Show project");
  $("#shm").textContent = "";
}
function shRefresh() {
  shDots();
  const im = document.querySelectorAll("#shr img"), cs = SH.list.map(shDraw);
  cs.forEach((c, i) => im[i].src = c.toDataURL());
  SH.blobs = cs.map(c => shBlob(c));   // prêtes avant le doigt : Safari refuse une copie trop tardive
}
async function shCopy() {
  try { await navigator.clipboard.write([new ClipboardItem({"image/png": SH.blobs[SH.i]})]); $("#shm").textContent = L("Copié. Colle l'image dans ta story.", "Copied. Paste it into your story."); }
  catch (_) { $("#shm").textContent = L("Copie refusée : garde le doigt sur l'image, puis « Copier ».", "Copy refused: press and hold the image, then “Copy”."); }
}

// ---- photo au format story, stats posées dessus (le doigt les monte ou les descend)
async function shPhoto(inp) {
  const f = inp.files && inp.files[0]; if (!f) return;
  const im = new Image(), u = URL.createObjectURL(f);
  try { im.src = u; await im.decode(); } catch (_) { URL.revokeObjectURL(u); $("#shm").textContent = L("Photo illisible.", "Can't read this photo."); return; }
  const c = document.createElement("canvas"), g = c.getContext("2d"), k = Math.max(1080 / im.naturalWidth, 1920 / im.naturalHeight); c.width = 1080; c.height = 1920;
  g.imageSmoothingQuality = "high"; g.drawImage(im, (1080 - im.naturalWidth * k) / 2, (1920 - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
  URL.revokeObjectURL(u); SH.photo = c; SH.stick = shDraw(SH.list[SH.i]);   // agrandies d'un quart (SH_K) sur la photo
  sheet(`<canvas class="shp" id="shp" width="1080" height="1920"></canvas><button class="opt pri" onclick="shSend()">${L("Partager", "Share")}</button>
    <button class="opt" onclick="shSheet()">${L("Retour", "Back")}</button><div class="shm" id="shm"></div>`);
  const p = $("#shp"); let y0 = null, a = 0;
  p.onpointerdown = e => { y0 = e.clientY; a = SH.pos; p.setPointerCapture(e.pointerId); };
  p.onpointermove = e => { if (y0 == null) return; SH.pos = Math.max(0, Math.min(1, a + (e.clientY - y0) / p.clientHeight * 1920 / (1920 - SH.stick.height * SH_K - 240))); shPaint(); };
  p.onpointerup = p.onpointercancel = () => { y0 = null; shReady(); };
  shPaint(); shReady();
}
function shPaint() {
  const p = $("#shp"), g = p.getContext("2d"), s = SH.stick;
  g.drawImage(SH.photo, 0, 0); g.drawImage(s, (1080 - s.width * SH_K) / 2, 120 + SH.pos * (1920 - s.height * SH_K - 240), s.width * SH_K, s.height * SH_K);
}
function shReady() { SH.out = shBlob($("#shp"), "image/jpeg", .93); }
async function shSend() {
  const f = new File([await SH.out], "gyoshido.jpg", {type: "image/jpeg"});
  try {
    if (navigator.canShare && navigator.canShare({files: [f]})) return await navigator.share({files: [f]});
    const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
  } catch (e) { if (e.name !== "AbortError") $("#shm").textContent = L("Partage impossible.", "Couldn't share."); }
}
