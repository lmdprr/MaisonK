# MaisonK v2 — Next.js + Keystatic sur Cloudflare

Site MaisonK (rénovation intérieure). Contenu en YAML versionné dans le dépôt,
admin Keystatic intégrée, images sur Cloudflare R2, emails via Resend.
Objectif : **aucun frais d'hébergement**.

## Stack

| | |
|---|---|
| Framework | Next.js 15 (App Router, TypeScript strict) |
| Hébergement | Cloudflare Workers via `@opennextjs/cloudflare` |
| CSS | Tailwind CSS v4, tokens de la charte dans `app/globals.css` (`@theme` + rôles par `data-fond`) |
| CMS | `@keystatic/core` + `@keystatic/next`, admin sur `/keystatic` |
| Contenu | fichiers YAML dans `content/` (committés) |
| Images | `public/images/**` → miroir Cloudflare R2 + transformations |
| Emails | `resend` via une server action |
| Analytics | Cloudflare Web Analytics (gratuit) |

> **Workers plutôt que Pages** : `@cloudflare/next-on-pages` est limité au runtime
> Edge, alors que `@opennextjs/cloudflare` tourne sur le runtime Node.js des
> Workers — c'est aujourd'hui la voie recommandée pour Next.js sur Cloudflare.
> Le déploiement reste connecté à GitHub comme sur Pages.

## Démarrer

```bash
npm install
cp .env.example .env.local     # renseigner FORM_TOKEN_SECRET et RESEND_API_KEY
npm run dev
```

- Site : http://localhost:3000
- Admin : http://localhost:3000/keystatic (stockage local, aucune variable GitHub requise)

`/` sert la page Keystatic `accueil` ; `/accueil` y redirige. Seules les pages en
`status: published` sont rendues ; un brouillon renvoie 404 même en dev.

### Prévisualiser sur le vrai runtime Cloudflare

```bash
npm run preview     # build OpenNext + wrangler dev
```

À faire avant chaque mise en production : le runtime Workers n'est pas Node.js,
certaines bibliothèques n'y tournent pas (voir « Contraintes du runtime »).

> OpenNext avertit qu'il n'est pas pleinement compatible Windows. Le build local
> fonctionne, mais le déploiement réel doit passer par CI (Linux) — c'est le cas
> par défaut avec Cloudflare Workers Builds.

---

## Images

### Comment ça marche

Keystatic est un CMS **git-based** : `fields.image` écrit toujours le fichier dans
le dépôt, sous `public/images/<dossier>/<slug de l'entrée>/<fichier>` pour une
collection (page, projet, prestation) et `public/images/<dossier>/<fichier>` pour un
singleton. Le YAML contient le chemin public correspondant. Respecter cette
arborescence quand on ajoute une image à la main, sinon l'admin ne retrouve pas le
fichier et refuse d'enregistrer l'entrée. C'est ce qui permet la prévisualisation
dans l'admin et le versionnage du contenu — il n'existe pas d'adaptateur R2 natif
côté Keystatic. R2 sert donc d'**origine de diffusion**, alimentée après chaque build :

```
Éditeur → /keystatic → commit dans public/images/**
                          ↓  npm run sync:images
                       bucket R2
                          ↓  lib/imageLoader.ts
                    /cdn-cgi/image/... (redimensionnement + AVIF/WebP)
```

Les chemins stockés en YAML restent relatifs (`/images/hero/salon.jpg`) : le
contenu ne dépend pas de l'hébergeur, seul le loader décide de l'origine.

### Deux réglages indépendants, pilotés par l'environnement

| Variable | Effet |
|---|---|
| aucune | images servies depuis `/public` (Workers Static Assets) — fonctionne, sans redimensionnement |
| `NEXT_PUBLIC_IMAGE_CDN_URL` | origine des fichiers : le bucket R2 au lieu du site |
| `NEXT_PUBLIC_IMAGE_TRANSFORMS=true` | passage par `/cdn-cgi/image` : redimensionnement + `format=auto`, avec ou sans R2 |

Les transformations exigent que **Transformations** soit activé sur la zone Cloudflare,
donc un domaine custom — cela ne fonctionne pas sur `*.workers.dev`. Si l'origine
est un autre domaine que le site (bucket R2 sur `cdn.…`), activer aussi
« Resize images from any origin » sur la zone.

