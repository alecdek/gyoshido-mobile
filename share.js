// Partager : tes stats en blanc sur fond transparent, à enregistrer puis poser dans une story (comme Strava), ou posées sur une photo.
// Rien des autres joueurs ; le nom du projet seulement si on le demande.
const SH = {i: 0, name: false, photo: null, pos: .72, list: [], files: [], out: null};
const SH_FONT = `Outfit,-apple-system,system-ui,sans-serif`;   // fonts/outfit.woff2 (licence OFL)
const SH_K = 1.25;
const shInt = n => Math.round(n).toLocaleString(EN() ? "en" : "fr").replace(/\s/g, "\u00a0");

// icônes pleines, à droite du chiffre et exactement à sa hauteur : [largeur, hauteur, tracé]
const SH_IC = {
  page: [15.2, 20, "M2 0h6.500v5.200A1.500 1.500 0 0 0 10 6.700h5.200V18a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2zM10.300 .300l4.600 4.600h-4.600z"],
  flame: [14, 19.5, "M7.500 0c.400 4 6.500 6.300 6.500 12.500a7 7 0 0 1-14 0c0-2.900 1.500-4.900 3-6.200c.200 1.900 1 2.900 2 3.300C4.500 6.500 5 3 7.500 0z"],
  up: [22, 20, "M9.700 .800a1.500 1.500 0 0 1 2.600 0l9.400 16.900a1.500 1.500 0 0 1-1.300 2.300H1.600a1.500 1.500 0 0 1-1.300-2.300z"],
  down: [22, 20, "M9.700 19.200a1.500 1.500 0 0 0 2.600 0l9.400-16.900A1.500 1.500 0 0 0 20.400 0H1.600A1.500 1.500 0 0 0 .300 2.300z"],
};

// les modèles qui ont quelque chose à montrer aujourd'hui : {k, name, hero: [valeur, icône], text: [lignes], line: [cours], dots: [0|1]}
function shModels() {
  const s = view(), sh = s.sh && s.sh.d === s.day ? s.sh : {}, per = olPer(s), out = [], B = !s.est && s.bourse;
  if (s.done > 0.05) out.push({k: "day", name: s.proj, hero: per ? [mn(s.done * per)] : [fp(s.done), "page"],
    text: per ? [L("d'outline", "of outlining")] : [...(sh.w ? [`${shInt(sh.w)} ${L("mot", "word")}${sh.w > 1 ? "s" : ""}`] : []), ...(s.mins ? [mn(s.mins)] : [])], line: sh.c, base: 0});
  if (sh.sp) out.push({k: "sprint", name: sh.sp[4], hero: [fp(sh.sp[0]), "page"], text: [mn(sh.sp[1]), ...(sh.sp[2] ? [L("Objectif atteint", "Goal reached")] : [])]});
  if (B && B.px != null && B.o) out.push({k: "bourse", hero: [dpc(B.c, B.o), B.c >= B.o ? "up" : "down"], line: (B.cs || []).slice(-30)});
  if (s.streak > 1) out.push({k: "streak", hero: [String(s.streak), "flame"], text: [L("jours d'affilée", "days in a row")], dots: (s.w7 || []).map(x => x[2])});
  if (sh.sp && Date.now() / 1000 - sh.sp[3] < 2 * 3600) out.sort((a, b) => (b.k === "sprint") - (a.k === "sprint"));   // on sort d'un sprint : il passe devant
  return out;
}

