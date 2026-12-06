# Éthique IA, le club (version publique)

Application d'apprentissage sur l'éthique de l'intelligence artificielle (IA) : cours hebdomadaires, questionnaires à choix multiples (QCM), classements, badges, échanges et boîte à idées.

- **Hébergement des pages** : GitHub Pages (ce dépôt).
- **Enregistrement des pseudos, scores et messages** : une feuille Google Sheets, via le programme Google Apps Script du dossier `apps-script/`.

## Contenu du dépôt

| Fichier | Rôle |
|---|---|
| `index.html`, `app.js` | L'application |
| `config.js` | L'adresse du programme Google (`ETHIA_API`) et l'adresse publique de l'application (`ETHIA_LIEN`) |
| `cours.json` | Les cours : résumé, points clés, QCM, ressources. Un cours dont la date `publieLe` est future reste caché jusqu'à cette date |
| `ppt/` | Les PowerPoint téléchargeables |
| `apps-script/Code.gs` | Le programme à copier dans Google Apps Script |

## Installer la partie Google (à faire une seule fois)

1. Dans Google Drive, créez une feuille Google Sheets vide, par exemple « Éthique IA – données ».
2. Dans cette feuille, ouvrez le menu **Extensions > Apps Script**.
3. Effacez le contenu de l'éditeur, collez tout le contenu de `apps-script/Code.gs`, puis enregistrez (icône disquette).
4. En haut, choisissez la fonction **installer** et cliquez sur **Exécuter**. Google demande une autorisation : choisissez votre compte. Si Google affiche « Google n'a pas validé cette application », cliquez sur **Paramètres avancés**, puis sur **Accéder au projet** : c'est votre propre programme. Quatre onglets sont créés dans la feuille : joueurs, scores, messages, soutiens.
5. Cliquez sur la roue dentée **Paramètres du projet**, puis en bas sur **Ajouter une propriété de script** : nom `CODE_PROF`, valeur un code secret de votre choix. Ce code active le mode enseignant (suppression des messages depuis l'application, à l'adresse `#prof`).
6. Cliquez sur **Déployer > Nouveau déploiement**. Type : **Application Web**. « Exécuter en tant que » : **Moi**. « Qui a accès » : **Tout le monde**. Cliquez sur **Déployer**.
7. Copiez l'**URL de l'application Web** (elle se termine par `/exec`) et collez-la dans `config.js`, entre les guillemets de `ETHIA_API`.

## Modérer

- Pour supprimer un message : effacez sa ligne dans l'onglet **messages** de la feuille, ou utilisez le mode enseignant de l'application (adresse de l'application suivie de `#prof`).
- Pour retirer un joueur : effacez sa ligne dans l'onglet **joueurs**.

## Limites connues

- Il n'y a pas de compte : un pseudo est protégé par un code de récupération gardé dans le navigateur. Une personne qui a le lien peut créer autant de pseudos qu'elle veut.
- Tout est public : les cours, les réponses des QCM (dans `cours.json`), les pseudos et les messages sont lisibles par toute personne qui a le lien.
- Les données sont stockées dans la feuille Google de l'enseignant.

Application créée avec l'aide de Claude (Anthropic).