Les largeurs candidates du `srcset` sont plafonnées dans `next.config.ts`
(`deviceSizes`, `imageSizes`) : 7 largeurs au lieu des 16 par défaut de Next,
car chaque largeur réellement demandée consomme une transformation unique.

### Synchroniser vers R2

```bash
npm run sync:images -- --dry-run    # voir ce qui serait envoyé
npm run sync:images                 # envoyer les fichiers nouveaux ou modifiés
```

Le script compare les ETag pour ne pas réenvoyer un fichier inchangé, et pose un
`Cache-Control: immutable` (les noms de fichiers Keystatic sont stables).

### Alléger les images du dépôt

Une photo de téléphone fait 4 à 12 Mo, coordonnées GPS comprises, et git garde
pour toujours ce qui a été committé. Deux étages, sans rien changer pour
l'éditeur ni au YAML (le fichier garde son nom et son format) :

1. **dans le navigateur, avant le commit** : les champs image de l'admin
   (`components/admin/champImage.tsx`) ramènent la photo à 2 000 px et retirent
   ses métadonnées. L'original n'atteint jamais GitHub ;
2. **sur GitHub, après le commit** : l'action `optimize-images.yml` repasse
   derrière chaque push sur `main` qui touche `public/images/**`, fait la
   compression finale et committe « Optimise les images ».

```bash
npm run images:optimize -- --dry-run   # voir les gains sans écrire
npm run images:optimize                # traiter les fichiers nouveaux ou remplacés
npm run images:check                   # code de sortie 1 s'il reste des fichiers à traiter
```

`public/images/.optimized.json` retient ce qui a déjà été traité : un fichier
n'est jamais ré-encodé deux fois. Le commit de l'action compte comme une
modification en attente pour le bouton **Mettre en ligne**. Les images insérées
dans un texte riche ne passent pas par le premier étage : seule l'action les
traite (détail dans `docs/optimisation-images.md`).

### Pourquoi pas l'optimiseur d'images de Next.js ?

`next/image` s'appuie sur un service d'optimisation propre à Vercel, inexistant sur
Cloudflare. Il est remplacé par un loader custom (`lib/imageLoader.ts`). L'autre
option serait le binding `images` d'OpenNext, qui consomme le même quota de
transformations mais ajoute un passage par le Worker : le loader est plus direct.

---

## Référencement et partage

Tout part de `NEXT_PUBLIC_SITE_URL`, l'adresse à laquelle le site est
réellement servi. **Elle n'a pas de valeur par défaut** : tant qu'elle est vide,
le site n'émet ni URL canonique, ni sitemap, ni image de partage. C'est voulu.
Déclarer comme canonique un domaine qu'on ne possède pas demande à Google
d'indexer le site d'un autre.

| Élément | Où | Source |
|---|---|---|
| Titre, description, URL canonique, aperçu de lien | `lib/seo.ts` (`pageMetadata`) | champs `seo_*` de chaque page |
| `/sitemap.xml` | `app/sitemap.ts` | pages publiées, hors « ne pas indexer » |
| `/robots.txt` | `app/robots.ts` | tout ouvert, sauf `/keystatic` et `/api/` |
| Fiche d'identité pour Google (`application/ld+json`) | `lib/seo.ts` (`businessJsonLd`) | Coordonnées + collection Prestations |
| Image de partage, icônes | `scripts/gen-identite.mjs` | logo + première photo du diaporama |

- **Titres** : un titre SEO saisi dans l'admin est rendu tel quel, il doit donc
  contenir la marque. Sans titre SEO, le titre de la page reçoit le suffixe
  « — Maison K ».
- **Image de partage** : `public/partage.jpg` par défaut, remplacée page par page
  par le champ « SEO — Image Open Graph ». C'est ce qui s'affiche quand on colle
  l'adresse du site dans WhatsApp ou Instagram.
- **Message WhatsApp pré-rempli** : chaque lien `whatsapp` ouvre la conversation
  avec « Bonjour, je vous écris depuis la page « … » du site Maison K. ». On
  sait d'où vient chaque contact sans outil de mesure ni cookie.
- **Le nom de la marque** s'écrit « Maison K », depuis `lib/site.ts`.

