// Gyoshido sur iPhone : installation, liaison avec le PC, tableau de bord (Aujourd'hui · Bourse · Fil).
const $ = s => document.querySelector(s);
const app = $("#app"), nav = $("#nav");
const B32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // même alphabet que mobile.py (sans I, O, 0, 1)
let ST = {log: []}, TAB = sessionStorage.gyTab || "today";
const EN = () => (ST.snap && ST.snap.lang ? ST.snap.lang === "en" : !/^fr/i.test(navigator.language || "fr"));
const L = (fr, en) => EN() ? en : fr;
const fp = (x, d = 1) => { const v = Math.round((+x || 0) * 10 ** d) / 10 ** d; return EN() ? String(v) : String(v).replace(".", ","); };
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const standalone = () => navigator.standalone || matchMedia("(display-mode: standalone)").matches;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

const LOGO = `<svg viewBox="0 0 132 132" aria-hidden="true"><defs><linearGradient id="lg" gradientUnits="userSpaceOnUse" x1="118" y1="14" x2="14" y2="118">
  <stop offset="0" stop-color="#0A84FF"/><stop offset=".55" stop-color="#5E7BFF"/><stop offset="1" stop-color="#BF5AF2"/></linearGradient></defs>
  <circle cx="66" cy="66" r="48" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="16"/>
  <path d="M66 18 A48 48 0 1 1 18 66" fill="none" stroke="url(#lg)" stroke-width="16" stroke-linecap="round"/></svg>`;

// notes de crédit, comme sur le PC : [note, dette en dessous de laquelle on l'a, taux par nuit]
const RATINGS = [["AAA", 0.001, .05], ["AA", 2, .05], ["A", 5, .07], ["BBB", 8, .09], ["BB", 12, .11], ["B", 15, .13], ["CCC", Infinity, .15]];
const RATING_COL = {AAA: "#A6FF00", AA: "#A6FF00", A: "#c6f432", BBB: "#ffd60a", BB: "#ff9f0a", B: "#ff6b3d", CCC: "#FA114F"};
const rateIdx = owed => RATINGS.findIndex(r => owed < r[1]);
// mode difficile (core.hard sur le PC) : note et taux qui grimpe ; sinon 5 %, sans note. Vieux PC sans ce réglage : tout difficile
const isHard = s => !s || !s.hd || !!s.hd[0];
const rateOf = (s, owed) => isHard(s) ? RATINGS[Math.max(0, rateIdx(owed))][2] : .05;
const rateTxt = (s, owed) => { const n = RATINGS[Math.max(0, rateIdx(owed))][0], p = Math.round(rateOf(s, owed) * 100);
  return isHard(s) ? L(`En ${n}, elle prend ${p} % chaque nuit.`, `At ${n}, it grows ${p}% a night.`) : L(`Elle prend ${p} % chaque nuit.`, `It grows ${p}% a night.`); };
// phase Outline (projet en cours sur le PC) : l'objectif du jour se lit en minutes de travail ; le PC envoie le score du
// jour (pages + outline), converti ici : objectif de minutes ÷ objectif de pages du jour
const olPer = s => s && s.ol && s.base > 0 ? s.ol.mg / s.base : 0;
const mn = m => { m = Math.round(m); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0"); };
const GYO_COL = "#0A84FF";
const pc = v => { const x = Math.round(v - 100); return (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x) + " %"; };
const dpc = (c, o) => { const x = Math.round((c / o - 1) * 1000) / 10; return (x > 0 ? "+" : x < 0 ? "−" : "") + fp(Math.abs(x)) + " %"; };
const sh = d => new Date(d + "T12:00").toLocaleDateString(EN() ? "en" : "fr", {day: "numeric", month: "short"});
const addDays = (d, n) => { const x = new Date(d + "T12:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

function ago(ts) {
  const m = Math.round((Date.now() / 1000 - ts) / 60);
  if (m < 1) return L("à l'instant", "just now");
  if (m < 60) return L(`il y a ${m} min`, `${m} min ago`);
  const h = Math.round(m / 60);
  if (h < 24) return L(`il y a ${h} h`, `${h} h ago`);
  return new Date(ts * 1000).toLocaleDateString(EN() ? "en" : "fr", {day: "numeric", month: "short"});
}
function clock(ts) {
  const d = new Date(ts * 1000), same = new Date().toDateString() === d.toDateString();
  const t = d.toLocaleTimeString(EN() ? "en" : "fr", {hour: "2-digit", minute: "2-digit"});
  return same ? t : d.toLocaleDateString(EN() ? "en" : "fr", {weekday: "short", day: "numeric"}) + " · " + t;
}
function icon(t) {   // pictogramme du fil, d'après le titre
  t = (t || "").toLowerCase();
  if (/atteint|reached|gagné|won|bravo/.test(t)) return "🏆";
  if (/défi|challenge|duel|relève|accept/.test(t)) return "⚔️";
  if (/pari|bet/.test(t)) return "🎲";
  if (/note|rating|aaa|bbb|ccc/.test(t)) return "📈";
  if (/deadline/.test(t)) return "⏰";
  if (/parti|sprint|go\b|lancée|momentum/.test(t)) return "🚀";
  if (/branché|linked|notification de test|test notification/.test(t)) return "🔗";
  if (/devant|ahead|passe|overtak/.test(t)) return "🏁";
  return "✍️";
}

async function loadState() {
  try { const r = await (await caches.open("gy-state")).match("state"); if (r) ST = await r.json(); } catch (_) {}
  ST.log = ST.log || [];
}

// ---------------------------------------------------------------- installation et liaison
function topBar(right = "") { return `<div class="top">${LOGO}<h1>Gyoshido</h1>${right}</div>`; }

function installScreen() {
  nav.hidden = true;
  app.innerHTML = `${topBar()}<div class="page"><div class="intro"><div class="logo">${LOGO}</div>
    <h3>${L("Ton écriture, dans ta poche", "Your writing, in your pocket")}</h3>
    <p>${L("Rappels, deadlines, Bourse et paris : les notifications de Gyoshido, même PC éteint.", "Reminders, deadlines, the Market and your bets: Gyoshido's notifications, even when your PC is off.")}</p></div>
  <div class="card">
    <div class="step"><span class="n">1</span><div>${L("Touche", "Tap")} <svg class="share" viewBox="0 0 24 24" fill="none" stroke="#0A84FF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5M5 12v8h14v-8"/></svg> <b>${L("Partager", "Share")}</b> ${L("dans Safari", "in Safari")}</div></div>
    <div class="step"><span class="n">2</span><div>${L("Choisis", "Choose")} <b>${L("Sur l'écran d'accueil", "Add to Home Screen")}</b></div></div>
    <div class="step"><span class="n">3</span><div>${L("Ouvre <b>Gyoshido</b> depuis l'écran d'accueil", "Open <b>Gyoshido</b> from the Home Screen")}</div></div>
  </div>
  ${isIOS ? "" : `<button class="lnk" onclick="pairScreen()">${L("Continuer dans ce navigateur", "Continue in this browser")}</button>`}</div>`;
}

function pairScreen(msg) {
  nav.hidden = true;
  app.innerHTML = `${topBar()}<div class="page"><div class="intro"><div class="logo">${LOGO}</div>
    <h3>${L("Relie ton PC", "Link your PC")}</h3>
    <p>${L("Une seule fois, iPhone et PC sur le même Wi-Fi.", "You only do this once, with your iPhone and PC on the same Wi-Fi.")}</p></div>
  <div class="card">
    <div class="step"><span class="n">1</span><div>${L("Sur le PC : <b>Gyoshido → Réglages → iPhone → Relier un iPhone</b>", "On the PC: <b>Gyoshido → Settings → iPhone → Link an iPhone</b>")}</div></div>
    <div class="step"><span class="n">2</span><div>${L("Tape le code affiché :", "Enter the code you see:")}</div></div>
    <input class="code" id="code" maxlength="11" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX">
    <button class="btn" id="go">${L("Autoriser les notifications et relier", "Allow notifications and link")}</button>
    <div class="err" id="err">${esc(msg || "")}</div>
    <div class="note">${L("Une page du PC s'ouvre pour confirmer : touche « OK » pour revenir.", "A page from your PC opens to confirm. Tap “Done” to come back.")}</div>
  </div>
  ${localStorage.gySub ? `<button class="lnk" onclick="render()">${L("Annuler", "Cancel")}</button>` : ""}</div>`;
  const inp = $("#code");
  inp.oninput = () => { const v = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); inp.value = v.length > 5 ? v.slice(0, 5) + "-" + v.slice(5, 10) : v; };
  $("#go").onclick = link;
}

function b64u(bytes) { return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function unb64u(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); s += "=".repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }

async function link() {
  const err = $("#err"), raw = $("#code").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  err.textContent = "";
  if (raw.length !== 10 || [...raw].some(c => !B32.includes(c))) { err.textContent = L("Le code fait 10 caractères (lettres et chiffres).", "The code has 10 characters (letters and numbers)."); return; }
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    err.textContent = L("Notifications indisponibles ici : ouvre Gyoshido depuis l'écran d'accueil (iOS 16.4 ou plus récent).", "Notifications aren't available here: open Gyoshido from the Home Screen (iOS 16.4 or later)."); return;
  }
  const perm = await Notification.requestPermission();   // tout de suite : iOS exige le geste de l'utilisateur
  if (perm !== "granted") { err.textContent = L("Notifications refusées : Réglages iPhone → Notifications → Gyoshido.", "Notifications are off. Turn them on in iPhone Settings → Notifications → Gyoshido."); return; }
  $("#go").disabled = true;
  try {
    let n = 0n;
    for (const c of raw) n = n * 32n + BigInt(B32.indexOf(c));
    const b = [...Array(6)].map((_, i) => Number((n >> BigInt(8 * (5 - i))) & 255n));
    const ip = b.slice(0, 4).join("."), sec = b.slice(4).map(x => x.toString(16).padStart(2, "0")).join("");
    const reg = await navigator.serviceWorker.ready;
    const key = (await (await fetch("vapid.txt", {cache: "no-store"})).text()).trim();
    let sub = await reg.pushManager.getSubscription();
    if (sub && b64u(new Uint8Array(sub.options.applicationServerKey || [])) !== key) { await sub.unsubscribe(); sub = null; }
    sub = sub || await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: unb64u(key)});
    localStorage.gySub = "1";
    const name = isIOS ? (/iPad/.test(navigator.userAgent) ? "iPad" : "iPhone") : "Navigateur";
    location.href = `http://${ip}:7478/pair?c=${sec}&n=${encodeURIComponent(name)}&s=${b64u(new TextEncoder().encode(JSON.stringify(sub)))}`;
  } catch (e) {
    $("#go").disabled = false;
    err.textContent = L("Échec : ", "Something went wrong: ") + (e.message || e);
  }
}

