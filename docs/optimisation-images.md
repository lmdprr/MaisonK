# Optimisation automatique des images

Comment les images du dépôt restent légères, sans changer la façon dont Carole
les ajoute (Keystatic) et sans doublon de logique avec la diffusion R2.
En place depuis le 26 novembre 2026, en deux étages :

| Étage | Où | Rôle |
|---|---|---|
| Réduction dans le navigateur | `components/admin/champImage.tsx`, `lib/reduireImage.ts` | redimensionne et retire les métadonnées **avant** le commit : l'original n'atteint jamais GitHub |
| Action GitHub | `.github/workflows/optimize-images.yml`, `scripts/optimize-images.mjs` | compression finale **après** le commit, et filet de sécurité pour ce que le navigateur n'a pas traité |

---

## 1. Pourquoi

Une photo de chantier déposée depuis un téléphone via `/keystatic` fait 4 à
12 Mo en 4 000 px, avec ses métadonnées EXIF (modèle d'appareil, souvent les
coordonnées GPS du lieu). Sans traitement, Keystatic la committe telle quelle :

- git la garde pour toujours, même remplacée ensuite, et le dépôt est public :
  les coordonnées GPS d'un logement client restent lisibles dans l'historique ;
- le site sert ce fichier tant que R2 et les Transformations Cloudflare ne sont
  pas activés (images servies depuis `/public`, sans redimensionnement) ;
- le dépôt grossit de plusieurs centaines de Mo par an.

Mesures du 26 novembre 2026, sur une photo de téléphone simulée (4 032 × 3 024,
orientation EXIF portrait, GPS) :

| Étape | Poids | Dimensions | Métadonnées |
|---|---|---|---|
| Fichier déposé | 6 806 Ko | 4 032 × 3 024 | EXIF + GPS |
| Après le navigateur (ce qui est committé) | 636 Ko | 1 500 × 2 000 | aucune |
| Après l'action GitHub (ce qui est servi) | ~300 Ko (312 Ko mesurés en lançant le script sur l'original) | 1 500 × 2 000 | aucune |

Passage de l'action sur les 29 fichiers déjà présents : 3 511 Ko ramenés à
2 475 Ko (-30 %), par la seule recompression.

---

## 2. Contraintes qui cadrent la solution

- **Keystatic est git-based** : le fichier doit rester dans `public/images/...`
  au chemin exact écrit dans le YAML, sinon l'admin considère le champ vide.
  On traite donc **sans changer de nom ni de format**. Pas de conversion
  JPEG → WebP dans le dépôt : elle est faite à la diffusion par Cloudflare
  (`format=auto`, voir README).
- **Le commit part du navigateur** : en mode GitHub, l'admin pousse sur `main`
  avec le token de l'éditeur. Notre Worker ne voit jamais passer le fichier.
  Il n'y a que deux endroits où agir : dans le navigateur avant le commit, sur
  GitHub après.
- **Ré-encoder un JPEG dégrade** : chaque étage ne passe qu'une fois sur un
  fichier, et seulement s'il y a quelque chose à gagner.
- **Pas de LFS** : Keystatic lit les fichiers via l'API GitHub, LFS n'y est pas
  résolu.

---

## 3. Le circuit

```
Carole choisit une photo dans /keystatic
        │
        ▼
réduction dans le navigateur (champImage → reduireImage)
≤ 2 000 px, métadonnées retirées, JPEG qualité 90
        │
        ▼
« Save » : commit Keystatic sur main (photo déjà réduite)
        │
        ▼
GitHub Action « Optimise les images »
mozjpeg q80, PNG en palette → commit « Optimise les images (N fichier(s)) »
        │
        ▼
bouton « Mettre en ligne » : production avance sur main
        │
        ▼
Workers Builds → build → scripts/sync-r2.mjs → R2
```

L'action ne déclenche aucun build : Cloudflare ne suit que `production`. Son
commit apparaît comme une modification en attente dans le bouton **Mettre en
ligne**. Si Carole publie avant la fin de l'action (une à deux minutes), la
version sortie du navigateur part en ligne et la version compressée suivra à la
publication suivante : rien n'est cassé, l'image est seulement deux fois plus
lourde entre les deux.

---

## 4. Premier étage : la réduction dans le navigateur

Keystatic n'a pas d'option pour traiter un fichier déposé, mais un champ est un
simple objet dont `Input` est le composant de saisie. `champImage` reprend
`fields.image` tel quel et intercepte son `onChange`, appelé quand l'éditeur
choisit un fichier : l'image passe par `reduireImage` avant d'entrer dans le
formulaire. Lecture, écriture du YAML et validation restent celles de Keystatic.

