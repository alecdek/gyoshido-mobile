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

// niveaux : chaque page écrite (à vie) rapporte de l'expérience ; niveau n atteint à 2,5·n·(n+1) pages
const TITLES_FR = ["Page blanche", "Gribouilleur", "Stagiaire", "Rédacteur", "Script-doctor", "Scénariste", "Auteur", "Showrunner", "Auteur culte", "Légende"];
const TITLES_EN = ["Blank page", "Doodler", "Intern", "Staff writer", "Script doctor", "Screenwriter", "Author", "Showrunner", "Cult author", "Legend"];
function level(total) {
  let n = 0; while (2.5 * (n + 1) * (n + 2) <= total) n++;
  const lo = 2.5 * n * (n + 1), hi = 2.5 * (n + 1) * (n + 2);
  return {n: n + 1, title: (EN() ? TITLES_EN : TITLES_FR)[Math.min(n, 9)], into: total - lo, need: hi - lo};
}
const RATING_C = {AAA: "#30D158", AA: "#7ee25a", A: "#A6FF00", BBB: "#FFD60A", BB: "#FF9F0A", B: "#FF6B3D", CCC: "#FF453A"};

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
    <p>${L("Rappels, deadlines, Bourse et paris : les notifications de Gyoshido, même PC éteint.", "Reminders, deadlines, the Market and bets: Gyoshido's notifications, even with the PC off.")}</p></div>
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
    <p>${L("Une seule fois, iPhone et PC sur le même Wi-Fi.", "Just once, with the iPhone and PC on the same Wi-Fi.")}</p></div>
  <div class="card">
    <div class="step"><span class="n">1</span><div>${L("Sur le PC : <b>Gyoshido → Réglages → Notifications → Relier un iPhone</b>", "On the PC: <b>Gyoshido → Settings → Notifications → Link an iPhone</b>")}</div></div>
    <div class="step"><span class="n">2</span><div>${L("Tape le code affiché :", "Type the code shown:")}</div></div>
    <input class="code" id="code" maxlength="11" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX">
    <button class="btn" id="go">${L("Autoriser les notifications et relier", "Allow notifications and link")}</button>
    <div class="err" id="err">${esc(msg || "")}</div>
    <div class="note">${L("Une page du PC s'ouvre pour confirmer : touche « OK » pour revenir.", "A page from the PC opens to confirm: tap “Done” to come back.")}</div>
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
  if (raw.length !== 10 || [...raw].some(c => !B32.includes(c))) { err.textContent = L("Le code fait 10 caractères (lettres et chiffres).", "The code is 10 characters (letters and digits)."); return; }
  if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    err.textContent = L("Notifications indisponibles ici : ouvre Gyoshido depuis l'écran d'accueil (iOS 16.4 ou plus récent).", "Notifications aren't available here: open Gyoshido from the Home Screen (iOS 16.4 or later)."); return;
  }
  const perm = await Notification.requestPermission();   // tout de suite : iOS exige le geste de l'utilisateur
  if (perm !== "granted") { err.textContent = L("Notifications refusées : Réglages iPhone → Notifications → Gyoshido.", "Notifications denied: iPhone Settings → Notifications → Gyoshido."); return; }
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
    err.textContent = L("Échec : ", "Failed: ") + (e.message || e);
  }
}

// ---------------------------------------------------------------- tableau de bord
function header() {
  const s = ST.snap || {}, old = s.ts && Date.now() / 1000 - s.ts > 3 * 3600;
  return topBar(s.ts ? `<span class="pill${old ? " old" : ""}"><i></i>${ago(s.ts)}</span>` : "");
}