// ---------------------------------------------------------------- tableau de bord
// PC muet depuis un autre jour : on déroule les nuits manquées comme le PC (dette reportée + intérêts au taux de la
// note, série remise à zéro si l'objectif n'est pas atteint), avec les pages écrites ici sur l'iPhone. Affiché « estimé ».
function phonePages(day) {
  let n = 0;
  try { for (const d of Object.values(JSON.parse(localStorage.gyDocs || "{}"))) { const v = (d.days || {})[day]; if (v && v.length >= 3) n += Math.max(0, v[2]); } } catch (_) {}
  return n;
}
// pages tapées aujourd'hui sur l'iPhone que le PC n'a pas encore reçues (pour la pastille et l'anneau, en direct)
function unsent(day) {
  const mi = (ST.snap && ST.snap.mi) || {};
  let n = 0;
  try { for (const d of Object.values(JSON.parse(localStorage.gyDocs || "{}"))) {
    const v = (d.days || {})[day]; if (!v || v.length < 3) continue;
    if (!d.pv) { if ((mi[d.id] || 0) < d.ver) n += Math.max(0, v[2]); continue; }   // scène d'avant la pastille
    const got = d.pv.filter(x => x[0] <= (mi[d.id] || 0) && x[1] === day).pop();
    n += Math.max(0, v[2] - (got ? got[2] : 0));
  } } catch (_) {}
  return n;
}
function view() {
  const s0 = ST.snap || {};
  if (!s0.day || s0.err) return s0;
  const now = new Date(Date.now() - (s0.dh ?? 4) * 3600e3);
  const td = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  if (s0.day >= td) { const x = unsent(s0.day); return x > 0.005 ? {...s0, done: (s0.done || 0) + x, left: Math.max(0, (s0.left || 0) - x)} : s0; }
  const s = {...s0, week: [...(s0.week || [0, 0])], w7: (s0.w7 || []).map(x => [...x]), est: 1, why: null, mins: 0};
  for (let i = 0; i < 60 && s.day < td; i++) {
    const met = (s.done || 0) >= (s.target || 0) - 1e-3;
    const rest = Math.max(0, (s.target || 0) - (s.done || 0));
    const rate = rateOf(s, rest);
    if (s.hd) s.hd = [s.hd[1], s.hd[1]];
    const debt = rest > 1e-3 ? rest * (1 + rate) : 0;
    s.streak = met ? (s.streak || 0) : 0;
    s.ddays = debt ? (s.ddays || 0) + 1 : 0;
    s.interest = debt ? Math.round(rest * rate * 100) / 100 : 0;
    s.day = addDays(s.day, 1);
    s.debt = Math.round(debt * 100) / 100;
    s.target = (s.base || 0) + s.debt;
    s.done = phonePages(s.day);
    s.left = Math.max(0, s.debt - s.done);
    s.rate = rate;
    if (new Date(s.day + "T12:00").getDay() === 1) s.week[0] = 0;
    s.week[0] += s.done;
    s.w7.push([s.day, s.done, s.done >= s.target - 1e-3 ? 1 : 0, 0]);
    if (s.ol) s.ol = {...s.ol, tm: 0};
    s.w7 = s.w7.slice(-7);
  }
  return s;
}

function header() {
  const s = ST.snap || {}, old = s.ts && Date.now() / 1000 - s.ts > 3 * 3600;
  const dr = !s.dw ? "" : `<button class="drawb" onclick="openDraw()" aria-label="${L("Dessiner dans Storyboarder", "Draw in Storyboarder")}"><svg viewBox="0 0 24 24"><rect x="2.500" y="5" width="19" height="14" rx="3"/><path d="M8 15l1-3 6-5 2 2-6 5z"/></svg>${L("Dessiner", "Draw")}</button><button class="drawb mv" onclick="openMoves()" aria-label="${L("Mouvements de caméra", "Camera moves")}"><svg viewBox="0 0 24 24"><path d="M3 16C6 8 13 6 20 11M20 11l-1.500-5.500M20 11l-5.600.8"/></svg></button>`;
  return topBar(dr + (s.ts ? `<span class="pill${old ? " old" : ""}"><i></i>${ago(s.ts).replace(/^il y a | ago$/, "")}</span>` : ""));
}