Dans `keystatic.config.ts`, tous les champs image passent par les helpers
`image()` et `imageRequise()`, qui appellent `champImage`. **Ne pas appeler
`fields.image` directement** pour un nouveau champ : il échapperait à la
réduction.

Règles de `reduireImage` :

| Fichier déposé | Traitement |
|---|---|
| JPEG ou PNG de plus de 2 000 px | redimensionné (plus grand côté à 2 000 px) |
| JPEG avec métadonnées (EXIF, XMP), quelle que soit sa taille | ré-encodé en qualité 90, orientation appliquée aux pixels, métadonnées retirées |
| JPEG ou PNG déjà petit et sans métadonnées | rendu tel quel |
| WebP, SVG, GIF, HEIC… | rendu tel quel |
| Fichier que le navigateur ne sait pas décoder | rendu tel quel, sans erreur |

Pourquoi qualité 90 et pas 80 : la compression finale est le travail de
l'action (mozjpeg fait mieux que l'encodeur d'un navigateur). Le navigateur
produit une source propre, l'action la compresse une fois.

Pour l'éditeur, rien ne change : l'aperçu apparaît un instant plus tard pour
une grosse photo, le temps de la réduire.

Vérifié dans l'admin locale le 26 novembre 2026 sur quatre fichiers : photo de
téléphone (6 806 → 636 Ko, redressée, sans EXIF), petit JPEG avec EXIF
(ré-encodé, sans EXIF), petit JPEG sans EXIF (octets inchangés), PNG de
3 000 px (ramené à 2 000 px).

### Ce que cet étage ne couvre pas

- **Les images insérées dans un texte riche** (`fields.document`, module
  `texte`) : Keystatic les lit par un autre chemin, sans composant à
  envelopper. Elles sont committées telles quelles, l'action les rattrape.
