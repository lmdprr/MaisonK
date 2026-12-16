/**
 * Identité et adresse publique du site.
 *
 * `NEXT_PUBLIC_SITE_URL` est l'adresse à laquelle le site est réellement servi
 * (`https://exemple.re`, sans slash final). Elle alimente les URL canoniques,
 * le sitemap, les données structurées et l'image de partage.
 *
 * Il n'y a volontairement pas de valeur par défaut : une adresse devinée est
 * pire qu'une adresse absente. Déclarer comme canonique un domaine qu'on ne
 * possède pas revient à demander à Google d'indexer le site d'un autre. Tant
 * que la variable est vide, ces balises ne sont simplement pas émises.
 *
 * Ce fichier n'importe rien : il est chargé par des composants clients
 * (l'en-tête, via `lib/links.ts`) et ne doit pas tirer Keystatic dans le
 * JavaScript envoyé au visiteur.
 */

/** Slug de la page Keystatic servie sur `/`. */
export const HOME_SLUG = 'accueil'

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? '').trim().replace(/\/+$/, '')

/** Une seule graphie pour la marque, partout : titres, textes alternatifs, données structurées. */
export const SITE_NAME = 'Maison K'
export const FONDATRICE = 'Carole Mondon'

/** Image de partage par défaut (1 200 × 630), produite par `scripts/gen-identite.mjs`. */
export const IMAGE_PARTAGE = '/partage.jpg'

/** Chemin public d'une page : l'accueil est servi à la racine, pas sous son slug. */
export function pagePath(slug: string): string {
  return slug === HOME_SLUG ? '/' : `/${slug}`
}

/** Slug de la page Keystatic qui liste les réalisations ; les pages projet vivent dessous. */
export const REALISATIONS_SLUG = 'realisations'

/** Chemin public d'un projet (`/realisations/<slug>`). */
export function projetPath(slug: string): string {
  return `/${REALISATIONS_SLUG}/${slug}`
}

/** @returns l'URL absolue, ou `undefined` tant que `NEXT_PUBLIC_SITE_URL` n'est pas renseignée. */
export function absoluteUrl(path: string): string | undefined {
  return SITE_URL ? `${SITE_URL}${path}` : undefined
}