// anneau façon Apple, comme sur le PC (au-delà d'un tour : cercle plein + bout lumineux)
function ring(cx, r, w, frac, color) {
  const C = 2 * Math.PI * r, f = Math.max(0, frac);
  const track = `<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${color}" stroke-opacity=".18" stroke-width="${w}"/>`;
  if (f <= 1) return track + `<circle class="rg" data-da="${Math.max(0.001, f * C)} ${C}" cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"
      stroke-dasharray="0.001 ${C}" transform="rotate(-90 ${cx} ${cx})" style="transition:stroke-dasharray 1s cubic-bezier(.2,.8,.2,1)"/>`;
  const k = Math.ceil(f) - 1, t = f - k, a = t * 2 * Math.PI - Math.PI / 2;
  const x = cx + r * Math.cos(a), y = cx + r * Math.sin(a), back = Math.min(t, .08) * C;
  const L = Math.min(t, .3), N = 14;
  const trail = Array.from({length: N}, (_, i) => { const q = (i + 1) / N, a0 = t - L + i * L / N, seg = L / N + .002;
    return `<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-dasharray="${seg * C} ${C}"
      stroke-dashoffset="${-a0 * C}" transform="rotate(-90 ${cx} ${cx})" style="filter:brightness(${1 + .14 * q}) drop-shadow(0 0 ${2 + 5 * q}px ${color})"/>`; }).join("");
  return track + `<g style="filter:drop-shadow(0 0 ${2 + 1.6 * Math.min(k, 6)}px ${color})">
    <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}"/>${trail}
    <circle cx="${x}" cy="${y}" r="${w / 2}" fill="${color}" style="filter:drop-shadow(0 0 3px rgba(0,0,0,.7))"/>
    <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${color}" stroke-width="${w + .5}" stroke-dasharray="${back} ${C}" stroke-dashoffset="${-(t * C - back)}" transform="rotate(-90 ${cx} ${cx})"/></g>`;
}

