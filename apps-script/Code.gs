/**
 * Éthique IA, le club : enregistrement des pseudos, scores, messages et soutiens
 * dans la feuille Google Sheets à laquelle ce script est rattaché.
 *
 * Installation : voir LISEZMOI.md. Fonctionne rattaché à une feuille (Extensions > Apps Script)
 * ou seul (script.google.com) : dans ce cas, la feuille « Éthique IA – données du club » est créée dans votre Drive.
 * Après chaque modification de ce fichier,
 * il faut créer un nouveau déploiement (Déployer > Gérer les déploiements > Modifier > Nouvelle version).
 *
 * Modération : supprimez simplement la ligne d'un message dans l'onglet « messages »,
 * ou utilisez le mode enseignant de l'application (code défini dans les propriétés du script, clé CODE_PROF).
 */

const ONGLETS = {
  joueurs: ["id", "pseudo", "cle_hash", "cree"],
  scores: ["date", "joueur", "cours", "score", "reponses"],
  messages: ["id", "date", "joueur", "lieu", "repond_a", "texte"],
  soutiens: ["joueur", "idee", "date"],
};
const LIMITE_TEXTE = 800;
const DELAI_MESSAGES_S = 20;

/** La feuille de données : celle du script si elle existe, sinon une feuille créée automatiquement dans le Drive. */
function classeur_() {
  const actif = SpreadsheetApp.getActiveSpreadsheet();
  if (actif) return actif;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty("SHEET_ID");
  if (id) return SpreadsheetApp.openById(id);
  const ss = SpreadsheetApp.create("Éthique IA – données du club");
  props.setProperty("SHEET_ID", ss.getId());
  return ss;
}

