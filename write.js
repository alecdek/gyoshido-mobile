// Gyoshido sur iPhone : écrire des scènes comme dans Final Draft, puis les envoyer au PC (Wi-Fi de la maison).
// Un seul bloc éditable (le clavier ne se ferme jamais en changeant d'élément) ; chaque ligne est un <p data-t="…">.
// s Scene Heading · a Action · c Character · p Parenthetical · d Dialogue · t Transition
const WR = {open: null, cur: null, last: 0, saveT: 0};
const ELS = [["s", () => L("Scène", "Scene")], ["a", () => L("Action", "Action")], ["c", () => L("Perso", "Char.")],
  ["p", () => "( )"], ["d", () => L("Dialogue", "Dialog.")], ["t", () => L("Trans.", "Trans.")]];
const PH = {s: () => L("INT. LIEU - JOUR", "INT. PLACE - DAY"), a: () => L("Action", "Action"), c: () => L("PERSONNAGE", "CHARACTER"),
  p: () => L("(ton)", "(beat)"), d: () => L("Dialogue", "Dialogue"), t: () => L("CUT TO:", "CUT TO:")};
// Entrée en fin de ligne : l'élément suivant, comme dans Final Draft
const NEXT = {s: "a", a: "a", c: "d", p: "d", d: "a", t: "s"};
// Entrée sur une ligne vide : on change d'élément sur place (double Entrée après un dialogue = nouveau personnage)
const EMPTY = {a: "c", c: "a", d: "a", p: "d", s: "a", t: "s"};