function todayTab() {
  const s = view(), done = s.done || 0, tgt = s.target || 0, wk = s.week || [0, 0];
  const fT = tgt ? done / tgt : (done > 0 ? 1 : 0), fW = wk[1] ? wk[0] / wk[1] : 0, fS = s.best ? (s.streak || 0) / Math.max(7, s.best) : 0;
  const left = s.left ?? s.debt ?? 0, owed = s.debt || 0, per = olPer(s);
  const debt = owed && per ? `<div class="debt${left ? "" : " paid"}">${left
      ? L(`<b>Dette : ${mn(left * per)}</b> de travail${s.ddays > 1 ? ` · ${s.ddays} jours d'affilée` : ""}<span>Objectif du jour ${mn(s.ol.mg)} + dette ${mn(owed * per)}. ${rateTxt(s, left)}</span>`,
          `<b>Debt: ${mn(left * per)}</b> of work${s.ddays > 1 ? ` · ${s.ddays} days in a row` : ""}<span>Daily goal ${mn(s.ol.mg)} + debt ${mn(owed * per)}. ${rateTxt(s, left)}</span>`)
      : L(`<b>Dette remboursée</b> · ${mn(owed * per)} rattrapées aujourd'hui`, `<b>Debt paid off</b> · ${mn(owed * per)} made up today`)}</div>` : owed ? `<div class="debt${left ? "" : " paid"}">${left
      ? L(`<b>Dette : ${fp(left)} p</b>${s.interest ? ` · dont +${fp(s.interest)} p d'intérêts cette nuit` : ""}${s.ddays > 1 ? ` · ${s.ddays} jours d'affilée` : ""}<span>Objectif du jour ${fp(s.base)} p + dette ${fp(owed)} p. ${rateTxt(s, left)}</span>`,
          `<b>Debt: ${fp(left)} p</b>${s.interest ? ` · incl. +${fp(s.interest)} p interest tonight` : ""}${s.ddays > 1 ? ` · ${s.ddays} days in a row` : ""}<span>Daily goal ${fp(s.base)} p + debt ${fp(owed)} p. ${rateTxt(s, left)}</span>`)
      : L(`<b>Dette remboursée</b> · ${fp(owed)} p rattrapées aujourd'hui`, `<b>Debt paid off</b> · ${fp(owed)} p made up today`)}</div>` : "";
  const bv = x => per ? (x[3] || 0) : x[1], w7 = s.w7 || [], mx = Math.max(per ? 30 : 1, ...w7.map(bv));
  const days = EN() ? ["S", "M", "T", "W", "T", "F", "S"] : ["D", "L", "M", "M", "J", "V", "S"];
  return `<div class="card"><h2>${L("Aujourd'hui", "Today")}<span class="r">${per ? esc(s.ol.n) + " · Outline" : esc(s.proj || "")}</span></h2>
    <div class="rings-row"><svg class="rings" viewBox="0 0 170 170">${ring(85, 72, 18, fT, "#FA114F") + ring(85, 51, 18, fW, "#A6FF00") + ring(85, 30, 18, fS, "#00E5FF")}</svg>
      <div class="legend">
        ${per ? `<div><div class="k">${L("Outline du jour", "Today's outline")}</div><div class="v">${Math.round(done * per)}<small> / ${Math.round(tgt * per)} min</small></div></div>`
          : `<div><div class="k">${L("Pages du jour", "Today's pages")}</div><div class="v">${fp(done)}<small> / ${fp(tgt)} p</small></div></div>`}
        <div><div class="k">${L("Semaine", "Week")}</div><div class="v">${fp(wk[0])}<small> / ${fp(wk[1])} p</small></div></div>
        <div><div class="k">${L("Série", "Streak")}</div><div class="v">${s.streak || 0}<small> ${L(`jour${s.streak > 1 ? "s" : ""}`, `day${s.streak > 1 ? "s" : ""}`)} · ${L("record", "best")} ${Math.max(s.best || 0, s.streak || 0)}</small></div></div>
      </div></div>
    ${debt}${s.why ? `<div class="why"><b>✦</b> ${esc(s.why)}</div>` : ""}
    ${shModels().length ? `<button class="shb" onclick="shareOpen()"><svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>${L("Partager", "Share")}</button>` : ""}
  </div>
  ${w7.length ? `<div class="card"><h2>${per ? L("Outline · 7 derniers jours", "Outline · last 7 days") : L("7 derniers jours", "Last 7 days")}${s.mins ? `<span class="r">${s.mins >= 60 ? fp(s.mins / 60) + " h" : s.mins + " min"} ${L("dans FD aujourd'hui", "in FD today")}</span>` : ""}</h2>
    <div class="bars">${w7.map(x => { const [d, p, m] = x, v = bv(x); return `<div class="${d === s.day ? "td" : ""}"><span class="v">${v > 0 ? (per ? Math.round(v) + "′" : fp(v)) : ""}</span>
      <i class="${m ? "met" : ""}" data-h="${Math.max(3, v / mx * 78)}px" style="height:3px"></i><span class="d">${days[new Date(d + "T12:00").getDay()]}</span></div>`; }).join("")}</div></div>` : ""}`;
}

// courbes de la Bourse (comme le graphique du PC ; le doigt posé dessus remplace le survol)
let bxRange = 0, bxView = localStorage.gyBxView === "pages" ? "pages" : "pct";
const pp = v => fp(v) + " p";
// vue « Pages » : pages cumulées depuis le début de la période. Rivaux fictifs : les pages qui donneraient leur variation du jour (même règle que le PC)
function bxDays(B, x) {
  return x.cs.map((c, i) => { const o = i ? x.cs[i - 1] : (x.o0 ?? c), ret = c / o - 1;
    return {o, c, pg: x.pg ? x.pg[i] : ret <= -0.0599 ? 0 : Math.max(0, ((B.tg || [])[i] || 1) * (1 + ret / .05))}; });
}
function bxSeries(B) {
  if (B.cs.length === 1) {   // tout premier jour : on part de l'ouverture, sinon il n'y a aucune courbe à voir
    const two = x => ({...x, cs: [x.o0 ?? x.cs[0], x.cs[0]], j: null, pg: x.pg && [0, x.pg[0]], tg: x.tg && [x.tg[0], x.tg[0]]});
    B = {...two(B), day0: addDays(B.day0, -1), riv: (B.riv || []).map(two)};
  }
  const PG = bxView === "pages" && B.pg, all = [...(B.riv || []), {tk: B.tk, col: GYO_COL, cs: B.cs, o0: B.o0, pg: B.pg, me: 1}];
  const len = Math.min(...all.map(x => x.cs.length)), n = bxRange ? Math.min(bxRange, len) : len, d0 = B.cs.length - n;
  const days = Array.from({length: n}, (_, i) => addDays(B.day0, d0 + i));
  const series = all.map(x => { let cum = 0; const d = bxDays(B, x).slice(-n), f = x.j ? days.findIndex(q => q >= x.j) : 0;   // arrivée en cours de route : rien avant
    return {tk: x.tk, col: x.col || "#888", nem: x.nem, me: x.me, joined: x.j, from: f < 0 ? n : f, d, cs: d.map(q => PG ? cum += q.pg : q.c)}; });
  return {series, days, n, PG, fmt: v => PG ? pp(v) : pc(v)};
}
// d'une clôture à l'autre : une ligne ronde (« Adoucir les courbes ») ou droite. Rien d'inventé entre les deux. Même code sur PC et iPhone.
function bxLines(cs, from, soft) {   // → une liste de cours par jour (de la clôture de la veille à celle du jour)
  return cs.map((b, i) => { if (i <= from) return null;
    const a = cs[i - 1]; if (!soft) return [a, b];
    const M = 24, p = i - 2 >= from ? cs[i - 2] : a, q = cs[i + 1] ?? b, c1 = a + (b - p) / 6, c2 = b - (q - a) / 6;
    return Array.from({length: M + 1}, (_, k) => { if (k === M) return b; const t = k / M, u = 1 - t; return u * u * u * a + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * b; }); });
}
function bxChart(B, W, H) {
  const {series, days, n, PG, fmt} = bxSeries(B);
  if (n < 2) return "";
  const padR = 84, padB = 20, top = 10, chartB = H - padB;
  const step = (W - padR) / (n - 1), x = i => i * step;
  series.forEach(s => s.fine = bxLines(s.cs, s.from, B.sm !== 0));
  const all = series.flatMap(s => [...s.cs.slice(s.from), ...s.fine.filter(Boolean).flat()]), lo = Math.min(...all), hi = Math.max(...all), span = Math.max(4, hi - lo);
  const mn = PG ? 0 : lo - span * .06, mx = hi + span * .08, y = v => top + (mx - v) / (mx - mn) * (chartB - top);
  const path = s => { let d = `M${x(s.from)},${y(s.cs[s.from])}`;
    s.fine.forEach((o, i) => { if (o) for (let k = 1; k < o.length; k++) d += `L${(x(i - 1) + step * k / (o.length - 1)).toFixed(1)},${y(o[k]).toFixed(1)}`; }); return d; };
  let g = `<defs><linearGradient id="bxA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${GYO_COL}" stop-opacity=".22"/><stop offset="1" stop-color="${GYO_COL}" stop-opacity="0"/></linearGradient>
    <filter id="bxG" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="4"/></filter></defs>`;
  for (let i = 0; i <= 4; i++) { const v = mn + (mx - mn) * i / 4; g += `<line x1="0" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(255,255,255,.08)"/><text x="2" y="${y(v) - 4}" fill="#6e6e73">${fmt(v)}</text>`; }
  const lab = Math.ceil(n / 4);
  days.forEach((d, i) => { if ((n - 1 - i) % lab === 0) g += `<text x="${x(i)}" y="${H - 4}" text-anchor="middle" fill="#6e6e73">${sh(d)}</text>`; });
  if (!PG && mn < 100 && mx > 100) g += `<line x1="0" x2="${W - padR}" y1="${y(100)}" y2="${y(100)}" stroke="#a1a1a6" stroke-dasharray="2 5" opacity=".5"/>`;
  const me = series[series.length - 1], mp = path(me);
  g += `<path d="${mp} L${x(n - 1)},${chartB} L0,${chartB} Z" fill="url(#bxA)"/>`;
  let cross = "";
  series.slice(0, -1).forEach(sr => {
    const f = sr.from, pts = sr.cs.map((c, i) => [x(i), y(c)]).slice(f);
    if (sr.joined && f < n) cross += `<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="5" fill="${sr.col}" stroke="#161619" stroke-width="2"/>`;
    if (pts.length > 1) g += `<path d="${path(sr)}" fill="none" stroke="${sr.col}" stroke-width="1.4" stroke-opacity=".85" stroke-linejoin="round" stroke-linecap="round"/>`;
    for (let i = f + 1; i < n; i++) { const a0 = me.cs[i - 1] - sr.cs[i - 1], a1 = me.cs[i] - sr.cs[i];
      if (a0 * a1 < 0) { const A = me.fine[i], Z = sr.fine[i], m = A.length - 1; let k = m; while (k > 1 && (A[k - 1] - Z[k - 1]) * a1 > 0) k--;   // dernier croisement du jour
        const u = A[k - 1] - Z[k - 1], t = u / (u - (A[k] - Z[k])) || 0; cross += `<circle cx="${x(i - 1) + (k - 1 + t) / m * step}" cy="${y(A[k - 1] + t * (A[k] - A[k - 1]))}" r="3" fill="#161619" stroke="${a1 > 0 ? "#A6FF00" : sr.col}" stroke-width="1.75"/>`; } }
  });
  g += `<path d="${mp}" fill="none" stroke="${GYO_COL}" stroke-width="5" opacity=".28" filter="url(#bxG)"/><path d="${mp}" fill="none" stroke="${GYO_COL}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` + cross;
  const ends = series.map(sr => ({sr, v: sr.cs[n - 1], yy: y(sr.cs[n - 1])})).sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) ends[i].yy = Math.max(ends[i].yy, ends[i - 1].yy + 21);
  const over = ends[ends.length - 1].yy - (chartB - 10); if (over > 0) ends.forEach(e => e.yy -= over);
  ends.forEach(e => { const px = x(n - 1), py = y(e.v), me = e.sr.me;
    g += `<circle cx="${px}" cy="${py}" r="${me ? 5 : 3.5}" fill="${e.sr.col}"/><path d="M${px + 6},${py} L${W - padR + 6},${e.yy}" stroke="${e.sr.col}" stroke-opacity=".35" fill="none"/>
      <rect x="${W - padR + 8}" y="${e.yy - 10}" width="${padR - 8}" height="20" rx="6" fill="${me ? e.sr.col : e.sr.col + "2e"}"/>
      <text x="${W - padR + 14}" y="${e.yy + 4}" fill="${me ? "#fff" : e.sr.col}" style="font-weight:700;font-size:10.5px">${esc(e.sr.tk)}</text>
      <text x="${W - 5}" y="${e.yy + 4}" text-anchor="end" fill="#fff" style="font-size:10.5px">${fmt(e.v)}</text>`; });
  g += `<line id="bx-v" y1="${top}" y2="${chartB}" stroke="#a1a1a6" stroke-opacity=".5" visibility="hidden"/>`;
  return `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
}

// doigt sur le graphique : les valeurs du jour touché
function bxTouch(ch, B) {
  const {series, days, n, PG, fmt} = bxSeries(B), tip = document.createElement("div"); if (n < 2) return;
  tip.className = "bx-tip"; tip.hidden = true; ch.append(tip);
  const v = ch.querySelector("#bx-v"), W = ch.clientWidth, step = (W - 84) / (n - 1), me = series[series.length - 1], tg = (B.tg || []).slice(-n);
  const off = () => { tip.hidden = true; v.setAttribute("visibility", "hidden"); };
  const show = e => { const i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - ch.getBoundingClientRect().left) / step)));
    v.setAttribute("x1", i * step); v.setAttribute("x2", i * step); v.setAttribute("visibility", "visible");
    tip.innerHTML = `<b>${new Date(days[i] + "T12:00").toLocaleDateString(EN() ? "en" : "fr", {weekday: "long", day: "numeric", month: "long"})}</b><br>` +
      series.filter(s => i >= s.from).sort((a, b) => b.cs[i] - a.cs[i]).map(s => { const q = s.d[i], x = PG ? "+" + pp(q.pg) : dpc(q.c, q.o);
        return `<b style="color:${s.col}">${esc(s.tk)}</b> ${fmt(s.cs[i])} <span>(${L(`${x} ce jour-là`, `${x} that day`)}${s === me && B.pg && !PG ? L(` · ${pp(q.pg)} sur ${pp(tg[i])}`, ` · ${pp(q.pg)} of ${pp(tg[i])}`) : ""})</span>`; }).join("<br>");
    tip.hidden = false; tip.style.left = i * step < W / 2 ? "auto" : "0"; tip.style.right = i * step < W / 2 ? "0" : "auto"; };
  ch.onpointerdown = ch.onpointermove = e => { if (e.pointerType !== "mouse" || e.buttons) show(e); };
  ch.onpointerup = ch.onpointercancel = ch.onpointerleave = off;
}
// pages neuves à écrire pour clôturer au-dessus de `level`, jour après jour (mêmes calculs que le PC : +10 % au plus par jour)
function bxPlan(B, level) {
  const [target, done0, debt] = B.k, drag = Math.min(.02, .0015 * debt), days = [];
  for (let o = B.o, i = 0; i < 60; i++) {
    const ret = (level + .01) / o - 1 + drag, done = i ? 0 : done0;
    if (ret <= .10) return [...days, Math.max(0, target * (1 + ret / .05) - done)];
    days.push(Math.max(0, target * 3 - done)); o *= 1.10 - drag;
  }
  return null;
}
function bxHint(B, r) {
  const name = esc((r.n || "").split(" ")[0]), N = `<b style="color:${r.col}">${name}</b>`, P = pc(r.px), d = bxPlan(B, r.eod), ahead = r.px > B.px;
  if (r.mr) { const [target, , debt] = B.k, low = B.o * (.94 - Math.min(.02, .0015 * debt)) + .01;   // hier, rien d'écrit : rien à dire
    return r.eod <= low || !d || d.length > 1 ? "" : d[0] > .05 ? `<div>${L(`${N} refait ta journée d'hier : encore <b>${pp(d[0])}</b> pour faire mieux.`, `${N} replays your yesterday: <b>${pp(d[0])}</b> more to beat it.`)}</div>` : `<div>${L(`Tu fais déjà mieux que ta journée d'hier (${N}).`, `You're already beating yesterday (${N}).`)}</div>`; }
  if (!d || d.length > 1) { const q = d && pp(d.reduce((a, b) => a + b, 0));
    return {who: `${N} (${P})`, more: q ? `<small>${L(`Encore ${q} pour passer devant ${name}.`, `${q} more to pass ${name}.`)}</small>` : ""}; }
  const n = d[0], q = `<b>${pp(n)}</b>`;
  if (n <= .05) return ahead ? `<div>${L(`À ce rythme tu repasses devant ${N} (${P}) ce soir.`, `At this pace, you'll be back ahead of ${N} (${P}) tonight.`)}</div>` : {safe: `${N} (${P})`};
  return `<div>${ahead ? L(`${N} est à ${P} : écris ${q} pour ${r.hm ? "passer devant" : r.f ? "la passer" : "le passer"} ce soir.`, `${N} is at ${P}: write ${q} to ${r.hm ? "take the lead" : r.f ? "pass her" : "pass him"} tonight.`)
    : L(`Tu es devant ${N} (${P}) : encore ${q} pour ${r.hm ? "rester devant" : r.f ? "la garder derrière" : "le garder derrière"} ce soir.`, `You're ahead of ${N} (${P}): another ${q} to ${r.hm ? "stay ahead" : r.f ? "keep her behind" : "keep him behind"} tonight.`)}</div>`;
}
// une ligne par rival, sauf ceux derrière pour de bon et ceux hors de portée : une ligne pour tous (toucher la seconde : les pages qu'il faudrait)
function bxHints(B, hard) {
  const all = (B.riv || []).map(r => bxHint(B, r)), far = all.filter(x => x.who), safe = all.filter(x => x.safe).map(x => x.safe);
  const names = a => a.length > 1 ? a.slice(0, -1).join(", ") + L(" et ", " and ") + a[a.length - 1] : a[0];
  return all.filter(x => typeof x === "string").join("") + (safe.length ? `<div>${names(safe)} ${L(`ne te ${safe.length > 1 ? "rattraperont" : "rattrapera"} ${hard ? "probablement " : ""}pas ce soir.`, hard ? "probably won't catch up with you tonight." : "won't catch up with you tonight.")}</div>` : "") + (far.length ? `<div class="bx-far" onclick="this.classList.toggle('on')">${names(far.map(x => x.who))} ${far.length > 1 ? L("sont hors de portée aujourd'hui… en principe.", "are out of reach today… in theory.") : L("est hors de portée aujourd'hui… en principe.", "is out of reach today… in theory.")}${far.map(x => x.more).join("")}</div>` : "");
}
// tuyau du jour : ce qu'il faut écrire s'il est vrai, et s'il est faux
function tipCard(B, P) {
  const r = P.tip && (B.riv || []).find(x => x.tk === P.tip[0]); if (!r || !B.k) return "";
  const one = v => { const d = bxPlan(B, v); return d && d.length === 1 ? d[0] : null; }, y = one(P.tip[1]), n = one(r.eod), name = esc((r.n || "").split(" ")[0]);
  const more = y == null || (n != null && n <= .05) ? "" : (y <= .05 ? L("Si c'est vrai, tu finis déjà devant.", "If it is, you're already finishing ahead.") : L(`Si c'est vrai, encore ${pp(y)} pour finir devant.`, `If it is, ${pp(y)} more to finish ahead.`))
    + (n == null ? L(" Sinon, c'est hors de portée.", " If not, it's out of reach.") : L(` Sinon, il en faut ${pp(n)}.`, ` If not, you need ${pp(n)}.`));
  return `<div class="bet" style="--cc:${r.col}"><span class="what">🤫 ${L(`Il paraît que ${name} n'écrira rien ce soir.`, `Rumor has it ${name} won't write a thing tonight.`)}</span><span class="st">${L("Vrai deux fois sur trois.", "True two times out of three.")} ${more}</span></div>`;
}
function bxSet(k, v) { if (k === "r") bxRange = v; else bxView = localStorage.gyBxView = v; board(); }