- **Un fichier ajouté au dépôt à la main** (commit d'un développeur).
- **Un format que le navigateur ne décode pas.**

Dans ces trois cas l'original entre dans l'historique, métadonnées comprises.
Voir la section 7.

---

## 5. Second étage : le script et l'action GitHub

### `scripts/optimize-images.mjs`

```bash
npm run images:optimize -- --dry-run   # affiche les gains sans écrire
npm run images:optimize                # traite ce qui n'est pas dans le manifeste
npm run images:check                   # code de sortie 1 s'il reste des fichiers à traiter
npm run images:optimize -- --force     # ignore le manifeste (après changement des réglages)
```

| Format | Traitement |
|---|---|
| JPEG | redimension si > 2 000 px (sans agrandir), `mozjpeg`, qualité 80, progressif, métadonnées supprimées, orientation EXIF appliquée avant suppression |
| PNG | redimension idem, quantification en palette (qualité 90, équivalent pngquant), compression 9, transparence conservée |
| SVG, GIF, WebP, AVIF | laissés tels quels, signalés dans la sortie au-delà de 500 Ko |
| fichiers cachés (`.gitkeep`, le manifeste) | ignorés |

Les réglages sont les constantes en tête du script. `MAX_SIDE` existe aussi
dans `lib/reduireImage.ts` : changer les deux ensemble.

- **2 000 px** : le rendu le plus large du site est le hero à 50 vw, soit
  ~1 920 px physiques sur un écran Retina. Au-delà, Cloudflare redimensionne à
  la demande.
- **Qualité 80** : le point où mozjpeg n'a plus d'artefact visible sur des
  photos d'intérieur.
- **Seuil de 5 %** : le fichier n'est remplacé que si la sortie est plus petite
  d'au moins 5 %. Un fichier déjà bien compressé reste intact.
- **Fichier illisible** : signalé, laissé en place, retenté au passage suivant.
  Il ne bloque pas le traitement des autres.

### Le manifeste

`public/images/.optimized.json` (versionné) associe chaque chemin au SHA-256 de
son contenu **après** traitement. Un fichier dont le hash courant y figure est
sauté. Un fichier remplacé depuis l'admin (nouveau contenu, même nom) a un
autre hash : il est traité. Un fichier supprimé sort du manifeste.

Ne pas éditer ce fichier à la main. Pour tout reprendre après un changement de
réglage, `--force` (à éviter sur des JPEG déjà traités : c'est une compression
de plus).

### `sharp`

Déclaré en `devDependencies` à la version déjà présente dans le lockfile
(dépendance de Next). La ligne a été ajoutée à la main dans `package.json` et
`package-lock.json` : `npm install --save-dev sharp` réécrit le lockfile sous
Windows et en retire `@emnapi/core` et `@emnapi/runtime`, les entrées qu'il
avait fallu rajouter pour que `npm ci` passe sous Linux.

### L'action `.github/workflows/optimize-images.yml`

Ce qu'il faut savoir avant d'y toucher :

- **`branches: [main]`, jamais `production`.** Un commit de l'action sur
  `production` la ferait diverger de `main`, et le bouton « Mettre en ligne »
  refuserait de publier (`conflict`).
- **`paths: public/images/**`** : une sauvegarde de texte ne lance rien.
- **Pas de boucle** : le push utilise le jeton du workflow, et GitHub ne
  déclenche pas de workflow sur ses propres pushs.
- **Sauvegardes rapprochées** : les passages sont mis en file (`concurrency`),
  chacun repart de la tête de `main`, et le push est retenté après un `rebase`
  si `main` a avancé entre-temps.
- **Protection de branche** : le jeton par défaut suffit tant que `main` n'a
  pas de règle qui bloque les bots. Si une règle est ajoutée, passer par une
  GitHub App ou un jeton stocké en secret.

Coût : quelques dizaines de secondes de GitHub Actions par dépôt d'image,
gratuit sur un dépôt public.

---

## 6. Ce qui entre dans l'historique git

Git garde chaque version committée d'un fichier. Pour une photo déposée par un
champ image, l'historique contient donc deux versions, toutes deux sans
métadonnées :

| Version | Ordre de grandeur |
|---|---|
| sortie du navigateur (commit Keystatic) | 0,4 à 1 Mo |
| sortie de l'action (commit « Optimise les images ») | 0,2 à 0,4 Mo |

Soit autour de 1 Mo par photo, au lieu de 4 à 12 Mo sans le premier étage.
À cent photos par an, le dépôt prend une centaine de Mo par an : loin du seuil
de 1 Go à partir duquel GitHub recommande de s'inquiéter.

---

## 7. Si un original lourd ou sensible est quand même entré

Cas de la section 4 (« ce que cet étage ne couvre pas »). L'action allège la
version courante, mais le commit d'origine reste dans l'historique avec le
poids complet et les métadonnées. Le retirer réécrit les commits : tous les
clones sont à refaire, et `production` doit être réalignée sur `main`.

```bash
pip install git-filter-repo
git filter-repo --strip-blobs-bigger-than 2M
git push --force --all
```

À réserver à un vrai besoin (photo d'un client avec coordonnées GPS, dépôt
devenu lent à cloner).

---

## 8. Cas particuliers

- **`logo/logo.png` (1 340 × 530)** : 20 Ko après quantification, signe qu'il
  n'utilise que quelques couleurs. Un logo devrait être un SVG : le vrai gain
  est de récupérer le fichier vectoriel et de le déposer via l'admin.
- **Portraits PNG avec transparence** : déjà sous le seuil de gain, non
  touchés. Si un portrait plus lourd est déposé, contrôler le dégradé de peau
  après passage de l'action : c'est le cas où une palette de 256 couleurs peut
  créer un léger « banding ». Si c'est visible, monter `PNG_QUALITY` à 100.
- **Photo enregistrée en PNG** : le navigateur la ramène à 2 000 px mais elle
  reste lourde (plusieurs Mo) jusqu'au passage de l'action. Préférer le JPEG
  pour une photo.
- **Doublons** : Keystatic copie l'image dans le dossier de chaque entrée qui
  l'utilise. Git ne stocke qu'une fois un contenu identique. Ne pas
  dédupliquer : ça casserait l'admin.
- **`decor/motif.png` et `decor/papier.webp`** : assets de code, pas de
  contenu. Le premier a été quantifié, le second (WebP) n'est pas traité.

---

## 9. Reste à faire

1. **Vérifier en production** : déposer une photo de téléphone brute depuis
   `/keystatic` en ligne, contrôler que le commit Keystatic pèse moins d'1 Mo,
   puis que le commit « Optimise les images » suit. L'action n'a tourné qu'en
   local, et la réduction n'a été testée que dans l'admin locale (Chrome) :
   à essayer aussi depuis le téléphone de Carole (Safari).
2. **Hook local `pre-commit`** (optionnel, si l'équipe grandit) : lancer
   `npm run images:optimize` quand un commit touche `public/images/`, pour ne
   pas attendre l'action.
