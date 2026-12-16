/**
 * Ce que les moteurs de recherche, les assistants et les messageries lisent
 * du site : balises de page et données structurées.
 */

import type { Metadata } from 'next'
import type { Coordonnees, Page, Prestation, Projet } from './types'
import { FONDATRICE, IMAGE_PARTAGE, SITE_NAME, SITE_URL, absoluteUrl, pagePath, projetPath } from './site'

/**
 * Balises d'une page, depuis ses champs `seo_*`.
 *
 * - Un titre SEO saisi dans l'admin est rendu tel quel (il contient déjà la
 *   marque). Sans titre SEO, le titre de la page reçoit le suffixe du layout.
 * - L'aperçu de lien (Open Graph) est ce qui s'affiche quand on colle l'adresse
 *   du site dans WhatsApp ou Instagram : titre, description, image.
 * - URL canonique et image de partage exigent `NEXT_PUBLIC_SITE_URL`, voir
 *   `lib/site.ts`.
 */
export function pageMetadata(page: Page): Metadata {
  const path = pagePath(page.slug)
  const title = page.seo_title || page.title
  const description = page.seo_description || undefined
  const url = absoluteUrl(path)
  const image = page.seo_image || IMAGE_PARTAGE

  return {
    title: page.seo_title ? { absolute: page.seo_title } : page.title,
    description,
    robots: page.seo_no_index ? 'noindex' : 'index,follow',
    alternates: { canonical: page.canonical_url || url },
    openGraph: {
      type: 'website',
      locale: 'fr_FR',
      siteName: SITE_NAME,
      title,
      description,
      url,
      // Sans adresse publique, Next résoudrait l'image sur `localhost`.
      images: SITE_URL ? [image] : [],
    },
    twitter: { card: 'summary_large_image', title, description, images: SITE_URL ? [image] : [] },
  }
}

/**
 * Balises d'une page projet. Le titre reçoit le suffixe du layout ; la
 * description vient du champ SEO, sinon du texte de la fiche ; l'aperçu de
 * lien montre la photo du projet livré.
 */
export function projetMetadata(projet: Projet): Metadata {
  const path = projetPath(projet.slug)
  const title = [projet.titre, projet.lieu].filter(Boolean).join(' · ')
  const description = projet.seo_description || projet.texte || undefined
  const url = absoluteUrl(path)
  const image = projet.image_apres || IMAGE_PARTAGE

  return {
    title,
    description,
    robots: 'index,follow',
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      locale: 'fr_FR',
      siteName: SITE_NAME,
      title: `${title} — ${SITE_NAME}`,
      description,
      url,
      images: SITE_URL ? [image] : [],
    },
    twitter: { card: 'summary_large_image', title: `${title} — ${SITE_NAME}`, description, images: SITE_URL ? [image] : [] },
  }
}

/**
 * Fiche d'identité de l'entreprise au format schema.org, lue par Google et par
 * les assistants pour savoir qui est Maison K, où elle intervient et ce qu'elle
 * propose. Tout vient de Keystatic : Coordonnées et la collection Prestations.
 * Un champ vide est simplement omis.
 */
export function businessJsonLd(coordonnees: Coordonnees | null, prestations: Prestation[], description?: string | null) {
  const villes = coordonnees?.villes ?? []

  return {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: SITE_NAME,
    description: description || undefined,
    url: absoluteUrl('/'),
    image: absoluteUrl(IMAGE_PARTAGE),
    telephone: coordonnees?.whatsapp || undefined,
    email: coordonnees?.email || undefined,
    address: {
      '@type': 'PostalAddress',
      addressLocality: coordonnees?.ville || undefined,
      addressRegion: 'La Réunion',
      addressCountry: 'RE',
    },
    areaServed: [
      { '@type': 'AdministrativeArea', name: 'La Réunion' },
      ...villes.map((name) => ({ '@type': 'City', name })),
    ],
    founder: { '@type': 'Person', name: FONDATRICE },
    sameAs: coordonnees?.instagram_url ? [coordonnees.instagram_url] : undefined,
    hasOfferCatalog: prestations.length
      ? {
          '@type': 'OfferCatalog',
          name: 'Prestations',
          itemListElement: prestations.map((p) => ({
            '@type': 'Offer',
            itemOffered: { '@type': 'Service', name: p.titre, description: p.description || p.accroche || undefined },
          })),
        }
      : undefined,
  }
}

/** JSON prêt pour une balise `<script>` : `<` est échappé pour ne pas pouvoir la refermer. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