function bourseTab() {
  const s = ST.snap || {}, B = s.bourse && s.bourse.px != null ? s.bourse : null;   // ancien format (avant 1.6.3) : pas de cours
  if (!B) return `<div class="card empty">${L("La Bourse apparaîtra à la prochaine notification.", "The Market will show up with your next notification.")}</div>`;
  const R = B.riv || [], up = B.c >= B.o, first = n => (n || "").split(" ")[0];
  const board = [{tk: B.tk, n: L("toi", "you"), px: B.px, col: GYO_COL, me: 1}, ...R.map(r => ({tk: r.tk, n: first(r.n), px: r.px, col: r.col, nem: r.nem, hm: r.hm}))].sort((a, b) => b.px - a.px);
  const ri = RATINGS.findIndex(r => r[0] === B.rating), rc = RATING_COL[B.rating] || "#888", better = RATINGS[ri - 1];
  const toBetter = better ? Math.max(0, B.owed - better[1] + .01) : 0;
  const P = B.bets, rv = tk => R.find(r => r.tk === tk) || {n: tk, col: "#a1a1a6"};
  const bet = b => { const x2 = P.vol ? 2 : 1, mine = b.by === "me", solo = mine && !b.rv, r = solo ? {n: "", col: GYO_COL} : rv(mine ? b.rv : b.by), fn = esc(first(r.n));
    const w = (b.stake || 0) * (b.odds || 1) * x2, hit = P.war ? Math.max(0, w - P.war[0]) : 0;   // la guerre : sans dette à effacer, le gain va au trésor
    const tag = b.wait ? L("En attente", "Waiting") : {open: L("En cours", "Live"), pending: L("Défi !", "Challenge!"), won: L("Gagné", "Won"), lost: L("Perdu", "Lost"), declined: L("Refusé", "Declined"), void: L("Annulé", "Canceled")}[b.st];
    const st = b.st === "won" ? L(`<b>−${fp(-b.delta)} p</b> de dette`, `<b>−${fp(-b.delta)} p</b> debt`) : b.st === "lost" ? L(`<b>+${fp(b.delta)} p</b> de dette`, `<b>+${fp(b.delta)} p</b> debt`)
      : b.st === "pending" ? L("Réponds sur le PC.", "Answer on your PC.") : b.st === "declined" ? L("Refusé.", "Declined.") : b.st === "void" ? L(`Pas de nouvelles de ${fn} : ni gain ni perte.`, `No news from ${fn}: no win, no loss.`)
      : b.sh ? L(`Au-dessus, c'est l'inverse, et le double dès ${pc(b.sh[0] * 1.05)}. Pour l'instant : <b>${b.sh[1] < 0 ? "+" : "−"}${fp(Math.abs(b.sh[1]))} p</b> de dette.`, `Finish above it and it's the other way around, doubled from ${pc(b.sh[0] * 1.05)}. Right now: <b>${b.sh[1] < 0 ? "+" : "−"}${fp(Math.abs(b.sh[1]))} p</b> of debt.`)
      : !isHard(s) ? L(`Gagné : <b>jusqu'à −1 p</b> de dette · perdu : rien.`, `Win: <b>up to −1 p</b> debt · lose: nothing.`)
      : hit >= .05 ? L(`Gagné : ${w - hit >= .05 ? `<b>−${fp(w - hit)} p</b> de dette, ` : ""}<b>jusqu'à +${fp(hit)} p</b> au trésor · perdu : <b>+${fp(b.stake * x2)} p</b> de dette`, `Win: ${w - hit >= .05 ? `<b>−${fp(w - hit)} p</b> of debt, ` : ""}<b>up to +${fp(hit)} p</b> to the war chest · lose: <b>+${fp(b.stake * x2)} p</b> debt`)
      : L(`Gagné : <b>jusqu'à −${fp(b.stake * (b.odds || 1) * x2)} p</b> de dette · perdu : <b>+${fp(b.stake * x2)} p</b>${b.odds > 1 ? ` · cote ×${fp(b.odds)}` : ""}`, `Win: <b>up to −${fp(b.stake * (b.odds || 1) * x2)} p</b> of debt · lose: <b>+${fp(b.stake * x2)} p</b>${b.odds > 1 ? ` · odds ×${fp(b.odds)}` : ""}`);
    return `<div class="bet ${b.st}" style="--cc:${r.col}"><span class="tag">${tag}</span><span class="who"><i></i>${solo ? L("Ton pari", "Your bet") : mine ? L(`Ton pari · contre ${fn}`, `Your bet · against ${fn}`) : b.sh ? L(`${fn} te vend à découvert`, `${fn} is shorting you`) : b.at === 1 ? L(`${fn} t'attaque`, `${fn} is attacking you`) : b.at === 2 ? L(`${fn} veut sa revanche`, `${fn} wants revenge`) : L(`${fn} parie contre toi`, `${fn} is betting against you`)}</span>
      <span class="what">${b.sh ? L(`Sous ${pc(b.sh[0])} ce soir, tu lui dois l'écart en pages.`, `Finish below ${pc(b.sh[0])} tonight and you owe them the difference in pages.`) : `${mine ? L("Je vais ", "I'll ") : L("Tu ne vas pas ", "You won't ")}${esc(b.label)}${mine ? "" : "…"}`}</span><span class="st">${st}</span></div>`; };
  return `<div class="card">
    <div class="bx-head"><div class="bx-logo">${LOGO}</div><div><div class="bx-tk">${esc(B.tk)} <span>· ${L("Bourse Gyoshido", "Gyoshido Market")}</span></div>
      <div class="bx-name">${L(`Depuis le ${sh(B.start)} · toi contre `, `Since ${sh(B.start)} · you vs `)}${R.map(r => esc(first(r.n))).join(L(" et ", " and "))}</div></div></div>
    ${B.pg ? `<div class="bx-tools"><span class="seg">${[["pct", "%"], ["pages", "Pages"]].map(([v, t]) => `<button class="${v === bxView ? "on" : ""}" onclick="bxSet('v','${v}')">${t}</button>`).join("")}</span>
      <span class="seg">${[[7, L("1S", "1W")], [30, "1M"], [0, L("Tout", "All")]].map(([v, t]) => `<button class="${v === bxRange ? "on" : ""}" onclick="bxSet('r',${v})">${t}</button>`).join("")}</span></div>` : ""}
    <div class="bx-quote"><span class="bx-price">${pc(B.px)}</span><span class="bx-chg ${up ? "up" : "dn"}">${up ? "▲" : "▼"} ${dpc(B.c, B.o)} ${L("aujourd'hui", "today")}</span></div>
    <div class="bx-live"><i></i>${L(`En séance · clôture à ${s.dh ?? 4} h`, `Market open · closes at ${s.dh ?? 4} AM`)}</div>
    ${B.k ? `<div class="bx-hint">${bxHints(B, isHard(s))}</div>` : ""}
    <div class="bx-chart" id="bx-chart"></div>
    <div class="lbl">${L("Classement en direct", "Live rankings")}</div>
    ${board.map((x, i) => `<div class="bx-row${x.me ? " me" : ""}" style="--cc:${x.col}"><span class="pos">${i + 1}</span><i></i>
      <span class="nm"><b>${esc(x.tk)}</b> ${esc(x.n)}${x.nem ? ` <em>${L("Némésis", "Nemesis")}</em>` : ""}${x.hm ? ` <em class="hm">${L("en vrai", "for real")}</em>` : ""}</span><span class="px">${pc(x.px)}</span></div>`).join("")}
    ${!isHard(s) ? `<div class="bx-rating" style="--rc:${B.owed ? "#ff9f0a" : "#A6FF00"}"><div class="lbl">${L("À rattraper", "To catch up")}</div>
      <div class="grade">${B.owed ? fp(B.owed) + " p" : L("Rien", "Nothing")}</div><div class="sub">${B.owed ? L("+5 % chaque nuit", "+5% a night") : L("Aucune dette", "No debt")}</div></div>` : `<div class="bx-rating" style="--rc:${rc}"><div class="lbl">${L("Note de crédit", "Credit rating")}</div>
      <div class="grade">${B.rating}${B.rating === "CCC" ? "<small>Junk</small>" : ""}</div>
      <div class="sub">${B.owed ? L(`Dette ${fp(B.owed)} p · taux ${Math.round(B.rate * 100)} %/nuit`, `Debt ${fp(B.owed)} p · ${Math.round(B.rate * 100)}% a night`) : L("Aucune dette · meilleure note", "No debt · top rating")}</div>
      <div class="bx-scale">${RATINGS.map((r, i) => `<i class="${i >= ri ? "on" : ""}"></i>`).reverse().join("")}</div>
      ${better && B.owed ? `<div class="sub" style="margin-top:8px">${L(`Rembourse ${fp(toBetter)} p pour passer <b>${better[0]}</b>${ri > 1 ? ` (${Math.round(better[2] * 100)} %/nuit)` : ""}`, `Pay back ${fp(toBetter)} p to reach <b>${better[0]}</b>${ri > 1 ? ` (${Math.round(better[2] * 100)}%/night)` : ""}`)}</div>` : ""}
    </div>`}
    ${P && P.war && typeof P.war[1] === "number" ? `<div class="bet" style="--cc:#ffd60a"><span class="what">💰 ${L(`Trésor de guerre : ${fp(P.war[1])} p`, `War chest: ${fp(P.war[1])} p`)}</span>${P.war[1] >= .05 ? `<span class="st">${L("À dépenser sur le PC.", "Spend it on your PC.")}</span>` : ""}</div>` : ""}
    ${P && P.cur ? `<div class="lbl bets-h">${L("Paris de pages", "Page bets")} <span class="rec">${P.won + P.lost ? L(`${P.won} gagné${P.won > 1 ? "s" : ""} · ${P.lost} perdu${P.lost > 1 ? "s" : ""} · bilan ${P.net >= 0 ? "−" : "+"}${fp(Math.abs(P.net))} p de dette`, `${P.won} won · ${P.lost} lost · net ${P.net >= 0 ? "−" : "+"}${fp(Math.abs(P.net))} p of debt`) : isHard(s) ? L("Gagne : la mise sort de ta dette. Perds : elle y entre.", "Win and your stake comes off your debt. Lose and it goes on top.") : L("Gagne : 1 p sort de ta dette. Perds : rien ne bouge.", "Win and 1 p comes off your debt. Lose and nothing changes.")}</span></div>
      ${P.vol ? `<div class="bet"><span class="what">⚡ ${L("Jour de volatilité", "Volatile day")}</span><span class="st">${L("Aujourd'hui, les paris gagnés ou perdus comptent double.", "Today, every bet counts double, won or lost.")}</span></div>` : ""}${tipCard(B, P)}
      ${P.cur.filter(b => b.st === "open" || b.st === "pending").map(bet).join("")}` : ""}
    ${R.some(r => r.hm) ? `<div class="mp"><b>👥 ${L("Multijoueur", "Multiplayer")}</b>${R.filter(r => r.hm).map(r => `<span style="--cc:${r.col}"><i></i>${esc(first(r.n))} <small>${r.off ? L("hors ligne", "offline") : r.up ? ago(r.up) : ""}</small></span>`).join("")}</div>` : ""}
  </div>`;
}

function feedTab() {
  localStorage.gySeen = (ST.log[0] || {}).ts || 0;
  if (!ST.log.length) return `<div class="card empty">${L("Aucune notification pour l'instant.", "No notifications yet.")}</div>`;
  return `<div class="card feed"><h2>${L("Notifications", "Notifications")}</h2>${ST.log.slice(0, 30).map(n => `
    <div class="it"><div class="ic">${icon(n.t)}</div><div style="min-width:0;flex:1"><div class="t">${esc(n.t)}</div>${n.b ? `<div class="b">${esc(n.b)}</div>` : ""}
    <div class="w">${clock(n.ts)}</div></div></div>`).join("")}</div>
  <button class="lnk" onclick="pairScreen()">${L("Relier à nouveau", "Link again")}</button>`;
}

const TABS = [
  ["today", () => L("Aujourd'hui", "Today"), `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5"/></svg>`],
  ["bourse", () => L("Bourse", "Market"), `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8M15 7h6v6"/></svg>`],
  ["write", () => L("Écrire", "Write"), `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg>`],
  ["feed", () => L("Fil", "Feed"), `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4"/></svg>`],
];

function board() {
  const unseen = ST.log.filter(n => n.ts > +(localStorage.gySeen || 0)).length;
  nav.hidden = false;
  nav.innerHTML = TABS.map(([k, l, ic]) => `<button class="${k === TAB ? "on" : ""}" data-k="${k}">${ic}${l()}${k === "feed" && unseen && TAB !== "feed" ? `<span class="nb">${unseen}</span>` : ""}</button>`).join("");
  nav.querySelectorAll("button").forEach(b => b.onclick = () => { TAB = sessionStorage.gyTab = b.dataset.k; scrollTo(0, 0); board(); });
  const s = ST.snap || {};
  const waiting = !ST.got ? `<div class="card"><h2>${L("Presque prêt", "Almost there")}</h2><div style="color:var(--dim)">${L("Liaison envoyée. La première notification de Gyoshido remplira ce tableau de bord.", "Your iPhone is linked. This dashboard will fill up with Gyoshido's first notification.")}</div>
    <button class="lnk" onclick="pairScreen()">${L("Recommencer la liaison", "Link again")}</button></div>` : "";
  const stale = view().est ? `<div class="est">≈ ${L("Données estimées, en attente du PC", "Estimated numbers, waiting for your PC")} · ${ago(s.ts)}</div>`
    : s.ts && Date.now() / 1000 - s.ts > 3 * 3600 ? `<div class="warn">⏳ ${L("Dernières nouvelles du PC", "Last update from your PC")} ${ago(s.ts)}${s.day && s.day !== today() ? L(" (un autre jour)", " (not today)") : ""}.</div>` : "";
  app.innerHTML = header() + `<div class="page">${waiting}${stale}${s.ts ? {today: todayTab, bourse: bourseTab, write: writeTab, feed: feedTab}[TAB]() : TAB === "feed" ? feedTab() : TAB === "write" ? writeTab() : ""}</div>`;
  if (!splashing) animate();   // sinon : au moment où l'écran de chargement s'efface
}

function animate() {
  const ch = $("#bx-chart");
  if (ch && ST.snap && ST.snap.bourse && ST.snap.bourse.px != null) { ch.innerHTML = bxChart(ST.snap.bourse, ch.clientWidth || 340, ch.clientHeight || 250); bxTouch(ch, ST.snap.bourse); }
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.querySelectorAll(".rg[data-da]").forEach(c => c.setAttribute("stroke-dasharray", c.dataset.da));
    document.querySelectorAll("[data-h]").forEach(e => e.style.height = e.dataset.h);
  }));
}