// une image serrée autour du contenu, tout centré : un grand chiffre et son icône, le reste en petit
function shDraw(m) {
  const W = 760, c = document.createElement("canvas"), g = c.getContext("2d"), name = SH.name && m.name;
  const text = m.text || [], textH = text.length ? 36 + text.length * 62 : 0, lineH = m.line && m.line.length > 1 ? 206 : 0, dotH = m.dots && m.dots.length ? 80 : 0, foot = lineH ? 84 : 106;
  c.width = W; c.height = 30 + (name ? 76 : 0) + 190 + textH + lineH + dotH + foot;
  g.fillStyle = g.strokeStyle = "#fff"; g.textBaseline = "alphabetic"; g.lineCap = g.lineJoin = "round"; g.textAlign = "center";
  g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 16; g.shadowOffsetY = 1;   // reste lisible sur une photo claire
  const font = px => { g.font = `500 ${px}px ${SH_FONT}`; };
  let y = 30;
  if (name) { let px = 37; do font(--px); while (g.measureText(m.name).width > W - 60 && px > 18); g.fillText(m.name, W / 2, y + 34); y += 76; }
  const [val, ic] = m.hero, I = ic && SH_IC[ic]; let px = 244, w, cap, iw;
  do { font(px -= 4); w = g.measureText(val).width; cap = g.measureText("14").actualBoundingBoxAscent; iw = I ? cap * (.24 + I[0] / I[1]) : 0; } while (w + iw > W - 70 && px > 60);
  const x0 = (W - w - iw) / 2, by = y + 170;   // ligne de base du chiffre = bas de l'icône
  g.textAlign = "left"; g.fillText(val, x0, by); g.textAlign = "center";
  if (I) { g.save(); g.translate(x0 + w + cap * .24, by - cap); g.scale(cap / I[1], cap / I[1]); g.fill(new Path2D(I[2])); g.restore(); }
  y += 190;
  if (textH) { y += 36; font(50); for (const t of text) { g.fillText(t, W / 2, y + 46); y += 62; } }
  if (lineH) {   // du violet au bleu, comme le logo
    const L0 = m.line, lo = m.base ?? Math.min(...L0), hi = Math.max(...L0), xa = 150, w = W - 300, h = 118, n = L0.length - 1;
    const X = i => xa + w * i / n, Y = v => y + 38 + h * (1 - (v - lo) / (hi - lo || 1));
    const D = L0.slice(1).map((v, i) => v - L0[i]), T = L0.map((_, i) => i === 0 ? D[0] : i === n ? D[n - 1] : D[i - 1] * D[i] <= 0 ? 0 : 2 * D[i - 1] * D[i] / (D[i - 1] + D[i]));
    const f = g.createLinearGradient(xa, 0, xa + w, 0); f.addColorStop(0, "#BF5AF2"); f.addColorStop(.45, "#5E7BFF"); f.addColorStop(1, GYO_COL);
    g.save(); g.strokeStyle = f; g.lineWidth = 10; g.beginPath(); g.moveTo(X(0), Y(L0[0]));
    for (let i = 1; i <= n; i++) { const e = w / n / 3; g.bezierCurveTo(X(i - 1) + e, Y(L0[i - 1] + T[i - 1] / 3), X(i) - e, Y(L0[i] - T[i] / 3), X(i), Y(L0[i])); }   // ronde, passe par chaque point sans dépasser
    g.stroke(); g.shadowColor = "transparent"; g.fillStyle = GYO_COL; g.beginPath(); g.arc(X(n), Y(L0[n]), 13, 0, 7); g.fill(); g.restore(); y += lineH;
  }
  if (dotH) { const n = m.dots.length, st = 44; m.dots.forEach((d, i) => { g.lineWidth = 3; g.beginPath(); g.arc(W / 2 + (i - (n - 1) / 2) * st, y + 40, d ? 12 : 10.5, 0, 7); d ? g.fill() : g.stroke(); }); y += dotH; }
  // anneau du logo + nom, en petit
  g.textAlign = "left"; font(34); const tw = g.measureText("Gyoshido").width, lx = (W - tw - 42) / 2, cy = y + foot - 42;
  g.lineWidth = 6; g.beginPath(); g.arc(lx + 14, cy, 12, -Math.PI / 2, Math.PI); g.stroke(); g.fillText("Gyoshido", lx + 42, cy + 12);
  return c;
}
const shBlob = (c, t = "image/png", q) => new Promise(r => c.toBlob(r, t, q));

async function shareOpen() {
  try { await document.fonts.load(`500 60px Outfit`); } catch (_) {}   // sinon le premier dessin sortirait dans une autre police
  Object.assign(SH, {i: 0, name: false, photo: null, pos: .72, out: null, list: shModels()});
  if (SH.list.length) shSheet();
}
function shSheet() {
  SH.photo = null;
  sheet(`<div class="shr" id="shr">${SH.list.map(() => `<div><img alt=""></div>`).join("")}</div>
    <div class="shd" id="shd">${SH.list.length > 1 ? SH.list.map(() => "<i></i>").join("") : ""}</div>
    <button class="shn" id="shn" onclick="SH.name=!SH.name;shRefresh()"></button>
    <button class="opt pri" id="shc" onclick="shSave()">${L("Télécharger", "Download")}</button>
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
  const now = SH.files = cs.map(() => null);   // prêtes avant le doigt : Safari refuse un partage trop tardif
  cs.forEach(async (c, i) => { now[i] = new File([await shBlob(c)], `gyoshido-${SH.list[i].k}.png`, {type: "image/png"}); });
}
// PNG transparent : sur iPhone, la feuille de partage propose « Enregistrer l'image » (dans Photos) ; ailleurs, simple téléchargement
function shSave() {
  const f = SH.files[SH.i];
  if (!f) return setTimeout(shSave, 80);
  return shGive(f, L("Touche « Enregistrer l'image » pour la mettre dans Photos.", "Tap “Save Image” to add it to Photos."));
}
async function shGive(f, hint = "") {
  const say = t => { const m = $("#shm"); if (m) m.textContent = t; };
  try {
    if (isIOS && navigator.canShare && navigator.canShare({files: [f]})) { say(hint); await navigator.share({files: [f]}); return say(""); }
    const a = document.createElement("a"), u = URL.createObjectURL(f); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10e3);
  } catch (e) { say(e.name === "AbortError" ? "" : $("#shp") ? L("Partage impossible.", "Couldn't share.") : L("Garde le doigt sur l'image, puis « Enregistrer dans Photos ».", "Press and hold the image, then tap “Save to Photos”.")); }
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
async function shSend() { shGive(new File([await SH.out], "gyoshido.jpg", {type: "image/jpeg"})); }