Après avoir renseigné l'adresse : déclarer le site dans la Google Search Console
et y soumettre `/sitemap.xml`.

---

## Formulaires

Le formulaire « Votre projet » (`FormulaireProjet`) est un composant client, et la
server action ne peut pas relire le contenu Keystatic à l'exécution (pas de
système de fichiers sur Workers).
L'adresse destinataire est donc **chiffrée au pré-rendu** (AES-GCM, `lib/formToken.ts`)
et transmise au navigateur sous forme de jeton opaque, déchiffré par la server action.

Conséquences :
- l'adresse n'apparaît ni dans le HTML ni dans le payload React (pas de récolte à spam) ;
- personne ne peut détourner le formulaire pour écrire à une adresse arbitraire.

La server action est `app/actions/submitProjet.ts`. La photo éventuelle est réduite
dans le navigateur (1 600 px max, JPEG) puis jointe à l'e-mail en base64 : rien n'est
stocké côté serveur. La limite de corps des server actions est portée à 4 Mo dans
`next.config.ts` pour la laisser passer. La planche de teintes (`lib/planche.ts`,
`components/interactive/usePlanche.ts`) vit en localStorage et arrive dans l'e-mail
sous forme de texte (« Terracotta doux (#B5654A), Chêne clair »).

`FORM_TOKEN_SECRET` doit être identique au build et à l'exécution — c'est
automatiquement le cas dans un déploiement Cloudflare.

**Resend, plan gratuit** : 100 emails/jour, 3 000/mois, 3 domaines. Le domaine
d'envoi (`RESEND_FROM_EMAIL`) doit être vérifié dans Resend, sinon l'envoi est refusé.

---

## Contraintes du runtime Workers

À garder en tête avant d'ajouter une dépendance :

- **Pas de système de fichiers à l'exécution.** Le reader Keystatic ne fonctionne
  qu'au build. Toutes les pages de contenu sont donc pré-rendues, et
  `app/(site)/[slug]/page.tsx` déclare `dynamicParams = false` : un slug inconnu
  renvoie 404 sans jamais toucher au serveur.
- **Pas de jsdom.** Les bibliothèques qui en dépendent (`isomorphic-dompurify` par
  exemple) font planter le Worker (`MessagePort is not defined`). Aucun assainissement
  HTML n'est nécessaire ici : `fields.document` renvoie un arbre structuré rendu par
  `DocumentRenderer`, jamais du HTML brut.
- **Le layout racine est minimal**, car il sert aussi `/keystatic`. L'en-tête et le
  pied de page vivent dans `app/(site)/layout.tsx`, uniquement sur des routes
  pré-rendues.
- **Cache incrémental** servi depuis les Workers Static Assets (`open-next.config.ts`) :
  gratuit, adapté à un site sans revalidation. Pour de l'ISR, passer à
  `r2IncrementalCache` avec un binding dédié.

---

## Structure

```
app/
  layout.tsx                   layout racine minimal (+ beacon analytics)
  (site)/layout.tsx            Header / Footer du site public
  (site)/[slug]/page.tsx       rendu d'une page + métadonnées SEO
  (site)/realisations/[slug]/  page d'un projet (collection `projets`, récit complet)
  (site)/page.tsx              page d'accueil (la page Keystatic `accueil`, servie sur `/`)
  sitemap.ts, robots.ts        /sitemap.xml et /robots.txt, générés au build
  icon.svg, favicon.ico        icône d'onglet (voir scripts/gen-identite.mjs)
  actions/submitProjet.ts      server action Resend (formulaire « Votre projet »)
  api/keystatic/[...params]/   route handler Keystatic
  api/publier/                 mise en ligne (avance `production` sur `main`)
  keystatic/[[...params]]/     UI d'administration
components/
  admin/                       bouton « Mettre en ligne » injecté dans Keystatic, champ image qui réduit la photo
  layout/                      Header, Footer
  modules/                     ModuleRenderer + 9 modules de page
  interactive/                 composants clients : HeroSlides, AvantApres, PlancheTeintes, ProjetForm
  decor/                       croquis SVG, papiers peints, quadrilobes, filtre crayon, DecorRuntime
  ui/                          Section, Container, Heading, SectionHead, Eyebrow, ArrowLink, PaintButton, Pill, Img
content/
  pages/*.yaml                 une page = un fichier
  projets/*.yaml               collection Réalisations
  prestations/*.yaml           collection Prestations
  global/{header,footer,coordonnees}.yaml  singletons
docs/plan-modules-keystatic.md modèle de contenu (modules, collections, arguments)
docs/suivi-leads-google-drive.md idée en attente : trace des leads dans un Google Sheet
lib/
  keystatic.ts                 reader API (build uniquement)
  publish.ts                   branches source/cible et contrat de /api/publier
  links.ts                     résolution des liens (`whatsapp` → wa.me depuis Coordonnées, message pré-rempli)
  site.ts                      nom de la marque, adresse publique du site, chemin d'une page
  seo.ts                       balises de page et données structurées
  types.ts                     types TypeScript des modules
  imageLoader.ts               loader next/image → R2 + /cdn-cgi/image
  formToken.ts                 chiffrement de l'adresse destinataire
scripts/sync-r2.mjs            synchronisation public/images → R2
scripts/optimize-images.mjs    allègement en place de public/images (lancé par l'action GitHub)
scripts/gen-identite.mjs       image de partage et icônes, à partir du logo et d'une photo
scripts/gen-papier.mjs         tuile « papier aquarelle » du hero, extraite d'une photo de papier
keystatic.config.ts            schéma complet du CMS
open-next.config.ts            adaptateur Cloudflare
wrangler.jsonc                 configuration du Worker
```

## Modules

Neuf modules couvrent l'ensemble du site (détail des champs et arguments dans
`docs/plan-modules-keystatic.md`) :

| Module | Rôle | Usages |
|---|---|---|
| `hero` | premier écran de l'accueil (diaporama) | accueil uniquement, en premier |
| `intro` | titre + texte + visuel (aucun / image / portrait) | premier module de toutes les autres pages, bloc Carole, page Contact |
| `grille_points` | items numérotés ou illustrés (cellules / liste) | Pour qui, Ma méthode, Ma démarche |
| `prestations` | collection Prestations (aperçu / détail) | accueil, page Prestations |
| `galerie` | projets ou images (cartes / fiches / comparateur / mosaïque) | teaser, grille, avant-après, Instagram |
| `zone_intervention` | villes de Coordonnées (défilant / chips) | accueil, À propos |
| `bandeau_cta` | appel à l'action | bas de quatre pages |
| `formulaire_projet` | page « Votre projet » | une page |
| `texte` | texte riche | mentions légales, pages libres |

Règles communes :
- les images passent par `components/ui/Img` (wrapper client de `next/image` avec le
  loader Cloudflare) : Turbopack n'applique pas `images.loaderFile` au rendu serveur en dev ;
- le contenu riche d'un module (`fields.document`) est stocké à part, en Markdoc :
  `content/pages/<slug>/modules/<index>/value/contenu.mdoc` ;
- le premier module d'une page rend un `h1`, les suivants un `h2` (`ModuleRenderer` passe `index`) ;
- le champ `fond` (crème, sable, sombre, rose) remplace toute variante de couleur ;
- une URL de lien ou de bouton peut valoir `whatsapp` : elle est résolue depuis le
  singleton Coordonnées (`lib/links.ts`) ;
- Coordonnées est lu une fois par page et transmis à chaque module ;
- le décor n'est jamais un champ Keystatic : il est assigné par le code selon le module,
  sa variante ou l'index de l'item (`components/decor/`, tableau d'assignation dans
  `docs/plan-modules-keystatic.md`, section 6). Trois
  attributs pilotent le runtime client : `data-reveal` (apparition au défilement),
  `data-sketch` (croquis en pause jusqu'à l'entrée dans l'écran), `data-paint` (rouleau
  de peinture sur les boutons). Tout respecte `prefers-reduced-motion` ;
- pas de coche sur le site : toute puce de liste ou marque de validation est le
  quadrilobe de la marque (`Flower` dans `components/decor/Wall.tsx`).

### Ajouter un module

1. Déclarer le bloc dans `keystatic.config.ts` (`modules: fields.blocks({...})`),
   en réutilisant les sous-schémas `fond`, `icone`, `lien`, `cta`, `enTeteSection`
2. Ajouter l'interface + l'entrée de `PageModule` dans `lib/types.ts`
3. Créer le composant dans `components/modules/` (enveloppé dans `ui/Section`)
4. Le brancher dans le `switch` de `components/modules/ModuleRenderer.tsx`

## Déploiement

1. Créer le Worker et le connecter au dépôt GitHub (Workers Builds). Les
   commandes pré-remplies par le dashboard conviennent :
   - **Build command** : `npm run build` (build OpenNext + synchronisation R2,
     ignorée tant que les variables `R2_*` ne sont pas définies)
   - **Deploy command** : `npx wrangler deploy` (détecte le projet OpenNext et
     délègue à `opennextjs-cloudflare deploy`)

   `npm run build` produit le Worker, pas seulement le build Next : c'est
   voulu, pour que le dépôt se déploie sans réglage particulier. Pour un simple
   contrôle de compilation en local, `npm run build:next` suffit.

   Les scripts `build`, `preview` et `deploy` passent
   `--dangerouslyUseUnsupportedNextVersion` : OpenNext refuse de compiler une
   version majeure de Next sortie depuis plus de deux ans, ce qui est le cas de
   Next 15 depuis octobre 2026. Le site fonctionne, mais cette version ne reçoit
   plus de correctifs de sécurité : le drapeau tombe avec le passage à Next 16.
2. Créer le bucket R2, lui associer un domaine public (`cdn.maisonk.fr`).
3. Activer **Transformations** sur la zone Cloudflare.
4. Renseigner les variables de `.env.example` dans les paramètres du Worker.
   `NEXT_PUBLIC_GITHUB_REPO_*` active le stockage GitHub de Keystatic (l'admin est
   une app cliente, elle doit connaître le dépôt) et `KEYSTATIC_*` porte les secrets
   lus par le route handler ;
   tant qu'elles sont absentes, la config retombe sur le stockage local et le
   build reste vert.

## Mise en ligne

Keystatic commite sur `main` à chaque sauvegarde. Si Cloudflare construisait
`main`, dix sauvegardes déclencheraient dix builds. Le Worker suit donc la
branche `production`, et l'admin propose un bouton **Mettre en ligne** (en bas
à droite de `/keystatic`) qui avance `production` sur `main` en fast-forward :
un seul build par session d'édition, au moment choisi par l'éditeur.