// ---------------------------------------------------------------- écran de chargement (à chaque ouverture de l'app)
// [français, anglais, auteur (fr), auteur (en)] : les mêmes citations que Gyoshido sur PC
const QUOTES = [
  ["On ne peut pas attendre l'inspiration. Il faut lui courir après avec un gourdin.", "You can't wait for inspiration. You have to go after it with a club.", "Jack London"],
  ["On peut toujours corriger une mauvaise page. On ne peut pas corriger une page blanche.", "You can always edit a bad page. You can't edit a blank page.", "Jodi Picoult"],
  ["Le moment le plus effrayant, c'est toujours juste avant de commencer.", "The scariest moment is always just before you start.", "Stephen King"],
  ["Presque tous les bons textes commencent par de premiers essais épouvantables.", "Almost all good writing begins with terrible first efforts.", "Anne Lamott"],
  ["Écrire, c'est conduire de nuit dans le brouillard. On ne voit pas plus loin que ses phares, mais on peut faire tout le trajet comme ça.", "Writing is like driving at night in the fog. You can only see as far as your headlights, but you can make the whole trip that way.", "E. L. Doctorow"],
  ["Commence à écrire, peu importe quoi. L'eau ne coule pas tant qu'on n'a pas ouvert le robinet.", "Start writing, no matter what. The water does not flow until the faucet is turned on.", "Louis L'Amour"],
  ["Le plus important, c'est de travailler. Rien d'autre ne compte que de s'asseoir chaque jour et d'essayer.", "The most important thing about art is to work. Nothing else matters except sitting down every day and trying.", "Steven Pressfield"],
  ["Oublie l'inspiration. L'habitude est plus fiable : elle te portera, que tu sois inspiré ou non.", "First forget inspiration. Habit is more dependable. Habit will sustain you whether you're inspired or not.", "Octavia E. Butler"],
  ["Voilà comment on fait : on s'assoit au clavier et on met un mot après l'autre jusqu'à ce que ce soit fini. C'est aussi simple, et aussi dur, que ça.", "This is how you do it: you sit down at the keyboard and you put one word after another until it's done. It's that easy, and that hard.", "Neil Gaiman"],
  ["Pas un jour sans une ligne.", "Not a day without a line.", "Devise d'Émile Zola", "Émile Zola's motto"],
];
let splashing = false;
function splash() {
  const el = $("#splash");
  if (sessionStorage.gySplash) return;   // une fois par ouverture (pas en revenant sur l'app déjà ouverte)
  sessionStorage.gySplash = "1";
  splashing = true;
  let i = Math.floor(Math.random() * QUOTES.length);
  if (String(i) === localStorage.gyQuote) i = (i + 1 + Math.floor(Math.random() * (QUOTES.length - 1))) % QUOTES.length;
  localStorage.gyQuote = i;
  const q = QUOTES[i], en = EN(), txt = en ? q[1] : q[0];
  $("#s-q").textContent = en ? `“${txt}”` : `« ${txt} »`;
  $("#s-a").textContent = en ? (q[3] || q[2]) : q[2];
  $("#s-ver").textContent = ST.snap && ST.snap.v ? "Version " + ST.snap.v : "";
  $("#s-tap").textContent = L("Touche pour passer", "Tap to skip");
  el.hidden = false;
  const wait = setTimeout(() => el.classList.add("wait"), 1500);
  let gone = false;
  const finish = () => {   // l'anneau se referme, puis l'écran s'efface sur le tableau de bord
    if (gone) return; gone = true; clearTimeout(wait); clearTimeout(auto);
    el.classList.remove("wait"); el.classList.add("done");
    setTimeout(() => { el.classList.add("out"); splashing = false; animate(); setTimeout(() => { el.hidden = true; }, 650); }, 950);
  };
  const auto = setTimeout(finish, 2500 + txt.split(/\s+/).length * 220);   // le temps de lire la citation
  el.onclick = finish;
}

