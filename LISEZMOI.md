# Contrôle orienté : mise en ligne sur GitHub Pages + Supabase

Cette version de l'appli fonctionne sans Claude. **GitHub Pages** héberge le site (gratuit) et **Supabase** garde les données (gratuit, serveurs en Europe).
Compte environ 20 minutes la première fois.

---

## 1. Créer la base de données (Supabase)

1. Va sur **supabase.com** → *Start your project* → crée un compte. Tu peux le faire avec ton compte GitHub.
2. Clique sur **New project** :
   - **Name** : `controle-oriente`
   - **Database Password** : clique sur *Generate* et garde-le précieusement. Il ne sert pas dans l'appli.
   - **Region** : **West EU (Paris)**. Les données de joueurs mineurs restent ainsi en Europe.
   - Clique sur *Create new project*, puis attends 1 à 2 minutes.
3. Dans le menu de gauche, ouvre **SQL Editor**, puis **New query**.
   - Ouvre le fichier `supabase.sql` de ce dossier et copie **tout** son contenu.
   - Colle-le dans l'éditeur, puis clique sur **Run**. Le message attendu est *Success. No rows returned*.
4. Dans le menu de gauche, ouvre **Authentication** → **Sign In / Providers** (ou *Providers*) → **Email** :
   - laisse **Enable Email provider** activé ;
   - **désactive « Confirm email »** : les identifiants de l'appli ne sont pas de vraies adresses e-mail ;
   - clique sur **Save**.
5. Ouvre **Project Settings** (roue dentée) → **Data API** ou **API Keys**, puis copie :
   - l'**URL** du projet (du type `https://abcdefgh.supabase.co`) ;
   - la clé **anon / public**. N'utilise jamais la clé *service_role*.
6. Ouvre le fichier **`config.js`** avec le Bloc-notes et remplace :
   - `https://VOTRE-PROJET.supabase.co` par ton URL ;
   - `VOTRE-CLE-ANON-PUBLIC` par la clé anon.

   Enregistre le fichier.

> La clé *anon* est faite pour être visible dans un site web. Ce qui protège les données, ce sont les règles installées par `supabase.sql` :
> chacun ne voit que son propre carnet, et seul le responsable peut créer des codes et partager.

## 2. Mettre le site en ligne (GitHub Pages)

1. Sur **github.com**, clique sur **+** en haut à droite, puis **New repository** :
   - **Repository name** : `controle-oriente` ;
   - laisse-le **Public** : c'est obligatoire pour GitHub Pages gratuit. Seul le code est public, aucune donnée ne s'y trouve ;
   - clique sur **Create repository**.
2. Sur la page du dépôt, clique sur **uploading an existing file** (ou *Add file* → *Upload files*).
   - Glisse **tous les fichiers de ce dossier**, `config.js` rempli compris : `index.html`, `config.js`, `supabase-adapter.js`, `logo.webp`, `bg.webp`, `icon-192.png`, `icon-512.png`, `manifest.webmanifest`. Tu peux aussi ajouter `supabase.sql` et ce guide.
   - Clique sur **Commit changes**.
3. Va dans **Settings** → **Pages** :
   - **Source** : *Deploy from a branch* ;
   - **Branch** : `main`, dossier `/ (root)`, puis **Save**.
4. Attends 1 à 2 minutes, puis recharge la page. L'adresse du site s'affiche :
   **`https://TON-COMPTE.github.io/controle-oriente/`**

## 3. Première ouverture : crée ton compte tout de suite

- Ouvre l'adresse du site. **Le premier compte créé devient le responsable** : il n'a pas besoin de code d'invitation et il gère les codes.
  Crée-le donc toi-même dès que le site est en ligne.
- Choisis ton nom d'utilisateur (lettres sans accent, chiffres, point, tiret), ton code personnel (4 à 8 chiffres) et tes catégories.

## 4. Récupérer tes données depuis la version Claude

1. Dans la version claude.ai : **Club → Partage & codes → Mes données → Exporter dans un fichier**.
   Si le téléchargement est bloqué, utilise **Copier le texte**.
2. Sur le nouveau site : **Paramètres → Mes données** (la roue dentée en haut à droite sur téléphone). Choisis le fichier, ou colle le texte, puis clique sur **Importer** et confirme.
   Tes joueurs (avec photos), séances, RPE, tests, ta bibliothèque, tes schémas et ton calendrier sont recopiés.

