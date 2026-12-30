// Partager : tes stats en blanc sur fond transparent, à coller dans une story (comme Strava), ou posées sur une photo.
// Rien des autres joueurs ; le nom du projet seulement si on le demande.
const SH = {i: 0, name: false, photo: null, pos: .72, list: [], blobs: [], out: null};
const SH_FONT = `-apple-system,"SF Pro Display",system-ui,"Segoe UI",sans-serif`;
const SH_K = 1.25;
const shInt = n => Math.round(n).toLocaleString(EN() ? "en" : "fr");

// les modèles qui ont quelque chose à montrer aujourd'hui : {k, name, rows: [[titre, valeur]], line: [cours], dots: [0|1]}
function shModels() {
  const s = view(), sh = s.sh && s.sh.d === s.day ? s.sh : {}, per = olPer(s), out = [], B = !s.est && s.bourse;
  if (s.done > 0.05) out.push({k: "day", name: s.proj, rows: [
    per ? ["Outline", mn(s.done * per)] : [L("Pages", "Pages"), fp(s.done)],
    ...(sh.w && !per ? [[L("Mots", "Words"), shInt(sh.w)]] : []), ...(s.mins ? [[L("Temps", "Time"), mn(s.mins)]] : [])], line: sh.c, base: 0});
  if (sh.sp) out.push({k: "sprint", name: sh.sp[4], rows: [[L("Sprint", "Sprint"), fp(sh.sp[0]) + " p"], [L("Temps", "Time"), mn(sh.sp[1])],
    ...(sh.sp[2] ? [[L("Objectif", "Goal"), L("Atteint", "Reached")]] : [])]});
  if (B && B.px != null && B.o) out.push({k: "bourse", rows: [[B.tk, dpc(B.c, B.o)]], line: (B.cs || []).slice(-30)});
  if (s.streak > 1) out.push({k: "streak", rows: [[L("Série", "Streak"), `${s.streak} ${L("jours", "days")}`]], dots: (s.w7 || []).map(x => x[2])});
  if (sh.sp && Date.now() / 1000 - sh.sp[3] < 2 * 3600) out.sort((a, b) => (b.k === "sprint") - (a.k === "sprint"));   // on sort d'un sprint : il passe devant
  return out;
}

// une image serrée autour du contenu : 1 = 1080 px de large pour la story
function shDraw(m) {
  const W = 760, c = document.createElement("canvas"), g = c.getContext("2d"), name = SH.name && m.name;
  const rowH = 172, lineH = m.line && m.line.length > 1 ? 210 : 0, dotH = m.dots && m.dots.length ? 90 : 0;
  c.width = W; c.height = 40 + (name ? 66 : 0) + m.rows.length * rowH + lineH + dotH + 96;
  g.fillStyle = g.strokeStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineCap = g.lineJoin = "round";
  g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 14; g.shadowOffsetY = 1;   // reste lisible sur une photo claire
  const text = (t, y, w, px) => { do { g.font = `${w} ${px}px ${SH_FONT}`; px -= 2; } while (g.measureText(t).width > W - 48 && px > 20); g.fillText(t, W / 2, y); };
  let y = 40;
  if (name) { text(m.name, y + 30, 600, 34); y += 66; }
  for (const [k, v] of m.rows) { text(k, y + 32, 600, 32); text(v, y + 122, 700, 94); y += rowH; }
  if (lineH) {
    const L0 = m.line, lo = m.base ?? Math.min(...L0), hi = Math.max(...L0), x0 = 130, w = W - 260, h = 130, n = L0.length - 1;
    const X = i => x0 + w * i / n, Y = v => y + 14 + h * (1 - (v - lo) / (hi - lo || 1));
    g.lineWidth = 9; g.beginPath(); g.moveTo(X(0), Y(L0[0]));
    const D = L0.slice(1).map((v, i) => v - L0[i]), T = L0.map((_, i) => i === 0 ? D[0] : i === n ? D[n - 1] : D[i - 1] * D[i] <= 0 ? 0 : 2 * D[i - 1] * D[i] / (D[i - 1] + D[i]));
    for (let i = 1; i <= n; i++) { const e = w / n / 3; g.bezierCurveTo(X(i - 1) + e, Y(L0[i - 1] + T[i - 1] / 3), X(i) - e, Y(L0[i] - T[i] / 3), X(i), Y(L0[i])); }   // ronde, passe par chaque point sans dépasser
    g.stroke(); y += lineH;
  }
  if (dotH) { const n = m.dots.length, st = 52; m.dots.forEach((d, i) => { g.lineWidth = 5; g.beginPath(); g.arc(W / 2 + (i - (n - 1) / 2) * st, y + 22, d ? 16.5 : 14, 0, 7); d ? g.fill() : g.stroke(); }); y += dotH; }
  // anneau du logo + nom, en petit
  g.font = `700 32px ${SH_FONT}`; const tw = g.measureText("Gyoshido").width, lx = (W - tw - 48) / 2, cy = y + 40;
  g.lineWidth = 7; g.beginPath(); g.arc(lx + 16, cy, 13, -Math.PI / 2, Math.PI); g.stroke();
  g.textAlign = "left"; g.fillText("Gyoshido", lx + 48, cy + 11);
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