// pastille de l'icône : pages qui restent à écrire aujourd'hui (arrondi au-dessus), suit l'avancée en direct
function setBadge() {
  try {
    if (!navigator.setAppBadge || !ST.snap || !ST.snap.day) return;
    const v = view(), per = olPer(v) || 1, n = Math.ceil(Math.max(0, (v.target || 0) - (v.done || 0)) * per - 0.005);   // outline : en minutes
    n > 0 ? navigator.setAppBadge(n) : navigator.clearAppBadge();
  } catch (_) {}
}
// avancée du jour déposée par le PC (branche « live », toutes les minutes quand les pages bougent) : sans notification
let liveAt = 0;
async function pullLive() {
  if (!ST.gh || !ST.snap || !ST.snap.ln || Date.now() - liveAt < 60e3 || !navigator.onLine) return;
  liveAt = Date.now();
  try {
    const r = await gh("/contents/live.txt?ref=live", {headers: {"Accept": "application/vnd.github.raw"}});
    if (!r.ok) return;
    const o = await unseal(await r.text());
    if (!o || o.err || (o.ts || 0) <= (ST.snap.ts || 0)) return;
    const c = await caches.open("gy-state"), m = await c.match("state"), st = m ? await m.json() : {log: []};
    if ((o.ts || 0) <= ((st.snap || {}).ts || 0)) return;
    st.snap = o; await c.put("state", new Response(JSON.stringify(st), {headers: {"Content-Type": "application/json"}}));
    if (!WR.open) render(); else { ST.snap = o; setBadge(); }
  } catch (_) {}
}
setInterval(() => { if (!document.hidden) pullLive(); }, 120e3);