Le bouton affiche le nombre de modifications en attente et publie avec le
token GitHub de la session Keystatic : aucun secret supplémentaire, et seuls
les comptes ayant le droit d'écrire sur le dépôt peuvent publier. La branche
`production` est créée à la première mise en ligne si elle n'existe pas.

Réglages Workers Builds correspondants (**Settings → Builds → Branch control**) :

- **Production branch** : `production`
- **Non-production branch builds** : désactivés, sinon chaque commit sur `main`
  déclencherait un build de preview et on retomberait sur le problème initial.

`main` reste la branche de développement : les commits de code y passent aussi
et partent en ligne à la prochaine mise en ligne. Personne ne doit commiter
directement sur `production` ; si elle diverge, le bouton refuse de publier
(`conflict`) et il faut la réaligner à la main :

```bash
git push origin main:production --force-with-lease
```

Déploiement manuel : `npm run deploy`.

Les types des bindings Cloudflare se régénèrent avec `npm run cf-typegen`
(`cloudflare-env.d.ts` n'est pas versionné).

## Coûts

| Service | Palier gratuit | Usage attendu |
|---|---|---|
| Workers | 100 000 requêtes/jour | une page vue = une requête ; les fichiers statiques (`/_next/static`, `/images`) sont gratuits et illimités |
| R2 | 10 Go, 1 M opérations classe A, 10 M classe B, **égress gratuit** | quelques centaines de photos |
| Transformations d'images | 5 000 transformations uniques/mois | ≈ nombre de photos × nombre de tailles |
| Resend | 100 emails/jour, 3 000/mois | formulaire de contact |
| Cloudflare Web Analytics | gratuit | — |

Au-delà des 5 000 transformations, Cloudflare renvoie une erreur sur les
**nouvelles** transformations sans facturer — les images déjà mises en cache
continuent d'être servies. En cas de dépassement récurrent, réduire le nombre de
tailles générées (`sizes` sur `next/image`) ou passer `NEXT_PUBLIC_IMAGE_TRANSFORMS`
à `false`.