function onglet_(nom) {
  const ss = classeur_();
  let sh = ss.getSheetByName(nom);
  if (!sh) {
    sh = ss.insertSheet(nom);
    sh.appendRow(ONGLETS[nom]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function lignes_(nom) {
  const v = onglet_(nom).getDataRange().getValues();
  const t = v.shift() || [];
  return v.filter(r => r.join("") !== "").map(r => Object.fromEntries(t.map((k, i) => [k, r[i]])));
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function hash_(s) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8);
  return b.map(x => ((x + 256) % 256).toString(16).padStart(2, "0")).join("");
}

function date_(d) {
  return d instanceof Date ? d.toISOString() : String(d || "");
}

function verifier_(id, cle) {
  if (!id || !cle) return null;
  const j = lignes_("joueurs").find(r => String(r.id) === String(id));
  return j && j.cle_hash === hash_(cle) ? j : null;
}

function nettoyer_(t) {
  return String(t || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, LIMITE_TEXTE);
}

/** Lecture publique : jamais les clés. */
function doGet(e) {
  return json_({
    ok: true,
    maintenant: new Date().toISOString(),
    joueurs: lignes_("joueurs").map(r => ({ id: String(r.id), pseudo: String(r.pseudo) })),
    scores: lignes_("scores").map(r => ({ t: date_(r.date), j: String(r.joueur), c: String(r.cours), s: Number(r.score) || 0, r: String(r.reponses || "") })),
    messages: lignes_("messages").map(r => ({ id: String(r.id), t: date_(r.date), j: String(r.joueur), lieu: String(r.lieu), rep: String(r.repond_a || ""), texte: String(r.texte) })),
    soutiens: lignes_("soutiens").map(r => ({ j: String(r.joueur), idee: String(r.idee) })),
  });
}

/** Écritures : le corps est un JSON envoyé en text/plain. */
function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return json_({ ok: false, erreur: "Serveur occupé, réessayez." });
  try {
    const d = JSON.parse((e.postData && e.postData.contents) || "{}");
    const now = new Date();

    if (d.action === "inscription") {
      const pseudo = String(d.pseudo || "").trim();
      if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(pseudo)) return json_({ ok: false, erreur: "Pseudo invalide." });
      if (!d.cle || String(d.cle).length < 16) return json_({ ok: false, erreur: "Clé invalide." });
      if (lignes_("joueurs").some(r => String(r.pseudo).toLowerCase() === pseudo.toLowerCase())) return json_({ ok: false, erreur: "Ce pseudo est déjà pris." });
      const id = "j" + Utilities.getUuid().replace(/-/g, "").slice(0, 8); // préfixe lettre : évite que Sheets lise l'identifiant comme un nombre
      onglet_("joueurs").appendRow([id, pseudo, hash_(d.cle), now]);
      return json_({ ok: true, id });
    }

    if (d.action === "connexion") {
      const j = lignes_("joueurs").find(r => String(r.pseudo).toLowerCase() === String(d.pseudo || "").toLowerCase());
      if (!j || j.cle_hash !== hash_(d.cle)) return json_({ ok: false, erreur: "Pseudo ou code de récupération incorrect." });
      return json_({ ok: true, id: String(j.id), pseudo: String(j.pseudo) });
    }

    if (d.action === "supprimer") {
      const code = PropertiesService.getScriptProperties().getProperty("CODE_PROF");
      if (!code || d.code !== code) return json_({ ok: false, erreur: "Code enseignant incorrect." });
      const sh = onglet_("messages");
      const v = sh.getDataRange().getValues();
      for (let i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === String(d.message)) sh.deleteRow(i + 1);
      return json_({ ok: true });
    }

    if (d.action === "verifierProf") {
      const code = PropertiesService.getScriptProperties().getProperty("CODE_PROF");
      return json_({ ok: !!code && d.code === code });
    }

    const j = verifier_(d.id, d.cle);
    if (!j) return json_({ ok: false, erreur: "Identité non reconnue. Reconnectez-vous avec votre code de récupération." });

    if (d.action === "score") {
      const cours = String(d.cours || "");
      const score = Math.round(Number(d.score));
      if (!/^c\d{2,3}$/.test(cours) || !(score >= 0 && score <= 10)) return json_({ ok: false, erreur: "Score invalide." });
      const rep = String(d.reponses || "").replace(/[^01]/g, "").slice(0, 20);
      onglet_("scores").appendRow([now, j.id, cours, score, "'" + rep]); // apostrophe : garde les 0 en tête
      return json_({ ok: true });
    }

    if (d.action === "message") {
      const texte = nettoyer_(d.texte);
      const lieu = String(d.lieu || "");
      if (!texte || !/^(c\d{2,3}|idees)$/.test(lieu)) return json_({ ok: false, erreur: "Message invalide." });
      const recents = lignes_("messages").filter(r => String(r.joueur) === String(j.id) && now - new Date(r.date) < DELAI_MESSAGES_S * 1000);
      if (recents.length) return json_({ ok: false, erreur: "Patientez quelques secondes avant de publier à nouveau." });
      const id = "m" + Utilities.getUuid().replace(/-/g, "").slice(0, 10);
      onglet_("messages").appendRow([id, now, j.id, lieu, String(d.rep || "").slice(0, 12), "'" + texte]);
      return json_({ ok: true, id });
    }

    if (d.action === "soutien") {
      const idee = String(d.idee || "").slice(0, 12);
      const sh = onglet_("soutiens");
      const v = sh.getDataRange().getValues();
      for (let i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === String(j.id) && String(v[i][1]) === idee) { sh.deleteRow(i + 1); return json_({ ok: true, retire: true }); }
      sh.appendRow([j.id, idee, now]);
      return json_({ ok: true });
    }

    return json_({ ok: false, erreur: "Action inconnue." });
  } catch (err) {
    return json_({ ok: false, erreur: "Erreur du serveur : " + err.message });
  } finally {
    lock.releaseLock();
  }
}

/** À lancer une fois depuis l'éditeur pour créer les onglets. */
function installer() {
  Object.keys(ONGLETS).forEach(onglet_);
  Logger.log("Feuille de données : " + classeur_().getUrl());
}