async function render() {
  await loadState();
  setBadge();
  setTimeout(pullLive, 800);
  if (WR.open) { if ($("#wpg")) return; WR.open = null; }   // en pleine écriture : on ne touche pas à l'éditeur
  setTimeout(syncUp, 1500);   // scènes pas encore déposées : on retente à chaque ouverture
  splash();
  if (!standalone() && isIOS) return installScreen();
  if (!localStorage.gySub && !ST.got) return standalone() ? pairScreen() : installScreen();
  board();
}

if ("serviceWorker" in navigator) {
  const had = !!navigator.serviceWorker.controller;   // nouvelle version installée : on recharge, sauf en pleine écriture ou dessin
  navigator.serviceWorker.register("sw.js", {updateViaCache: "none"}).then(r => document.addEventListener("visibilitychange", () => { if (!document.hidden) r.update().catch(() => {}); }));
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (had && !WR.open && !DR.open) location.reload(); });
  navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.gy === "update") render(); });
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && document.readyState !== "loading") render(); });
setInterval(() => { const p = document.querySelector(".pill"); if (!document.hidden && p && ST.snap) p.lastChild.textContent = ago(ST.snap.ts); }, 60000);
addEventListener("DOMContentLoaded", render);   // write.js et draw.js sont chargés après ce fichier
