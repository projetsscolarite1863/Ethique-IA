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
function vAccueil() {
  const c = coursSemaine(), sem = classement("semaine"), an = classement("annee");
  const rS = inscrit() ? sem.findIndex(x => x.id === ME.id) + 1 : 0, rA = inscrit() ? an.findIndex(x => x.id === ME.id) + 1 : 0;
  const pts = inscrit() ? an.find(x => x.id === ME.id) : null;
  const cs = cours();
  const derniers = messages().filter(m => m.lieu !== "idees").slice(-4).reverse();
  view.innerHTML = bandeau() + `<div class="grid two"><div>
  <section class="pan hero pop"><svg class="pin" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" fill="#c8371e"/><circle cx="50" cy="50" r="26" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="4 6"/><circle cx="42" cy="42" r="8" fill="#fff" opacity=".35"/></svg>
    <span class="k">Cette semaine</span><h1>${c ? esc(c.titre) : "Chargement des cours…"}</h1><p>${c ? esc(c.sousTitre || "") : ""}</p>
    <div class="row">${c ? `<a class="btn" href="#cours-${esc(c.id)}">Ouvrir le cours</a>` : ""}<a class="btn alt" href="#classement">Classement</a></div>
    <div class="stats"><div class="stat"><b>${rS ? "n° " + rS : "–"}</b><span>rang de la semaine</span></div><div class="stat"><b>${rA ? "n° " + rA : "–"}</b><span>rang de l'année</span></div><div class="stat"><b>${pts ? pts.pts : 0}</b><span>points</span></div></div>
  </section>
  <h2>Tous les cours</h2>${cs.map(carteCours).join("")}
  <p class="note">Un nouveau cours et son QCM (questionnaire à choix multiples) arrivent chaque lundi à 8 h. Le classement de la semaine repart alors de zéro.</p>
  </div><div>
  <section class="pan"><h2>Podium de la semaine</h2>${podium(sem)}<a href="#classement">Voir tous les classements</a></section>
  <section class="pan"><h2>Derniers échanges</h2>${derniers.length ? derniers.map(m => `<div class="msg"><div class="h"><b>${esc(pseudo(m.j))}</b> dans <a href="#cours-${esc(m.lieu)}">cours ${esc((cs.find(x => x.id === m.lieu) || {}).numero || "")}</a> · ${esc(fmtDH(m.t))}</div><div class="t">${esc(String(m.texte).slice(0, 160))}</div></div>`).join("") : `<p class="empty">Aucun message pour l'instant. Lancez le débat depuis un cours.</p>`}</section>
  <section class="pan"><h2>Inviter le groupe</h2><p>Copiez ce message et collez-le dans votre groupe WhatsApp.</p><textarea id="inv" readonly rows="3"></textarea><div class="row" style="margin-top:8px"><button class="btn red" id="cp">Copier le message</button></div><p class="note" id="cpN"></p></section>
  </div></div>`;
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
function demarrer(c) { S.quiz = {c, i: 0, rep: [], fini: false}; drawQuiz(); $("#quiz").scrollIntoView({behavior: "smooth"}); }
function drawQuiz() {
  const Q = S.quiz, box = $("#quiz"); if (!Q || !box) return;
  if (Q.fini) {
    const sc = Q.rep.filter(Boolean).length;
    box.innerHTML = `<section class="pan pop"><h2>Score : ${sc}/10</h2><p>${sc === 10 ? "Sans faute, bravo !" : sc >= 7 ? "Très bon résultat." : sc >= 5 ? "C'est un bon début : relisez les points à retenir." : "Relisez le résumé et retentez : votre meilleur score compte pour le classement."}</p><p class="note" id="sv">${inscrit() ? "Enregistrement…" : `<a href="#inscription">Inscrivez-vous</a> pour que vos prochains scores comptent au classement.`}</p><div class="row"><button class="btn" id="again">Recommencer</button><a class="btn alt" href="#classement">Voir le classement</a></div></section>`;
    $("#again").onclick = () => demarrer(Q.c); return;
  }
  const q = Q.c.qcm[Q.i];
  box.innerHTML = `<section class="pan pop"><div class="note">Question ${Q.i + 1} sur ${Q.c.qcm.length}</div><div class="bar"><i style="width:${Math.round(Q.i / Q.c.qcm.length * 100)}%"></i></div>
  <div class="q">${esc(q.q)}</div>${q.c.map((t, k) => `<button class="ch" data-k="${k}">${esc(t)}</button>`).join("")}<div id="ex"></div></section>`;
  box.querySelectorAll(".ch").forEach(b => b.onclick = () => repondre(+b.dataset.k));
}
function repondre(k) {
  const Q = S.quiz, q = Q.c.qcm[Q.i];
  if (Q.rep.length > Q.i) return;
  const ok = k === q.b; Q.rep.push(ok);
  $("#quiz").querySelectorAll(".ch").forEach(b => { b.disabled = true; const kk = +b.dataset.k; if (kk === q.b) b.classList.add("good"); else if (kk === k) b.classList.add("bad"); });
  $("#ex").innerHTML = `<div class="expl"><b>${ok ? "Bonne réponse." : "Pas tout à fait."}</b> ${esc(q.e)}</div><button class="btn red" id="nx">${Q.i + 1 < Q.c.qcm.length ? "Question suivante" : "Voir mon score"}</button>`;
  $("#nx").focus();
  $("#nx").onclick = () => { Q.i++; if (Q.i >= Q.c.qcm.length) { Q.fini = true; drawQuiz(); sauver(Q); } else drawQuiz(); };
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