// ---------------------------------------------------------------- données (sur l'iPhone, hors ligne)
const docs = () => { try { return JSON.parse(localStorage.gyDocs || "{}"); } catch (_) { return {}; } };
const saveDocs = D => { localStorage.gyDocs = JSON.stringify(D); };
const projs = () => (ST.snap && ST.snap.pj) || [];
const projName = pid => (projs().find(p => p[0] === pid) || [0, L("Projet", "Project")])[1];
function wday() {   // jour d'écriture de Gyoshido (commence à 4 h par défaut)
  const d = new Date(Date.now() - ((ST.snap && ST.snap.dh) ?? 4) * 3600e3);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
// pages comme Final Draft (Courier 12, 55 lignes par page) : largeur de chaque élément en caractères, lignes vides avant
const COLS = {s: 61, a: 61, c: 38, p: 25, d: 35, t: 61}, GAP = {s: 1, a: 1, c: 1, p: 0, d: 0, t: 1};
function pagesOf(els) {
  let n = 0;
  els.forEach(([t, x], i) => {
    if (i) n += GAP[t] || 0;
    const w = COLS[t] || 61;
    (x || " ").split("\n").forEach(l => { n += Math.max(1, Math.ceil(l.length / w)); });
  });
  return n / 55;
}
const sent = d => ((ST.snap && ST.snap.mi) || {})[d.id] >= d.ver;       // arrivée dans Gyoshido sur le PC
const upped = d => d.up === d.ver;                                         // déposée sur GitHub
const stOf = d => sent(d) ? ["ok", L("Sur le PC", "On PC")] : upped(d) ? ["up", L("En route", "On its way")] : ["", L("En attente", "Waiting")];
const fpg = x => fp(x, x < 1 ? 2 : 1);
function titleOf(d) {
  const s = d.els.find(e => e[0] === "s" && e[1].trim());
  return s ? s[1].toUpperCase() : (d.els.find(e => e[1].trim()) || ["", L("Scène sans titre", "Untitled scene")])[1].slice(0, 60);
}

// ---------------------------------------------------------------- liste des scènes (onglet Écrire)
function writeTab() {
  const D = Object.values(docs()).sort((a, b) => b.upd - a.upd), P = projs();
  const todo = D.filter(d => !sent(d)).length;
  const ln = ST.snap && ST.snap.ln;
  const head = `<div class="card"><h2>${L("Écrire", "Write")}<span class="r">${L("comme dans Final Draft", "like in Final Draft")}</span></h2>
    ${P.length ? `<button class="btn" onclick="newDoc(${P[0][0]})">＋ ${L("Nouvelle scène", "New scene")} · ${esc(P[0][1])}</button>
      ${P.length > 1 ? `<div class="pjs">${P.slice(1).map(p => `<button onclick="newDoc(${p[0]})">＋ ${esc(p[1])}</button>`).join("")}</div>` : ""}`
      : `<div style="color:var(--dim)">${L("La liste de tes projets arrivera avec la prochaine notification de Gyoshido.", "Your projects will arrive with Gyoshido's next notification.")}</div>`}
  </div>`;
  const gh = ST.gh, wait = D.filter(d => !upped(d)).length;
  const send = !gh ? `<div class="card send"><div class="hint">${L("Pour envoyer tes scènes à Gyoshido sur le PC, ajoute la clé GitHub dans Gyoshido sur le PC (Réglages → Notifications → iPhone). Elle arrivera ici par notification.",
      "To send your scenes to Gyoshido on the PC, add the GitHub key in Gyoshido on the PC (Settings → Notifications → iPhone). It will arrive here by notification.")}</div></div>`
    : D.length ? `<div class="card send"><div class="hint">${wait ? (navigator.onLine ? L("Envoi en cours…", "Sending…") : L(`${wait} scène${wait > 1 ? "s" : ""} partira${wait > 1 ? "ont" : ""} dès que le réseau revient.`, `${wait} scene${wait > 1 ? "s" : ""} will go as soon as you're online.`))
      : L("Tout est envoyé. Gyoshido range les pages dans « <i>scénario</i> – iPhone.fdx » et les compte dans ta journée, même si le PC est éteint pour l'instant.",
          "All sent. Gyoshido files the pages in “<i>script</i> – iPhone.fdx” and counts them in your day, even if the PC is off for now.")}</div></div>` : "";
  const list = D.map(d => `<div class="doc" onclick="openDoc('${d.id}')">
      <div class="dt">${esc(titleOf(d))}</div>
      <div class="dm">${esc(projName(d.pid))} · ${fpg(pagesOf(d.els))} p · ${ago(d.upd / 1000)}
        <span class="st ${stOf(d)[0]}">${stOf(d)[1]}</span></div></div>`).join("");
  return head + send + (D.length ? `<div class="card">${list}</div>` : "");
}

function newDoc(pid) {
  const D = docs(), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  D[id] = {id, pid, els: [["s", ""]], ver: Date.now(), created: Date.now(), upd: Date.now(), days: {}};
  saveDocs(D);
  openDoc(id);
}

// ---------------------------------------------------------------- éditeur
function openDoc(id) {
  const d = docs()[id]; if (!d) return;
  WR.open = id; WR.last = 0;
  nav.hidden = true;
  document.body.classList.add("writing");
  app.innerHTML = `<div class="wtop"><button onclick="closeDoc()">‹ ${L("Scènes", "Scenes")}</button>
      <div class="wmid"><b>${esc(projName(d.pid))}</b><span id="wpg"></span></div>
      <button onclick="docMenu()">•••</button></div>
    <div id="ed" contenteditable="true" autocapitalize="sentences" spellcheck="true">${d.els.map(([t, x]) => para(t, x)).join("")}</div>
    <div class="wpad"></div>`;
  let bar = $("#wbar");
  if (!bar) { bar = document.createElement("div"); bar.id = "wbar"; document.body.appendChild(bar); }
  bar.hidden = false;
  const ed = $("#ed");
  ed.addEventListener("beforeinput", onBefore);
  ed.addEventListener("input", onInput);
  document.addEventListener("selectionchange", onSel);
  bindBar(bar);
  updPages();
  const last = ed.lastElementChild;
  if (last && !d.els.some(e => e[1])) setTimeout(() => caretIn(last, 0), 60);   // scène neuve : clavier tout de suite
  else setTimeout(() => { scrollTo(0, 0); }, 0);
  onSel();
}
function closeDoc() {
  flushSave();
  WR.open = null;
  document.removeEventListener("selectionchange", onSel);
  document.body.classList.remove("writing");
  const bar = $("#wbar"); if (bar) bar.hidden = true;
  // une scène laissée vide disparaît
  const D = docs(); for (const k in D) if (!D[k].els.some(e => e[1].trim())) delete D[k]; saveDocs(D);
  TAB = sessionStorage.gyTab = "write";
  render();
  syncUp();
}
function docMenu() {
  const d = docs()[WR.open]; if (!d) return;
  const P = projs();
  sheet(`<h3>${esc(titleOf(d))}</h3>
    ${P.length > 1 ? `<div class="lbl">${L("Projet", "Project")}</div>${P.map(p => `<button class="opt${p[0] === d.pid ? " on" : ""}" onclick="moveDoc(${p[0]})">${esc(p[1])}</button>`).join("")}` : ""}
    <button class="opt danger" onclick="delDoc()">${L("Supprimer la scène", "Delete scene")}</button>`);
}
function sheet(html) {
  let s = $("#sheet");
  if (!s) { s = document.createElement("div"); s.id = "sheet"; document.body.appendChild(s); }
  s.innerHTML = `<div class="sh-bg" onclick="sheetClose()"></div><div class="sh">${html}<button class="opt" onclick="sheetClose()">${L("Fermer", "Close")}</button></div>`;
  s.hidden = false;
  document.activeElement && document.activeElement.blur && document.activeElement.blur();
}
function sheetClose() { const s = $("#sheet"); if (s) s.hidden = true; }
function moveDoc(pid) {
  const D = docs(), d = D[WR.open]; d.pid = pid; d.ver = Date.now(); saveDocs(D);
  sheetClose(); $(".wmid b").textContent = projName(pid);
}
function delDoc() {
  if (!confirm(L("Supprimer cette scène ? (Elle sera aussi retirée du fichier iPhone sur le PC au prochain envoi.)", "Delete this scene? (It will also leave the PC's iPhone file at the next send.)"))) return;
  const D = docs(); delete D[WR.open]; saveDocs(D);
  const del = JSON.parse(localStorage.gyDel || "[]"); del.push(WR.open); localStorage.gyDel = JSON.stringify(del.slice(-200));
  sheetClose(); WR.open = null; closeDoc();
}

const para = (t, x) => `<p data-t="${t}"${x ? "" : ` class="e" data-ph="${esc(PH[t]())}"`}>${x ? esc(x) : "<br>"}</p>`;
const ed = () => $("#ed");
function curP() {
  const s = getSelection(); if (!s.rangeCount) return null;
  let n = s.getRangeAt(0).startContainer;
  while (n && n !== ed()) { if (n.nodeName === "P" && n.parentNode === ed()) return n; n = n.parentNode; }
  return null;
}
function caretOff(p) {   // position du curseur dans le texte de la ligne
  const s = getSelection(), r = s.getRangeAt(0), pre = document.createRange();
  pre.selectNodeContents(p); pre.setEnd(r.startContainer, r.startOffset);
  return pre.toString().length;
}
function caretIn(p, off) {
  ed().focus({preventScroll: true});
  const s = getSelection(), r = document.createRange();
  const tn = [...p.childNodes].find(n => n.nodeType === 3);
  if (tn) r.setStart(tn, Math.min(off, tn.length)); else r.setStart(p, 0);
  r.collapse(true); s.removeAllRanges(); s.addRange(r);
  keepCaret();
}
const txt = p => p.textContent;
function setType(p, t, keepText) {
  if (!p) return;
  const was = p.dataset.t; p.dataset.t = t;
  // parenthèse : Final Draft les met tout seul
  if (t === "p" && !txt(p).trim()) { p.textContent = "()"; p.classList.remove("e"); caretIn(p, 1); }
  else if (was === "p" && t !== "p" && /^\(\)?$/.test(txt(p))) { p.innerHTML = "<br>"; caretIn(p, 0); }
  else if (!keepText && t === "p" && !/^\(/.test(txt(p))) { const o = caretOff(p); p.textContent = "(" + txt(p) + ")"; caretIn(p, o + 1); }
  markEmpty(p);
  changed();
  onSel();
}
function markEmpty(p) {
  const e = !txt(p);
  p.classList.toggle("e", e);
  if (e) { p.dataset.ph = PH[p.dataset.t] ? PH[p.dataset.t]() : ""; if (!p.firstChild) p.innerHTML = "<br>"; }
}
function newPara(after, t, text) {
  const p = document.createElement("p");
  p.dataset.t = t;
  if (text) p.textContent = text; else p.innerHTML = "<br>";
  after.after(p); markEmpty(p);
  return p;
}

function onBefore(e) {
  const p = curP();
  if (e.inputType === "insertParagraph" || e.inputType === "insertLineBreak") {
    e.preventDefault();
    if (!p) return;
    const t = p.dataset.t, s = getSelection();
    if (!s.isCollapsed) s.deleteFromDocument();
    let off = caretOff(p), all = txt(p);
    // ligne vide : on change d'élément sur place
    if (!all.trim() || (t === "p" && /^\(\s*\)$/.test(all))) { setType(p, EMPTY[t] || "a", true); if (t === "p") { p.innerHTML = "<br>"; markEmpty(p); caretIn(p, 0); } return; }
    // personnage : complète le nom commencé (un seul candidat)
    if (t === "c" && off === all.length) { const m = suggest(p); if (m.length === 1 && m[0] !== all.toUpperCase()) { p.textContent = m[0]; off = m[0].length; } }
    if (t === "p" && off >= all.length - 1 && !/\)$/.test(all)) { p.textContent = all + ")"; off = all.length + 1; }
    else if (t === "p" && off === all.length - 1 && /\)$/.test(all)) off = all.length;   // Entrée juste avant « ) »
    const before = txt(p).slice(0, off), rest = txt(p).slice(off);
    if (rest) p.textContent = before;
    markEmpty(p);
    const n = newPara(p, rest ? t : (NEXT[t] || "a"), rest);
    caretIn(n, 0);
    changed(); onSel();
    return;
  }
  if (e.inputType === "insertFromPaste" || e.inputType === "insertFromDrop") {
    const data = (e.dataTransfer && e.dataTransfer.getData("text/plain")) || "";
    if (!data.includes("\n") || !p) return;   // une seule ligne : collage normal
    e.preventDefault();
    const lines = data.replace(/\r/g, "").split("\n");
    document.execCommand("insertText", false, lines.shift());
    let at = curP(), prev = at.dataset.t;
    for (const l of lines) { const t = guess(l, prev); at = newPara(at, t, l.trim()); prev = t; }
    caretIn(at, txt(at).length); changed();
  }
}
function guess(l, prev) {   // type d'une ligne collée
  const x = l.trim();
  if (/^(INT|EXT|INT\.?\/EXT|I\/E|EXT\.?\/INT)[\. ]/i.test(x)) return "s";
  if (/^\(.*\)$/.test(x) && /[cdp]/.test(prev)) return "p";
  if (/^[A-ZÀ-ÖØ-Þ ]+:$/.test(x) || /^(FADE|FONDU|CUT TO)/.test(x)) return "t";
  if (x && x === x.toUpperCase() && /[A-ZÀ-Þ]/.test(x) && x.length < 35 && !/[.!?]$/.test(x)) return "c";
  if (/[cp]/.test(prev) && x) return "d";
  return "a";
}
function onInput() {
  const E = ed();
  // le navigateur peut glisser des <div>, du texte nu ou des <br> : on remet des <p> propres
  [...E.childNodes].forEach(n => {
    if (n.nodeName === "P") return;
    if (n.nodeType === 3 && !n.textContent.trim()) return n.remove();
    const p = document.createElement("p"); p.dataset.t = "a";
    if (n.nodeType === 3) p.textContent = n.textContent; else p.textContent = n.textContent || "";
    n.replaceWith(p); markEmpty(p);
  });
  if (!E.firstElementChild) { E.innerHTML = para("s", ""); caretIn(E.firstElementChild, 0); }
  const p = curP();
  if (p) {
    const t = p.dataset.t, x = txt(p);
    // reconnaissance automatique : INT./EXT. → scène, « ( » sous un perso → parenthèse, « … TO: » → transition
    if (t !== "s" && /^(int|ext|i\/e|int\.?\/ext|ext\.?\/int)[\. ]/i.test(x)) setType(p, "s", true);
    else if ((t === "a" || t === "d") && x === "(" && p.previousElementSibling && /[cd]/.test(p.previousElementSibling.dataset.t)) { p.textContent = "()"; p.dataset.t = "p"; caretIn(p, 1); }
    else if (t === "a" && /^[A-ZÀ-Þ ]{3,}(TO|À|SUR)\s?:$/.test(x)) setType(p, "t", true);
    markEmpty(p);
    // tout le paragraphe dans un seul nœud texte (le curseur reste simple à placer)
    if (p.childNodes.length > 1 && x) { const o = caretOff(p); p.textContent = x; caretIn(p, o); }
  }
  changed(); onSel();
}
function changed() {
  clearTimeout(WR.saveT); WR.saveT = setTimeout(flushSave, 350);
  const now = Date.now();
  WR.mins = (WR.mins || 0) + (WR.last && now - WR.last < 120e3 ? (now - WR.last) / 60e3 : 0);
  WR.last = now;
  updPages();
}
function readEls() { return [...ed().children].map(p => [p.dataset.t || "a", txt(p).replace(/\u00a0/g, " ")]); }
function flushSave() {
  clearTimeout(WR.saveT);
  if (!WR.open || !ed()) return;
  const D = docs(), d = D[WR.open]; if (!d) return;
  const els = readEls();
  if (JSON.stringify(els) !== JSON.stringify(d.els)) {
    d.els = els; d.ver = Date.now(); d.upd = Date.now();
    const day = wday(), cur = d.days[day] || [0, 0];
    d.days[day] = [Math.round(pagesOf(els) * 1000) / 1000, Math.round((cur[1] + (WR.mins || 0)) * 10) / 10];
    WR.mins = 0;
    saveDocs(D);
    clearTimeout(WR.upT); WR.upT = setTimeout(syncUp, 4000);
  }
}
function updPages() { const w = $("#wpg"); if (w) w.textContent = " · " + fpg(pagesOf(readEls())) + " p"; }

// ---------------------------------------------------------------- barre au-dessus du clavier
function suggest(p) {
  const t = p.dataset.t, x = txt(p).trim().toUpperCase();
  if (t === "c") {
    const D = docs(), d = D[WR.open], known = new Map();
    const pj = projs().find(q => q[0] === d.pid);
    // personnages : ceux du scénario sur le PC, puis ceux déjà écrits ici (les plus récents d'abord)
    const here = [...ed().querySelectorAll('p[data-t="c"]')].filter(q => q !== p).map(q => txt(q).trim().toUpperCase().replace(/\s*\(.*$/, "")).reverse();
    [...here, ...(pj ? pj[2] : [])].forEach(n => n && known.set(n, 1));
    // celui qui a parlé avant-dernier d'abord : l'échange continue
    const order = [...known.keys()];
    // l'échange continue : celui qui a parlé avant le dernier d'abord, le dernier à parler en dernier
    if (!x && here.length) {
      const prev = here.find(n => n !== here[0]);
      order.splice(order.indexOf(here[0]), 1); order.push(here[0]);
      if (prev) { order.splice(order.indexOf(prev), 1); order.unshift(prev); }
    }
    return order.filter(n => n.startsWith(x) && n !== x).slice(0, 8);
  }
  if (t === "s") {
    if (!x) return ["INT. ", "EXT. ", "INT./EXT. "];
    if (/ - $/.test(txt(p)) || / -$/.test(txt(p))) return EN() ? ["DAY", "NIGHT", "CONTINUOUS", "LATER"] : ["JOUR", "NUIT", "CONTINU", "PLUS TARD"];
    const locs = new Set([...ed().querySelectorAll('p[data-t="s"]')].filter(q => q !== p).map(q => txt(q).toUpperCase().replace(/\s+-\s+.*$/, "")));
    return [...locs].filter(l => l.startsWith(x) && l !== x).slice(0, 5).map(l => l + " - ");
  }
  if (t === "t" && !x) return EN() ? ["CUT TO:", "FADE OUT.", "DISSOLVE TO:"] : ["CUT TO:", "FONDU AU NOIR.", "FONDU ENCHAÎNÉ :"];
  if (t === "p" && /^\(\)?$/.test(txt(p))) return EN() ? ["beat", "O.S.", "V.O.", "to Marc"] : ["un temps", "off", "voix off", "à voix basse"];
  return [];
}
function applySug(v) {
  const p = curP(); if (!p) return;
  const t = p.dataset.t;
  if (t === "c") {   // nom choisi → ligne de dialogue, prête à écrire
    p.textContent = v; markEmpty(p);
    const n = p.nextElementSibling && p.nextElementSibling.dataset.t === "d" && !txt(p.nextElementSibling) ? p.nextElementSibling : newPara(p, "d", "");
    caretIn(n, 0);
  } else if (t === "s") {
    const cur = txt(p), base = /^(INT|EXT)/i.test(v) ? "" : /- ?$/.test(cur) ? cur.replace(/ ?- ?$/, " - ") : "";
    p.textContent = (base || "") + v; markEmpty(p); caretIn(p, txt(p).length);
  } else if (t === "p") { p.textContent = "(" + v + ")"; markEmpty(p); caretIn(p, txt(p).length - 1); }
  else { p.textContent = v; markEmpty(p); const n = newPara(p, "s", ""); caretIn(n, 0); }
  changed(); onSel();
}
function bindBar(bar) {
  const act = e => {
    const b = e.target.closest("button"); if (!b) return;
    e.preventDefault();   // le clavier reste ouvert, le curseur ne bouge pas
    if (b.dataset.t) { const p = curP() || WR.cur; if (p) { setType(p, b.dataset.t); } }
    else if (b.dataset.s != null) applySug(b.dataset.s);
    else if (b.dataset.k === "hide") ed().blur();
  };
  bar.ontouchstart = e => { if (e.target.closest("button")) { act(e); } };
  bar.onmousedown = e => { if (!("ontouchstart" in window)) act(e); else e.preventDefault(); };
}
function onSel() {
  if (!WR.open) return;
  const bar = $("#wbar"), p = curP();
  if (p) WR.cur = p;
  const cp = p || WR.cur, t = cp ? cp.dataset.t : "a";
  ed().querySelectorAll("p.cur").forEach(q => q !== cp && q.classList.remove("cur"));
  if (cp) cp.classList.add("cur");
  const sg = cp ? suggest(cp) : [];
  const html = `${sg.length ? `<div class="sug">${sg.map(v => `<button data-s="${esc(v)}">${esc(v.trim())}</button>`).join("")}</div>` : ""}
    <div class="els">${ELS.map(([k, l]) => `<button data-t="${k}" class="${k === t ? "on" : ""}">${l()}</button>`).join("")}<button data-k="hide" aria-label="${L("Fermer le clavier", "Hide keyboard")}">⌄</button></div>`;
  if (bar.innerHTML !== html) bar.innerHTML = html;
  placeBar();
}
function placeBar() {   // juste au-dessus du clavier (visualViewport)
  const bar = $("#wbar"); if (!bar || bar.hidden) return;
  const vv = window.visualViewport, kb = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
  bar.style.transform = `translateY(${-kb}px)`;
  bar.classList.toggle("kb", kb > 60);
  keepCaret();
}
function keepCaret() {   // la ligne en cours ne passe jamais sous la barre / le clavier
  const s = getSelection(); if (!s.rangeCount || !WR.open) return;
  let r = s.getRangeAt(0).getBoundingClientRect();
  if (!r.height) { const p = curP(); if (p) r = p.getBoundingClientRect(); else return; }
  const vv = window.visualViewport, bottom = (vv ? vv.height + vv.offsetTop : innerHeight) - ($("#wbar") ? $("#wbar").offsetHeight : 0) - 14;
  const top = (vv ? vv.offsetTop : 0) + 70;
  if (r.bottom > bottom) scrollBy({top: r.bottom - bottom, behavior: "smooth"});
  else if (r.top < top) scrollBy({top: r.top - top, behavior: "smooth"});
}
if (window.visualViewport) { visualViewport.addEventListener("resize", placeBar); visualViewport.addEventListener("scroll", placeBar); }
document.addEventListener("visibilitychange", () => { if (document.hidden) flushSave(); });
addEventListener("pagehide", flushSave);

// ---------------------------------------------------------------- envoi (GitHub, branche « inbox » du dépôt)
// Chaque scène = un fichier inbox/<id>.txt, chiffré (AES-GCM, clé « lt » de Gyoshido) : le dépôt est public.
// Gyoshido sur le PC relève la branche au démarrage puis toutes les 3 min. Une scène supprimée = un fichier « del ».
async function seal(obj) {
  const z = new Uint8Array(await new Response(new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  const key = await crypto.subtle.importKey("raw", unb64u(ST.snap.ln[2]), "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: "AES-GCM", iv}, key, z));
  const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
  return b64uBig(all);
}
async function gh(path, opt = {}) {
  const [repo, tok] = ST.gh;
  return fetch(`https://api.github.com/repos/${repo}${path}`, {...opt, cache: "no-store",
    headers: {"Authorization": "Bearer " + tok, "Accept": "application/vnd.github+json", ...(opt.body ? {"Content-Type": "application/json"} : {})}});
}
async function putFile(id, text) {
  const shas = JSON.parse(localStorage.gySha || "{}"), path = `/contents/inbox/${id}.txt`;
  const body = sha => JSON.stringify({message: "scène", branch: "inbox", content: btoa(text), ...(sha ? {sha} : {})});
  let r = await gh(path, {method: "PUT", body: body(shas[id])});
  if (r.status === 404 || r.status === 422) {   // branche absente, ou fichier déjà là : on regarde où on en est
    const cur = await gh(path + "?ref=inbox");
    if (cur.ok) r = await gh(path, {method: "PUT", body: body((await cur.json()).sha)});
    else {
      const main = await (await gh("/git/ref/heads/main")).json();
      await gh("/git/refs", {method: "POST", body: JSON.stringify({ref: "refs/heads/inbox", sha: main.object.sha})});
      r = await gh(path, {method: "PUT", body: body()});
    }
  } else if (r.status === 409) {
    const cur = await gh(path + "?ref=inbox");
    if (cur.ok) r = await gh(path, {method: "PUT", body: body((await cur.json()).sha)});
  }
  if (!r.ok) throw new Error("GitHub " + r.status);
  shas[id] = (await r.json()).content.sha; localStorage.gySha = JSON.stringify(shas);
}
async function syncUp() {
  if (WR.syncing || !ST.gh || !(ST.snap && ST.snap.ln) || !navigator.onLine) return;
  WR.syncing = true;
  try {
    for (const id of JSON.parse(localStorage.gyDel || "[]")) {
      await putFile(id, await seal({del: [id]}));
      localStorage.gyDel = JSON.stringify(JSON.parse(localStorage.gyDel || "[]").filter(x => x !== id));
    }
    for (const d0 of Object.values(docs())) {
      if (upped(d0) || !d0.els.some(e => e[1].trim())) continue;
      const d = {id: d0.id, pid: d0.pid, ver: d0.ver, created: d0.created, els: d0.els, days: d0.days};
      await putFile(d.id, await seal({docs: [d]}));
      const D = docs(); if (D[d.id] && D[d.id].ver === d.ver) { D[d.id].up = d.ver; saveDocs(D); }
    }
    WR.err = null;
  } catch (e) { WR.err = String(e.message || e); }
  WR.syncing = false;
  if (!WR.open && TAB === "write" && !document.hidden) board();
}
addEventListener("online", syncUp);
function b64uBig(b) { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
