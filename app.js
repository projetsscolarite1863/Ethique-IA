{
/* Éthique IA, le club : version publique (GitHub Pages + Google Sheets) */
const ANNEE = {debut: "2026-12-01", fin: "2027-07-01", nom: "2026-2027"};
const API = (window.ETHIA_API || "").trim();
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $ = s => document.querySelector(s);
const view = $("#view");

/* ---------- État ---------- */
const S = {cours: [], joueurs: {}, scores: [], messages: [], soutiensL: [], ready: false, err: "", seg: "semaine", segCours: "c01", quiz: null, repondA: null, prof: ""};
let ME = null;
try { ME = JSON.parse(localStorage.getItem("ethia-moi") || "null"); } catch (e) {}
try { S.prof = sessionStorage.getItem("ethia-prof") || ""; } catch (e) {}
const saveMe = () => { try { localStorage.setItem("ethia-moi", JSON.stringify(ME)); } catch (e) {} };

/* ---------- Temps (Europe/Paris) ---------- */
function parisYMD(t) {
  const p = new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit"}).formatToParts(new Date(t));
  const g = k => p.find(x => x.type === k).value;
  return g("year") + "-" + g("month") + "-" + g("day");
}
function semaine(t) { // la semaine commence le lundi à 8 h, heure de Paris
  const d = new Date(parisYMD(new Date(t).getTime() - 8 * 3600e3) + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}
const dansAnnee = t => { const y = parisYMD(t); return y >= ANNEE.debut && y <= ANNEE.fin; };
const fmtDate = t => new Date(t).toLocaleDateString("fr-FR", {timeZone: "Europe/Paris", day: "numeric", month: "long"});
const fmtDH = t => new Date(t).toLocaleString("fr-FR", {timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});

/* ---------- Réseau ---------- */
async function charger() {
  if (!API) { S.err = "L'enregistrement des scores n'est pas encore activé."; S.ready = true; return; }
  try {
    const r = await fetch(API + "?t=" + Date.now());
    const d = await r.json();
    if (!d.ok) throw new Error(d.erreur || "réponse invalide");
    S.joueurs = Object.fromEntries((d.joueurs || []).map(j => [j.id, j]));
    S.scores = d.scores || []; S.messages = d.messages || []; S.soutiensL = d.soutiens || [];
    S.err = "";
  } catch (e) { console.warn(e); S.err = "Le classement et les échanges sont momentanément indisponibles."; }
  S.ready = true;
}
async function envoyer(action, data) {
  if (!API) throw new Error("Enregistrement non activé.");
  const body = Object.assign({action}, ME ? {id: ME.id, cle: ME.cle} : {}, data);
  const r = await fetch(API, {method: "POST", headers: {"Content-Type": "text/plain;charset=utf-8"}, body: JSON.stringify(body)});
  const d = await r.json();
  if (!d.ok) throw new Error(d.erreur || "Erreur");
  return d;
}
function toast(t) { const d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3000); }

/* ---------- Données dérivées ---------- */
const publie = c => !c.publieLe || Date.parse(c.publieLe) <= Date.now();
const cours = () => S.cours.filter(publie).sort((a, b) => (a.numero || 0) - (b.numero || 0));
const coursSemaine = () => { const l = cours(); return l[l.length - 1]; };
const pseudo = id => (S.joueurs[id] && S.joueurs[id].pseudo) || "Anonyme";
function resultats(id) { // par cours : premier, meilleur, meilleurT, sem{}
  const out = {};
  for (const s of S.scores) if (s.j === id) {
    const r = out[s.c] || (out[s.c] = {premier: s, meilleur: -1, meilleurT: "", essais: 0, sem: {}});
    if (Date.parse(s.t) < Date.parse(r.premier.t)) r.premier = s;
    if (s.s > r.meilleur) { r.meilleur = s.s; r.meilleurT = s.t; }
    const k = semaine(s.t); r.sem[k] = Math.max(r.sem[k] || 0, s.s);
    r.essais++;
  }
  return out;
}
function classement(mode, coursId) {
  const sem = semaine(Date.now()), rows = [];
  for (const id of Object.keys(S.joueurs)) {
    let pts = 0, n = 0, last = 0;
    for (const [c, r] of Object.entries(resultats(id))) {
      const v = mode === "semaine" ? r.sem[sem] : mode === "annee" ? (dansAnnee(r.meilleurT) ? r.meilleur : undefined) : (c === coursId ? r.meilleur : undefined);
      if (v !== undefined) { pts += v; n++; last = Math.max(last, Date.parse(r.meilleurT) || 0); }
    }
    if (n) rows.push({id, pseudo: pseudo(id), pts, n, last});
  }
  return rows.sort((a, b) => b.pts - a.pts || a.last - b.last);
}
function champions() {
  const parSem = {}, cur = semaine(Date.now()), out = {};
  for (const id of Object.keys(S.joueurs)) for (const r of Object.values(resultats(id))) for (const [k, v] of Object.entries(r.sem)) { parSem[k] = parSem[k] || {}; parSem[k][id] = (parSem[k][id] || 0) + v; }
  for (const [k, m] of Object.entries(parSem)) if (k < cur) { const best = Math.max(...Object.values(m)); for (const [id, v] of Object.entries(m)) if (v === best && best > 0) out[id] = (out[id] || 0) + 1; }
  return out;
}
const messages = () => S.messages.slice().sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
function soutiens() { const c = {}; for (const s of S.soutiensL) c[s.idee] = (c[s.idee] || 0) + 1; return c; }
const jeSoutiens = idee => ME && S.soutiensL.some(s => s.j === ME.id && s.idee === idee);
const inscrit = () => !!(ME && ME.id && S.joueurs[ME.id]);

/* ---------- Badges ---------- */
const BADGES = [
  {id: "premier", nom: "Premier pas", d: "Terminer un premier QCM", f: r => Object.keys(r).length >= 1},
  {id: "parfait", nom: "Sans faute", d: "Obtenir 10/10 à un QCM", f: r => Object.values(r).some(x => x.meilleur === 10)},
  {id: "assidu", nom: "Assidu", d: "Tous les QCM publiés terminés", f: r => cours().length > 0 && cours().every(c => r[c.id])},
  {id: "perseverant", nom: "Persévérant", d: "Améliorer son score en refaisant un QCM", f: r => Object.values(r).some(x => x.meilleur > x.premier.s)},
  {id: "curieux", nom: "Curieux", d: "Ouvrir une ressource « Pour aller plus loin »", f: (r, id) => id === (ME && ME.id) && !!(ME && ME.curieux)},
  {id: "debat", nom: "Débatteur", d: "Publier 3 messages dans les échanges", f: (r, id) => S.messages.filter(m => m.j === id && m.lieu !== "idees").length >= 3},
  {id: "idee", nom: "Force de proposition", d: "Proposer un sujet de cours", f: (r, id) => S.messages.some(m => m.j === id && m.lieu === "idees")},
  {id: "regulier", nom: "Régulier", d: "Faire des QCM sur 3 semaines différentes", f: r => new Set(Object.values(r).flatMap(x => Object.keys(x.sem))).size >= 3},
  {id: "champion", nom: "Meilleur de la semaine", d: "Finir premier d'une semaine", f: (r, id) => !!champions()[id]},
  {id: "expert", nom: "Expert IA", d: "Moyenne d'au moins 8/10 sur 3 QCM ou plus", f: r => { const v = Object.values(r); return v.length >= 3 && v.reduce((a, b) => a + b.meilleur, 0) / v.length >= 8; }}
];
function badgesDe(id) { if (!id || !S.joueurs[id]) return []; const r = resultats(id); return BADGES.filter(b => { try { return b.f(r, id); } catch (e) { return false; } }); }
function medaille(b, on) {
  const hue = {premier: "#c8371e", parfait: "#d4a017", assidu: "#1d6b3a", perseverant: "#7a4dc8", curieux: "#1f6fb2", debat: "#c8371e", idee: "#d4a017", regulier: "#1d6b3a", champion: "#d4a017", expert: "#141210"}[b.id];
  return `<div class="bdg ${on ? "pop" : "off"}"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M20 40l-6 20 12-6 6 8 4-22z" fill="#8f2714"/><path d="M44 40l6 20-12-6-6 8-4-22z" fill="#c8371e"/><circle cx="32" cy="28" r="22" fill="${hue}"/><circle cx="32" cy="28" r="16" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2"/><path d="M24 28l6 6 10-12" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><b>${esc(b.nom)}</b><small>${esc(b.d)}</small></div>`;
}

/* ---------- Vues ---------- */
const route = () => (location.hash || "#accueil").slice(1);
function render() {
  const r = route();
  document.querySelectorAll("nav.tabs a").forEach(a => a.classList.toggle("on", r === a.dataset.r || (a.dataset.r === "cours" && r.startsWith("cours"))));
  $("#me").innerHTML = inscrit() ? `<b>${esc(ME.pseudo)}</b><br>${badgesDe(ME.id).length} badge(s)` : `<a href="#inscription">S'inscrire</a>`;
  if (r === "inscription") return vInscription();
  if (r === "prof") return vProf();
  if (r.startsWith("cours-")) return vCours(r.slice(6));
  ({cours: vListe, classement: vClassement, idees: vIdees, badges: vBadges}[r] || vAccueil)();
}
function bandeau() {
  if (!S.ready) return `<p class="note">Chargement du classement…</p>`;
  if (S.err) return `<div class="warn">${esc(S.err)} Les cours et les QCM restent disponibles.</div>`;
  if (!inscrit()) return `<div class="warn">Choisissez un pseudo pour apparaître au classement et participer aux échanges. <a href="#inscription">S'inscrire</a></div>`;
  return "";
}
function vInscription() {
  if (inscrit()) {
    view.innerHTML = `<div class="pan"><h1>Votre compte</h1><p>Vous êtes inscrit avec le pseudo <b>${esc(ME.pseudo)}</b>.</p><p>Votre <b>code de récupération</b>, à garder pour retrouver votre pseudo sur un autre appareil :</p><input type="text" readonly id="code" value="${esc(ME.cle)}"><div class="row" style="margin-top:10px"><button class="btn alt" id="cpc">Copier le code</button><button class="btn alt" id="out">Se déconnecter de cet appareil</button></div><p class="note" id="n"></p></div>`;
    $("#cpc").onclick = async () => { try { await navigator.clipboard.writeText(ME.cle); $("#n").textContent = "Code copié."; } catch (e) { $("#code").select(); } };
    $("#out").onclick = () => { if ($("#out").dataset.s) { ME = null; saveMe(); location.hash = "#accueil"; render(); } else { $("#out").dataset.s = 1; $("#out").textContent = "Confirmer : avez-vous noté votre code ?"; } };
    return;
  }
  view.innerHTML = `<div class="pan hero pop"><span class="k">Bienvenue</span><h1>Choisissez votre pseudo</h1><p>Il apparaîtra dans les classements et les échanges, visibles par toute personne qui a le lien. N'utilisez pas votre vrai nom : c'est la minimisation des données vue au cours 3.</p></div>
  <form class="pan" id="fIns"><label for="ps"><b>Pseudo</b> (3 à 20 caractères : lettres, chiffres, - et _)</label><input type="text" id="ps" maxlength="20" autocomplete="off" required><p class="note" id="psErr"></p><button class="btn red">C'est parti</button></form>
  <form class="pan" id="fCo"><h2>Déjà inscrit sur un autre appareil ?</h2><label for="ps2">Pseudo</label><input type="text" id="ps2" maxlength="20" autocomplete="off" required><label for="cl2">Code de récupération</label><input type="text" id="cl2" autocomplete="off" required><p class="note" id="coErr"></p><button class="btn alt">Me reconnecter</button></form>`;
  $("#fIns").onsubmit = async e => {
    e.preventDefault();
    const v = $("#ps").value.trim();
    if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(v)) { $("#psErr").textContent = "Pseudo invalide."; return; }
    const a = new Uint8Array(18); crypto.getRandomValues(a);
    const cle = Array.from(a, x => x.toString(16).padStart(2, "0")).join("");
    $("#psErr").textContent = "Inscription…";
    try { const d = await envoyer("inscription", {pseudo: v, cle, id: undefined}); ME = {id: d.id, pseudo: v, cle}; saveMe(); await charger(); location.hash = "#inscription"; render(); toast("Bienvenue " + v + " ! Notez votre code de récupération."); }
    catch (er) { $("#psErr").textContent = er.message; }
  };
  $("#fCo").onsubmit = async e => {
    e.preventDefault();
    try { const d = await envoyer("connexion", {pseudo: $("#ps2").value.trim(), cle: $("#cl2").value.trim(), id: undefined}); ME = {id: d.id, pseudo: d.pseudo, cle: $("#cl2").value.trim()}; saveMe(); await charger(); location.hash = "#accueil"; render(); }
    catch (er) { $("#coErr").textContent = er.message; }
  };
}
function vProf() {
  view.innerHTML = `<div class="pan"><h1>Mode enseignant</h1><p>Entrez le code défini dans le programme Google (propriété CODE_PROF) pour afficher les boutons de suppression des messages.</p><form id="fP"><input type="text" id="cp" autocomplete="off" value="${esc(S.prof)}"><p class="note" id="pn"></p><button class="btn red">Valider</button></form></div>`;
  $("#fP").onsubmit = async e => {
    e.preventDefault(); const c = $("#cp").value.trim();
    try { await envoyer("verifierProf", {code: c, id: undefined, cle: undefined}); S.prof = c; try { sessionStorage.setItem("ethia-prof", c); } catch (er) {} $("#pn").textContent = "Mode enseignant activé pour cette session."; }
    catch (er) { S.prof = ""; $("#pn").textContent = "Code incorrect."; }
  };
}
function carteCours(c) {
  const r = inscrit() && resultats(ME.id)[c.id];
  const done = r ? `<span class="tag ok">QCM : ${r.meilleur}/10</span>` : `<span class="tag new">QCM à faire</span>`;
  return `<a class="card" href="#cours-${esc(c.id)}"><span class="num">Cours ${esc(c.numero)}</span> · <span class="note">${c.publieLe ? "publié le " + esc(fmtDate(c.publieLe)) : ""}</span><h3>${esc(c.titre)}</h3><p class="note">${esc(c.sousTitre || "")}</p>${done}</a>`;
}
/* ---------- Motivation : série, objectif, défi du jour ---------- */
const DEFI_KEY = "ethia-defis";
function defisLocaux() { try { return JSON.parse(localStorage.getItem(DEFI_KEY) || "{}"); } catch (e) { return {}; } }
function hashJour(ymd) { let h = 0; for (const ch of ymd) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }
function defiDuJour() { // même question pour tout le monde le même jour
  const all = []; for (const c of cours()) (c.qcm || []).forEach((q, i) => all.push({c, q, i}));
  if (!all.length) return null;
  const j = parisYMD(Date.now()); return Object.assign({jour: j}, all[hashJour(j) % all.length]);
}
function joursActifs() {
  const set = new Set(Object.keys(defisLocaux()));
  if (inscrit()) { for (const x of S.scores) if (x.j === ME.id) set.add(parisYMD(x.t)); for (const m of S.messages) if (m.j === ME.id) set.add(parisYMD(m.t)); }
  return set;
}
function serieJours() {
  const set = joursActifs(); let n = 0; const d = new Date(parisYMD(Date.now()) + "T12:00:00Z");
  if (!set.has(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() - 1); // la série tient jusqu'à ce soir
  while (set.has(d.toISOString().slice(0, 10))) { n++; d.setUTCDate(d.getUTCDate() - 1); }
  return n;
}
function objectifSemaine() {
  const sem = semaine(Date.now()), c = coursSemaine();
  const qcm = !!(inscrit() && c && S.scores.some(x => x.j === ME.id && x.c === c.id && semaine(x.t) === sem));
  const defi = Object.keys(defisLocaux()).some(j => semaine(j + "T12:00:00Z") === sem);
  const debat = !!(inscrit() && S.messages.some(m => m.j === ME.id && semaine(m.t) === sem));
  return [[qcm, "Faire le QCM du cours de la semaine"], [defi, "Relever un défi du jour"], [debat, "Poser une question ou donner son avis"]];
}
const etoiles = sc => sc >= 10 ? 3 : sc >= 8 ? 2 : sc >= 5 ? 1 : 0;
const ETOILE = on => `<svg viewBox="0 0 24 24" class="et${on ? " on" : ""}" aria-hidden="true"><path d="M12 2l3 7h7l-5.5 4.5 2 7.5-6.5-4.5-6.5 4.5 2-7.5L2 9h7z"/></svg>`;
const ICO_FEU = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 5 1-2 1-5 0-9z"/></svg>`;
const ICO_ETOILE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 2l3 7h7l-5.5 4.5 2 7.5-6.5-4.5-6.5 4.5 2-7.5L2 9h7z"/></svg>`;
const ICO_OK = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>`;
const ICO_CADENAS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
const FORMES = ["▲", "◆", "●", "■"];
function melange(n, graine) { // ordre d'affichage des réponses : la bonne n'est jamais toujours au même endroit
  const o = [...Array(n).keys()]; let h = graine === undefined ? Math.random() * 4294967296 >>> 0 : graine;
  for (let i = n - 1; i > 0; i--) { h = (h * 1103515245 + 12345) >>> 0; const j = h % (i + 1); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}

function blocDefi() {
  const d = defiDuJour(); if (!d) return "";
  const fait = defisLocaux()[d.jour];
  const corps = fait
    ? `<div class="defi-fait">${fait.ok ? "Défi réussi aujourd'hui." : "Défi relevé aujourd'hui."} Revenez demain pour une nouvelle question.</div><div class="expl">${esc(d.q.e)}</div>`
    : `<div class="tuiles petit">${melange(d.q.c.length, hashJour(d.jour)).map((k, pos) => `<button class="tuile t${pos}" data-dk="${k}"><span class="f" aria-hidden="true">${FORMES[pos]}</span><span>${esc(d.q.c[k])}</span></button>`).join("")}</div><div id="defiEx"></div>`;
  return `<section class="pan defi" id="defi"><div class="defi-h"><span>Défi du jour · 1 question</span><a href="#cours-${esc(d.c.id)}">Cours ${esc(d.c.numero)}</a></div><div class="q">${esc(d.q.q)}</div>${corps}</section>`;
}
function bindDefi() {
  const d = defiDuJour(); if (!d) return;
  document.querySelectorAll("[data-dk]").forEach(b => b.onclick = () => {
    const k = +b.dataset.dk, ok = k === d.q.b;
    document.querySelectorAll("[data-dk]").forEach(x => { x.disabled = true; const kk = +x.dataset.dk; x.classList.add(kk === d.q.b ? "good" : kk === k ? "bad" : "fade"); });
    const all = defisLocaux(); all[d.jour] = {ok, c: d.c.id, i: d.i}; try { localStorage.setItem(DEFI_KEY, JSON.stringify(all)); } catch (e) {}
    $("#defiEx").innerHTML = `<div class="verdict ${ok ? "ok" : "ko"}"><b>${ok ? "Bravo !" : "Pas tout à fait."}</b> ${esc(d.q.e)}</div>`;
    const ser = $("#chipSerie"); if (ser) ser.lastChild.textContent = " " + serieJours() + " j";
    toast(ok ? "Défi réussi : votre série continue" : "Défi relevé : votre série continue");
  });
}
function parcours() {
  const r = inscrit() ? resultats(ME.id) : {}, cs = cours(), cur = coursSemaine();
  const futur = S.cours.filter(c => !publie(c)).sort((a, b) => Date.parse(a.publieLe) - Date.parse(b.publieLe))[0];
  const li = cs.map(c => {
    const x = r[c.id], est = c === cur;
    const pastille = x ? `<span class="pt ok">${ICO_OK}</span>` : `<span class="pt ${est ? "cur" : "todo"}">${esc(c.numero)}</span>`;
    const sous = x ? `${x.meilleur}/10 <span class="ets">${[1, 2, 3].map(k => ETOILE(etoiles(x.meilleur) >= k)).join("")}</span>` : est ? `<b class="acc">Cours de la semaine · à faire</b>` : "QCM à faire";
    return `<li><a href="#cours-${esc(c.id)}">${pastille}<span class="pc"><b>${esc(c.numero)} · ${esc(c.titre)}</b><small>${sous}</small></span></a></li>`;
  });
  if (futur) li.push(`<li class="lock"><span class="pt lk">${ICO_CADENAS}</span><span class="pc"><b>${esc(futur.numero)} · ${esc(futur.titre)}</b><small>${esc(fmtDate(futur.publieLe))} à 8 h</small></span></li>`);
  return `<ol class="parcours">${li.join("")}</ol>`;
}
function vAccueil() {
  const c = coursSemaine(), sem = classement("semaine"), an = classement("annee");
  const rS = inscrit() ? sem.findIndex(x => x.id === ME.id) + 1 : 0;
  const pts = inscrit() ? (an.find(x => x.id === ME.id) || {pts: 0}).pts : 0;
  const cs = cours(), obj = objectifSemaine(), fait = obj.filter(o => o[0]).length;
  const derniers = messages().filter(m => m.lieu !== "idees").slice(-4).reverse();
  const reste = obj.find(o => !o[0]);
  const C = 2 * Math.PI * 15, arc = (fait / 3) * C;
  view.innerHTML = bandeau() + `<div class="grid two"><div>
  <div class="chips"><span class="chip feu" id="chipSerie" title="Jours d'affilée avec au moins une activité">${ICO_FEU} ${serieJours()} j</span><span class="chip pts" title="Points de l'année">${ICO_ETOILE} ${pts}</span>${rS ? `<span class="chip">n° ${rS} cette semaine</span>` : ""}</div>
  <section class="pan hero pop obj"><svg class="anneau" viewBox="0 0 36 36" role="img" aria-label="Objectif de la semaine : ${fait} sur 3"><circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" stroke-opacity=".2" stroke-width="4"/><circle cx="18" cy="18" r="15" fill="none" stroke="#ff7a5e" stroke-width="4" stroke-linecap="round" stroke-dasharray="${arc.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 18 18)"/><text x="18" y="21.5" text-anchor="middle" font-size="10" font-weight="800" fill="currentColor">${fait}/3</text></svg>
    <div><span class="k">Objectif de la semaine</span><h2>${fait === 3 ? "Objectif atteint, bravo !" : esc(reste[1])}</h2>
    <ul class="obj-l">${obj.map(o => `<li class="${o[0] ? "on" : ""}">${esc(o[1])}</li>`).join("")}</ul>
    <p class="note-h">Le classement de la semaine repart à zéro lundi à 8 h.</p></div></section>
  ${blocDefi()}
  ${c ? `<a class="btn red large" href="#cours-${esc(c.id)}">Cours de la semaine : ${esc(c.titre)}</a>` : ""}
  <h2 style="margin-top:18px">Votre parcours</h2>${parcours()}
  <p class="note">Un nouveau cours et son QCM (questionnaire à choix multiples) arrivent chaque lundi à 8 h. La série compte les jours d'affilée où vous faites un QCM, un défi ou un message.</p>
  </div><div>
  <section class="pan"><h2>Podium de la semaine</h2>${podium(sem)}<a href="#classement">Voir tous les classements</a></section>
  <section class="pan"><h2>Derniers échanges</h2>${derniers.length ? derniers.map(m => `<div class="msg"><div class="h"><b>${esc(pseudo(m.j))}</b> dans <a href="#cours-${esc(m.lieu)}">cours ${esc((cs.find(x => x.id === m.lieu) || {}).numero || "")}</a> · ${esc(fmtDH(m.t))}</div><div class="t">${esc(String(m.texte).slice(0, 160))}</div></div>`).join("") : `<p class="empty">Aucun message pour l'instant. Lancez le débat depuis un cours.</p>`}</section>
  <section class="pan"><h2>Inviter le groupe</h2><p>Copiez ce message et collez-le dans votre groupe WhatsApp.</p><textarea id="inv" readonly rows="3"></textarea><div class="row" style="margin-top:8px"><button class="btn red" id="cp">Copier le message</button></div><p class="note" id="cpN"></p></section>
  </div></div>`;
  bindDefi();
  const url = (window.ETHIA_LIEN || location.href.split("#")[0]);
  const txt = "Rejoignez le club Éthique IA : cours, QCM, classement et débats. Ouvrez ce lien et choisissez un pseudo : " + url;
  $("#inv").value = txt;
  $("#cp").onclick = async () => { try { await navigator.clipboard.writeText(txt); $("#cpN").textContent = "Message copié : collez-le dans WhatsApp."; } catch (e) { $("#inv").select(); $("#cpN").textContent = "Copiez le texte sélectionné."; } };
}
function podium(rows) {
  if (!rows.length) return `<p class="empty">Personne n'a encore joué cette semaine. La première place est libre !</p>`;
  return `<ol>${rows.slice(0, 3).map(r => `<li><b>${esc(r.pseudo)}</b> · ${r.pts} pts</li>`).join("")}</ol>`;
}
function vListe() { view.innerHTML = bandeau() + `<h1>Les cours</h1>` + cours().map(carteCours).join(""); }
function vCours(id) {
  const c = cours().find(x => x.id === id);
  if (!c) { view.innerHTML = S.cours.length ? `<p>Cours introuvable. <a href="#cours">Retour aux cours</a></p>` : `<p class="note">Chargement…</p>`; return; }
  const r = inscrit() && resultats(ME.id)[id];
  const ppt = /^ppt\/[\w.-]+\.pptx$/.test(c.ppt || "") ? c.ppt : "";
  view.innerHTML = bandeau() + `<p><a href="#cours">← Tous les cours</a></p>
  <section class="pan hero"><span class="k">Cours ${esc(c.numero)}</span><h1>${esc(c.titre)}</h1><p>${esc(c.sousTitre || "")}</p>
  <div class="row"><button class="btn" id="go">${r ? "Refaire le QCM" : "Faire le QCM (10 questions)"}</button>${ppt ? `<a class="btn alt" href="${esc(ppt)}" download>Télécharger le PowerPoint</a>` : ""}</div>
  ${r ? `<p>Votre meilleur score : <b>${r.meilleur}/10</b> (compte pour le classement) · ${r.essais} essai(s)</p>` : ""}</section>
  <div id="quiz"></div>
  <div class="grid two"><div>
  <section class="pan"><h2>Résumé</h2>${(c.resume || []).map(p => `<p>${esc(p)}</p>`).join("")}<h3>À retenir</h3><ul class="points">${(c.points || []).map(p => `<li><b>${esc(p.t)}.</b> ${esc(p.d)}</li>`).join("")}</ul>${ppt ? `<p class="note">Support complet : ${esc(c.pptNom || "PowerPoint")}.</p>` : ""}</section>
  <section class="pan" id="echanges"><h2>Questions et débat</h2><div id="fil"></div>${formMsg(id)}</section>
  </div><div>
  <section class="pan"><h2>Pour aller plus loin</h2><ul class="res">${(c.ressources || []).filter(x => /^https:\/\//.test(x.url || "")).map(x => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener" data-res>${esc(x.titre)}</a><small>${esc(x.type || "")} · ${esc(x.source || "")}</small></li>`).join("")}</ul><p class="note">${esc(c.verifie || "")} Certains liens sont en anglais.</p></section>
  </div></div>`;
  $("#go").onclick = () => demarrer(c);
  view.querySelectorAll("[data-res]").forEach(a => a.addEventListener("click", () => { if (ME && !ME.curieux) { ME.curieux = true; saveMe(); } }));
  renderFil(id); bindMsg(id);
}

/* ---------- QCM ---------- */
function demarrer(c) {
  const avant = inscrit() && resultats(ME.id)[c.id];
  S.quiz = {c, i: 0, rep: [], fini: false, serie: 0, record: avant ? avant.meilleur : -1, ordres: c.qcm.map(q => melange(q.c.length))};
  drawQuiz(); $("#quiz").scrollIntoView({behavior: "smooth"});
}
function drawQuiz() {
  const Q = S.quiz, box = $("#quiz"); if (!Q || !box) return;
  const n = Q.c.qcm.length;
  if (Q.fini) {
    const sc = Q.rep.filter(Boolean).length, e = etoiles(sc), rec = Q.record >= 0 && sc > Q.record;
    const msg = sc === 10 ? "Sans faute, bravo !" : rec ? "Nouveau record personnel !" : sc >= 7 ? "Très bon résultat." : sc >= 5 ? "C'est un bon début : relisez les points à retenir." : "Relisez le résumé et retentez : votre meilleur score compte pour le classement.";
    box.innerHTML = `<section class="jeu fin pop"><div class="k">Cours ${esc(Q.c.numero)} terminé</div><div class="ets grand">${[1, 2, 3].map(k => ETOILE(e >= k)).join("")}</div><div class="score">${sc}/10</div><p class="msgfin">${msg}</p>
    <div class="grille" aria-label="Vos réponses : vert = juste, rouge = faux">${Q.rep.map(x => `<i class="${x ? "v" : "r"}"></i>`).join("")}</div>
    <p class="sv" id="sv">${inscrit() ? "Enregistrement…" : `<a href="#inscription">Inscrivez-vous</a> pour que vos prochains scores comptent au classement.`}</p>
    <div class="row"><button class="btn red" id="again">Rejouer</button><a class="btn alt clair" href="#classement">Voir le classement</a></div></section>`;
    $("#again").onclick = () => demarrer(Q.c); return;
  }
  const q = Q.c.qcm[Q.i], rep = Q.rep.length > Q.i;
  box.innerHTML = `<section class="jeu pop">
  <div class="jeu-h"><button class="x" id="qx" aria-label="Quitter le QCM">✕</button><div class="prog"><i style="width:${Math.round((Q.i + (rep ? 1 : 0)) / n * 100)}%"></i></div><b>${Q.i + 1}/${n}</b></div>
  <div class="jeu-m"><span class="combo${Q.serie >= 2 ? " on" : ""}">${Q.serie >= 2 ? "Série de " + Q.serie + " bonnes réponses" : "Cours " + esc(Q.c.numero)}</span></div>
  <div class="q">${esc(q.q)}</div>
  <div class="tuiles">${Q.ordres[Q.i].map((k, pos) => `<button class="tuile t${pos}" data-k="${k}"><span class="f" aria-hidden="true">${FORMES[pos]}</span><span>${esc(q.c[k])}</span></button>`).join("")}</div>
  <div id="ex"></div></section>`;
  box.querySelectorAll(".tuile").forEach(b => b.onclick = () => repondre(+b.dataset.k));
  $("#qx").onclick = () => { S.quiz = null; box.innerHTML = ""; };
}
function repondre(k) {
  const Q = S.quiz, q = Q.c.qcm[Q.i];
  if (Q.rep.length > Q.i) return;
  const ok = k === q.b; Q.rep.push(ok); Q.serie = ok ? Q.serie + 1 : 0;
  const box = $("#quiz");
  box.querySelectorAll(".tuile").forEach(b => { b.disabled = true; const kk = +b.dataset.k; b.classList.add(kk === q.b ? "good" : kk === k ? "bad" : "fade"); });
  box.querySelector(".prog i").style.width = Math.round((Q.i + 1) / Q.c.qcm.length * 100) + "%";
  const c = box.querySelector(".combo"); if (Q.serie >= 2) { c.textContent = "Série de " + Q.serie + " bonnes réponses"; c.classList.add("on"); }
  $("#ex").innerHTML = `<div class="verdict ${ok ? "ok" : "ko"}"><b>${ok ? (Q.serie >= 3 ? "Bravo, série de " + Q.serie + " !" : "Bonne réponse !") : "Pas tout à fait. La bonne réponse est entourée."}</b><p>${esc(q.e)}</p><button class="btn" id="nx">${Q.i + 1 < Q.c.qcm.length ? "Question suivante" : "Voir mon score"}</button></div>`;
  $("#nx").focus({preventScroll: true});
  $("#ex").scrollIntoView({behavior: "smooth", block: "nearest"});
  $("#nx").onclick = () => { Q.i++; if (Q.i >= Q.c.qcm.length) { Q.fini = true; drawQuiz(); sauver(Q); } else drawQuiz(); $("#quiz").scrollIntoView({behavior: "smooth", block: "start"}); };
}
async function sauver(Q) {
  if (!inscrit()) return;
  const sc = Q.rep.filter(Boolean).length;
  try { await envoyer("score", {cours: Q.c.id, score: sc, reponses: Q.rep.map(x => x ? 1 : 0).join("")}); await charger(); const n = $("#sv"); if (n) n.textContent = "Score enregistré."; }
  catch (e) { const n = $("#sv"); if (n) n.textContent = "Score non enregistré : " + e.message; }
}

/* ---------- Messages ---------- */
function formMsg(lieu) {
  if (!inscrit()) return `<p class="note"><a href="#inscription">Choisissez un pseudo</a> pour participer.</p>`;
  return `<form id="fMsg"><p class="note" id="repInfo"></p><label for="txt" class="note">${lieu === "idees" ? "Votre proposition de sujet" : "Votre question ou votre avis"} (800 caractères max, sans données personnelles)</label><textarea id="txt" maxlength="800" required></textarea><div class="row" style="margin-top:8px"><button class="btn red" id="pub">Publier</button><button type="button" class="btn alt small hide" id="annRep">Annuler la réponse</button></div><p class="note" id="mErr"></p></form>`;
}
function bindMsg(lieu) {
  const f = $("#fMsg"); if (!f) return;
  S.repondA = null;
  $("#annRep").onclick = () => { S.repondA = null; $("#repInfo").textContent = ""; $("#annRep").classList.add("hide"); };
  f.onsubmit = async e => {
    e.preventDefault();
    const v = $("#txt").value.trim(); if (!v) return;
    $("#pub").disabled = true;
    try { await envoyer("message", {lieu, texte: v, rep: S.repondA || ""}); $("#txt").value = ""; S.repondA = null; await charger(); renderFil(lieu); $("#mErr").textContent = ""; }
    catch (er) { $("#mErr").textContent = er.message; }
    $("#pub").disabled = false;
  };
}
function ligneMsg(m, enfants) {
  return `<div class="msg"><div class="h"><b>${esc(pseudo(m.j))}</b><span>${esc(fmtDH(m.t))}</span>${ME && m.j === ME.id ? `<span class="tag">vous</span>` : ""}</div><div class="t">${esc(m.texte)}</div>
  <div class="row">${inscrit() ? `<button class="linkbtn" data-rep="${esc(m.id)}">Répondre</button>` : ""}${m.lieu === "idees" ? `<button class="linkbtn" data-sout="${esc(m.id)}">${jeSoutiens(m.id) ? "Je ne soutiens plus" : "Je soutiens"} (${soutiens()[m.id] || 0})</button>` : ""}${S.prof ? `<button class="linkbtn" data-del="${esc(m.id)}">Supprimer</button>` : ""}</div>
  ${enfants.length ? `<div class="rep">${enfants.map(x => ligneMsg(x, [])).join("")}</div>` : ""}</div>`;
}
function renderFil(lieu) {
  const box = $("#fil"); if (!box) return;
  const all = messages().filter(m => m.lieu === lieu), ids = new Set(all.map(m => m.id));
  const racines = all.filter(m => !m.rep || !ids.has(m.rep));
  if (lieu === "idees") { const s = soutiens(); racines.sort((a, b) => (s[b.id] || 0) - (s[a.id] || 0) || Date.parse(b.t) - Date.parse(a.t)); } else racines.reverse();
  box.innerHTML = racines.length ? racines.map(m => ligneMsg(m, all.filter(x => x.rep === m.id))).join("") : `<p class="empty">${lieu === "idees" ? "Aucune idée pour l'instant." : "Pas encore de message. Posez la première question !"}</p>`;
  box.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Confirmer la suppression"; return; }
    try { await envoyer("supprimer", {code: S.prof, message: b.dataset.del, id: undefined, cle: undefined}); await charger(); renderFil(lieu); toast("Message supprimé"); } catch (e) { toast(e.message); }
  });
  box.querySelectorAll("[data-rep]").forEach(b => b.onclick = () => { S.repondA = b.dataset.rep; const m = all.find(x => x.id === b.dataset.rep); $("#repInfo").textContent = "Réponse à " + pseudo(m && m.j) + " :"; $("#annRep").classList.remove("hide"); $("#txt").focus(); });
  box.querySelectorAll("[data-sout]").forEach(b => b.onclick = async () => {
    if (!inscrit()) { toast("Inscrivez-vous pour soutenir une idée"); return; }
    if (b.disabled) return;
    const idee = b.dataset.sout, avant = S.soutiensL.slice(), retire = jeSoutiens(idee);
    // Affichage immédiat, sans attendre le serveur (quelques secondes)
    S.soutiensL = retire ? S.soutiensL.filter(s => !(s.j === ME.id && s.idee === idee)) : S.soutiensL.concat([{j: ME.id, idee}]);
    renderFil(lieu);
    const nb = box.querySelector(`[data-sout="${CSS.escape(idee)}"]`); if (nb) { nb.disabled = true; nb.textContent += " · envoi…"; }
    try { await envoyer("soutien", {idee}); toast(retire ? "Soutien retiré" : "Soutien enregistré"); await charger(); }
    catch (e) { S.soutiensL = avant; toast(e.message); }
    renderFil(lieu);
  });
}

/* ---------- Classement, idées, badges ---------- */
function vClassement() {
  const cs = cours(), rows = classement(S.seg, S.segCours);
  const titre = {semaine: "Meilleur de la semaine", annee: "Meilleur de l'année " + ANNEE.nom, cours: "Classement par cours"}[S.seg];
  const champL = Object.entries(champions()).sort((a, b) => b[1] - a[1]);
  view.innerHTML = bandeau() + `<h1>${titre}</h1>
  <div class="seg"><button data-s="semaine" class="${S.seg === "semaine" ? "on" : ""}">Semaine</button><button data-s="annee" class="${S.seg === "annee" ? "on" : ""}">Année</button><button data-s="cours" class="${S.seg === "cours" ? "on" : ""}">Par cours</button></div>
  ${S.seg === "cours" ? `<div class="seg">${cs.map(c => `<button data-c="${esc(c.id)}" class="${S.segCours === c.id ? "on" : ""}">Cours ${esc(c.numero)}</button>`).join("")}</div>` : ""}
  <section class="pan">${rows.length ? `<table><thead><tr><th>Rang</th><th>Pseudo</th><th class="r">QCM</th><th class="r">Points</th></tr></thead><tbody>${rows.map((r, i) => `<tr class="${ME && r.id === ME.id ? "mine" : ""}"><td class="rank">${i + 1}</td><td>${esc(r.pseudo)}</td><td class="r">${r.n}</td><td class="r">${r.pts}</td></tr>`).join("")}</tbody></table>` : `<p class="empty">Aucun score pour l'instant.</p>`}
  <p class="note">Votre meilleur score à chaque QCM compte (10 points maximum par cours). Le classement de la semaine retient le meilleur score obtenu pendant la semaine, du lundi 8 h au lundi suivant 8 h (heure de Paris). À égalité, le premier à avoir atteint son score passe devant.</p></section>
  <section class="pan"><h2>Palmarès des semaines passées</h2>${champL.length ? `<ol>${champL.map(([id, n]) => `<li><b>${esc(pseudo(id))}</b> : ${n} semaine(s) en tête</li>`).join("")}</ol>` : `<p class="empty">Le premier palmarès sera établi lundi à 8 h.</p>`}</section>`;
  view.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { S.seg = b.dataset.s; vClassement(); });
  view.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { S.segCours = b.dataset.c; vClassement(); });
}
function vIdees() {
  view.innerHTML = bandeau() + `<h1>Boîte à idées</h1><p>Proposez un sujet pour un prochain cours et soutenez les idées des autres. Chaque jeudi, le thème du cours suivant est choisi en tenant compte de vos idées, des questions posées et des points les moins réussis aux QCM.</p>
  <section class="pan">${formMsg("idees")}</section><section class="pan"><h2>Idées proposées</h2><div id="fil"></div></section>`;
  renderFil("idees"); bindMsg("idees");
}
function vBadges() {
  const mine = new Set(inscrit() ? badgesDe(ME.id).map(b => b.id) : []);
  const top = classement("annee").slice(0, 10);
  view.innerHTML = bandeau() + `<h1>Vos badges</h1><p>${mine.size} sur ${BADGES.length} obtenus. Les badges récompensent la régularité, la curiosité et la participation, pas seulement les bonnes réponses.</p>
  <div class="badges">${BADGES.map(b => medaille(b, mine.has(b.id))).join("")}</div>
  <section class="pan" style="margin-top:16px"><h2>Les plus compétents en IA</h2>${top.length ? `<table><thead><tr><th>Rang</th><th>Pseudo</th><th class="r">Points</th><th class="r">Badges</th></tr></thead><tbody>${top.map((r, i) => `<tr class="${ME && r.id === ME.id ? "mine" : ""}"><td class="rank">${i + 1}</td><td>${esc(r.pseudo)}</td><td class="r">${r.pts}</td><td class="r">${badgesDe(r.id).length}</td></tr>`).join("")}</tbody></table>` : `<p class="empty">Aucun score pour l'instant.</p>`}</section>`;
}

/* ---------- Démarrage ---------- */
addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
render();
(async () => {
  try { const r = await fetch("cours.json?t=" + Date.now()); S.cours = (await r.json()).cours || []; } catch (e) { console.warn(e); }
  render();
  await charger(); render();
  setInterval(async () => {
    const a = document.activeElement;
    if (document.hidden || (S.quiz && !S.quiz.fini) || (a && (a.tagName === "TEXTAREA" || a.tagName === "INPUT"))) return;
    await charger(); render();
  }, 60000);
})();
}