## 5. Sur ton téléphone

- **iPhone (Safari)** : ouvre l'adresse du site → bouton **Partager** → **Sur l'écran d'accueil**.
- **Android (Chrome)** : ouvre l'adresse du site → menu **⋮** → **Ajouter à l'écran d'accueil** (ou *Installer l'application*).

L'appli s'ouvre alors en plein écran avec le logo du club. Tes données sont les mêmes que sur l'ordinateur.

## 6. Inviter les éducateurs

- Dans **Paramètres → Codes d'invitation**, crée un code par éducateur.
- Envoie-lui l'adresse du site et son code. Il crée son compte dans l'onglet **Créer ma session**.
- **Code oublié** : dans **Paramètres**, rubrique *Code oublié par un éducateur*, tu lui choisis un nouveau code.
- **Supprimer un code** bloque la session de l'éducateur qui l'utilisait.

## 7. Questionnaires sur le téléphone des joueurs (à faire une fois)

Ce module permet aux joueurs de répondre à la météo, au RPE ou à l'avant-match sur leur propre téléphone, en scannant un QR code.

1. Ouvre **supabase.com**, puis ton projet `controle-oriente`.
2. Dans le menu de gauche, ouvre **SQL Editor**, puis **New query**.
3. Ouvre le fichier **`guichet.sql`** de ce dossier et copie **tout** son contenu.
4. Colle-le dans l'éditeur, puis clique sur **Run**. Le message attendu est *Success. No rows returned*.
   - Tu peux le relancer sans risque : il ne touche pas à tes données.
   - Si tu installes une base neuve, inutile : `supabase.sql` le contient déjà.

**Utilisation** : dans **Effectif → Monitoring → Mode joueur**, touche **📱 Téléphones**. Un QR code s'affiche. Les joueurs le scannent avec l'appareil photo, touchent leur prénom et répondent. Ceux qui n'ont pas de téléphone répondent sur ta tablette en même temps.

- L'accès s'arrête tout seul à minuit, ou quand tu touches **Fermer l'accès téléphone**.
- Avec ce lien, un téléphone ne voit que la liste des prénoms et ne peut déposer que sa propre réponse.
- Un joueur qui a déjà répondu ne peut plus changer sa réponse : c'est toi qui corriges avec **✏️ Corriger une réponse**.

## 8. Diaporama de causerie (PowerPoint)

Dans **Match → Causerie**, le bouton **Télécharger en PowerPoint** fabrique le diaporama du match. Il contient le titre, la compo, tes textes et les schémas de l'ardoise que tu coches dans *Schémas du diaporama*.

À faire **une fois** sur l'ordinateur qui projette :
1. Installe les deux polices gratuites **Big Shoulders Display** (titres) et **Barlow** (texte). Le nom de l'adversaire est en **GRAMES**, ta police déjà installée (écrit sans accents, car GRAMES n'en a pas). Sur fonts.google.com, cherche chaque nom, clique sur *Get font*, puis *Download all*. Ouvre les fichiers `.ttf` et clique sur *Installer*. Sans elles, PowerPoint met une autre police.
   - Sur la diapo de titre, la zone de droite est réservée au logo : clic droit sur le bouclier « Logo de l'adversaire », puis *Changer l'image*.
2. Ouvre le fichier avec **PowerPoint 365 ou 2019 et plus**. Ces versions savent faire la transition **Morphose**, qui fait glisser les joueurs d'une étape à l'autre.

Pendant la causerie, avance avec la flèche → ou un clic. Tu peux modifier tous les textes dans PowerPoint, mais le prochain téléchargement repartira de l'appli.

## À savoir

- **Projet Supabase gratuit** : il se met en pause après 7 jours sans aucune connexion. Un clic sur *Restore* dans le tableau de bord Supabase le relance, et les données sont conservées.
- **Données de mineurs** : elles sont stockées chez Supabase, en Europe (Paris). Préviens ton club et les familles, conformément au RGPD.
- **Ton propre code oublié** : un éducateur ne peut pas le réinitialiser pour toi. Dans Supabase → **Authentication → Users**, supprime ton utilisateur, puis recrée ton compte.
  Attention : tes données sont alors effacées, d'où l'intérêt d'exporter régulièrement depuis *Mes données*.
- **Mettre à jour le site** : remplace les fichiers sur GitHub (*Add file → Upload files*). `config.js` ne change pas.