function ring(done, tgt) {
  const R = 100, C = 2 * Math.PI * R, pct = tgt ? Math.min(1, done / tgt) : 0, over = tgt && done > tgt ? Math.min(1, done / tgt - 1) : 0;
  return `<div class="ring"><svg viewBox="0 0 236 236"><defs>
      <linearGradient id="rg" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A84FF"/><stop offset=".55" stop-color="#5E7BFF"/><stop offset="1" stop-color="#BF5AF2"/></linearGradient>
      <linearGradient id="rg2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#30D158"/><stop offset="1" stop-color="#A6FF00"/></linearGradient></defs>
    <circle cx="118" cy="118" r="${R}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="22"/>
    <circle class="arc" data-to="${(C * (1 - pct)).toFixed(1)}" cx="118" cy="118" r="${R}" fill="none" stroke="url(#rg)" stroke-width="22" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}"/>
    ${over ? `<circle class="arc" data-to="${(C * (1 - over)).toFixed(1)}" cx="118" cy="118" r="${R}" fill="none" stroke="url(#rg2)" stroke-width="22" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}"/>` : ""}
    </svg><div class="in"><div class="big num" data-count="${done}">0</div><div class="of">/ ${fp(tgt)} ${L("pages", "pages")}</div>
    <div class="pct">${Math.round((tgt ? done / tgt : 0) * 100)} %</div></div></div>`;
}

function todayTab() {
  const s = ST.snap || {}, done = s.done || 0, tgt = s.target || 0, left = Math.max(0, tgt - done), ok = tgt && !left;
  const lv = level(s.total || 0), b = s.bourse, rating = b && b.rating;
  const w7 = s.w7 || [], days = EN() ? ["S", "M", "T", "W", "T", "F", "S"] : ["D", "L", "M", "M", "J", "V", "S"];
  const metToday = ok;
  const me = b && b.board ? b.board.findIndex(r => r.me) : -1, ahead = me > 0 ? b.board[me - 1] : null;
  const quests = [
    {i: "✍️", t: L(`Écrire ${fp(tgt)} p aujourd'hui`, `Write ${fp(tgt)} p today`), v: tgt ? done / tgt : 0, x: `${fp(done)}/${fp(tgt)}`},
    {i: "🔥", t: s.streak ? L(`Garder ta série de ${s.streak} jours`, `Keep your ${s.streak}-day streak`) : L("Lancer une série", "Start a streak"), v: metToday ? 1 : 0, x: metToday ? "✓" : "0/1"},
    s.debt ? {i: "💳", t: L(`Rembourser ta dette (${fp(s.debt)} p)`, `Pay off your debt (${fp(s.debt)} p)`), v: s.base && tgt > s.base ? Math.min(1, Math.max(0, done - s.base) / (tgt - s.base)) : 0,
      x: `${Math.round(Math.min(1, s.base && tgt > s.base ? Math.max(0, done - s.base) / (tgt - s.base) : 0) * 100)} %`} : null,
    ahead ? {i: "🏁", t: L(`Dépasser ${ahead.n}`, `Overtake ${ahead.n}`), v: Math.max(0, 1 - (ahead.px - b.board[me].px) / 5), x: `−${fp(ahead.px - b.board[me].px, 2)}`} : null,
  ].filter(Boolean);
  return `
  <div class="card lvl">
    <div class="badge"><svg viewBox="0 0 54 60"><defs><linearGradient id="bg" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A84FF"/><stop offset=".55" stop-color="#5E7BFF"/><stop offset="1" stop-color="#BF5AF2"/></linearGradient></defs>
      <path d="M27 2 L51 15.5 V44.5 L27 58 L3 44.5 V15.5 Z" fill="url(#bg)" stroke="rgba(255,255,255,.35)" stroke-width="1.5"/></svg><b>${lv.n}</b></div>
    <div style="flex:1;min-width:0"><div class="t">${lv.title}</div>
      <div class="s num">${L("Niveau", "Level")} ${lv.n} · ${fp(lv.into)} / ${fp(lv.need)} p ${L("vers le niveau", "to level")} ${lv.n + 1}</div>
      <div class="xp"><i data-w="${Math.min(100, lv.into / lv.need * 100).toFixed(1)}%"></i></div></div>
  </div>
  <div class="card hero${ok ? " done" : ""}">
    ${ring(done, tgt)}
    <div class="goal">${ok ? L("Objectif atteint ! 🎉", "Goal reached! 🎉") : tgt ? L(`Encore ${fp(left)} p`, `${fp(left)} pages to go`) : L("Jour de repos", "Rest day")}
      <small>${esc(s.proj || "")}${s.mins ? ` · ${s.mins >= 60 ? fp(s.mins / 60) + " h" : s.mins + " min"} ${L("dans Final Draft", "in Final Draft")}` : ""}</small></div>
  </div>
  <div class="tiles">
    <div class="tile"><div class="k"><span class="flame">🔥</span>${L("Série", "Streak")}</div><div class="v num">${s.streak || 0}<small>${L("j", "d")}</small></div>
      <div class="s">${L("Record", "Best")} ${Math.max(s.best || 0, s.streak || 0)} ${L("jours", "days")}</div></div>
    <div class="tile"><div class="k">💳 ${L("Dette", "Debt")}</div><div class="v num" style="color:${s.debt ? "var(--orange)" : "var(--green)"}">${fp(s.debt || 0)}<small>p</small></div>
      <div class="s">${rating ? `<span class="medal" style="background:${RATING_C[rating] || "#888"};height:20px;min-width:0;font-size:12px;border-radius:6px;padding:0 6px">${rating}</span> ` : ""}${s.debt && s.rate ? `${Math.round(s.rate * 100)} %/${L("nuit", "night")}` : L("rien à rembourser", "nothing owed")}</div></div>
  </div>
  ${w7.length ? `<div class="card"><h2>${L("7 derniers jours", "Last 7 days")}<span class="r num">${fp((s.week || [0])[0])} / ${fp((s.week || [0, 0])[1])} p ${L("cette semaine", "this week")}</span></h2>
    <div class="week">${w7.map(([d, p, m]) => { const dd = new Date(d + "T12:00"); return `<div><div class="d">${days[dd.getDay()]}</div>
      <div class="dot${m ? " met" : p > 0 ? " part" : ""}${d === today() ? " today" : ""}">${m ? "✓" : ""}</div><div class="p num">${p > 0 ? fp(p) : "·"}</div></div>`; }).join("")}</div></div>` : ""}
  <div class="card"><h2>${L("Quêtes du jour", "Daily quests")}<span class="r">${quests.filter(q => q.v >= 1).length}/${quests.length}</span></h2>
    ${quests.map(q => `<div class="quest${q.v >= 1 ? " ok" : ""}"><div class="qi">${q.v >= 1 ? "✅" : q.i}</div><div style="flex:1;min-width:0"><div class="t">${q.t}</div>
      <div class="bar"><i data-w="${Math.min(100, q.v * 100).toFixed(1)}%" style="width:0"></i></div></div><div class="x num">${q.x}</div></div>`).join("")}</div>`;
}

function bourseTab() {
  const b = (ST.snap || {}).bourse;
  if (!b || !b.board || !b.board.length) return `<div class="card empty">${L("La Bourse apparaîtra à la prochaine notification.", "The Market will show up with the next notification.")}</div>`;
  const bd = b.board, me = bd.findIndex(r => r.me), top3 = [bd[1], bd[0], bd[2]];
  const ahead = me > 0 ? bd[me - 1] : null, behind = bd[me + 1];
  return `<div class="card">
    <h2>${L("Classement", "Leaderboard")}<span class="r">${L("rang", "rank")} ${me + 1}/${bd.length}</span></h2>
    <div class="podium">${top3.map((r, i) => r ? `<div class="pod p${[2, 1, 3][i]}${r.me ? " me" : ""}" style="--c:${esc(r.c || "#5E7BFF")}">
      <div class="av">${esc(r.tk)}</div><div class="nm">${r.me ? L("Toi", "You") : esc(r.n)}</div><div class="px num">${fp(r.px, 2)}</div>
      <div class="stand">${["🥈", "🥇", "🥉"][i]}</div></div>` : "<div></div>").join("")}</div>
    ${bd.map((r, i) => `<div class="row${r.me ? " me" : ""}"><span class="rk">${i + 1}</span><span class="tk" style="color:${r.me ? "#fff" : esc(r.c || "#a1a1a6")}">${esc(r.tk)}</span>
      <span class="n">${r.me ? L("Toi", "You") : esc(r.n)}</span><span class="px num">${fp(r.px, 2)}</span>
      <span class="ch num ${r.ch >= 0 ? "up-c" : "dn-c"}">${r.ch >= 0 ? "▲" : "▼"} ${fp(Math.abs(r.ch * 100))} %</span></div>`).join("")}
    <div class="chase">${ahead ? L(`🏁 <b>${fp(ahead.px - bd[me].px, 2)}</b> points derrière ${esc(ahead.n)}. Chaque page te rapproche.`, `🏁 <b>${fp(ahead.px - bd[me].px, 2)}</b> points behind ${esc(ahead.n)}. Every page gets you closer.`)
      : L(`👑 En tête${behind ? ` avec <b>${fp(bd[me].px - behind.px, 2)}</b> points d'avance sur ${esc(behind.n)}` : ""}.`, `👑 In the lead${behind ? ` by <b>${fp(bd[me].px - behind.px, 2)}</b> points over ${esc(behind.n)}` : ""}.`)}</div>
  </div>
  ${b.rating ? `<div class="card" style="display:flex;align-items:center;gap:14px"><span class="medal" style="background:${RATING_C[b.rating] || "#888"};height:44px;min-width:62px;font-size:19px;border-radius:14px">${b.rating}</span>
    <div><div style="font:700 16px var(--round)">${L("Note de crédit", "Credit rating")}</div><div style="color:var(--dim);font-size:13.5px">${ST.snap.debt ? L(`Dette ${fp(ST.snap.debt)} p · ${Math.round((ST.snap.rate || 0) * 100)} % d'intérêts par nuit`, `Debt ${fp(ST.snap.debt)} p · ${Math.round((ST.snap.rate || 0) * 100)}% interest per night`) : L("Aucune dette : note maximale.", "No debt: top rating.")}</div></div></div>` : ""}`;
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
  ["feed", () => L("Fil", "Feed"), `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4"/></svg>`],
];

function board() {
  const unseen = ST.log.filter(n => n.ts > +(localStorage.gySeen || 0)).length;
  nav.hidden = false;
  nav.innerHTML = TABS.map(([k, l, ic]) => `<button class="${k === TAB ? "on" : ""}" data-k="${k}">${ic}${l()}${k === "feed" && unseen && TAB !== "feed" ? `<span class="nb">${unseen}</span>` : ""}</button>`).join("");
  nav.querySelectorAll("button").forEach(b => b.onclick = () => { TAB = sessionStorage.gyTab = b.dataset.k; scrollTo(0, 0); board(); });
  const s = ST.snap || {};
  const waiting = !ST.got ? `<div class="card"><h2>${L("Presque prêt", "Almost there")}</h2><div style="color:var(--dim)">${L("Liaison envoyée. La première notification de Gyoshido remplira ce tableau de bord.", "Link sent. Gyoshido's first notification will fill this dashboard.")}</div>
    <button class="lnk" onclick="pairScreen()">${L("Recommencer la liaison", "Link again")}</button></div>` : "";
  const stale = s.ts && Date.now() / 1000 - s.ts > 3 * 3600 ? `<div class="warn">⏳ ${L("Dernières nouvelles du PC", "Last news from the PC")} ${ago(s.ts)}${s.day && s.day !== today() ? L(" (un autre jour)", " (another day)") : ""}.</div>` : "";
  app.innerHTML = header() + `<div class="page">${waiting}${stale}${s.ts ? {today: todayTab, bourse: bourseTab, feed: feedTab}[TAB]() : TAB === "feed" ? feedTab() : ""}</div>`;
  if (!splashing) animate();   // sinon : au moment où l'écran de chargement s'efface
}

function animate() {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    document.querySelectorAll(".arc[data-to]").forEach((c, i) => setTimeout(() => c.style.strokeDashoffset = c.dataset.to, i * 700));
    document.querySelectorAll("[data-w]").forEach(e => e.style.width = e.dataset.w);
    document.querySelectorAll("[data-count]").forEach(e => {
      const to = +e.dataset.count, t0 = performance.now();
      const f = t => { const k = Math.min(1, (t - t0) / 1200), v = to * (1 - Math.pow(1 - k, 3)); e.textContent = fp(v); if (k < 1) requestAnimationFrame(f); };
      requestAnimationFrame(f);
    });
  }));
  const s = ST.snap || {};
  if (TAB === "today" && s.target && s.done >= s.target && s.day === today() && localStorage.gyConf !== today()) {
    localStorage.gyConf = today(); setTimeout(confetti, 900);
  }
}

function confetti() {
  const box = document.createElement("div"); box.className = "conf";
  const cols = ["#0A84FF", "#5E7BFF", "#BF5AF2", "#30D158", "#FFD60A", "#FF375F"];
  for (let i = 0; i < 70; i++) {
    const c = document.createElement("i");
    c.style.cssText = `left:${Math.random() * 100}%;background:${cols[i % cols.length]};animation-delay:${Math.random() * .5}s;--dx:${(Math.random() - .5) * 160}px;--r:${Math.random() * 720 - 360}deg`;
    box.appendChild(c);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 3200);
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

async function render() {
  await loadState();
  splash();
  if (!standalone() && isIOS) return installScreen();
  if (!localStorage.gySub && !ST.got) return standalone() ? pairScreen() : installScreen();
  board();
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js");
  navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.gy === "update") render(); });
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
setInterval(() => { const p = document.querySelector(".pill"); if (!document.hidden && p && ST.snap) p.lastChild.textContent = ago(ST.snap.ts); }, 60000);
render();
