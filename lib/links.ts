/**
 * Résolution des liens saisis dans Keystatic.
 *
 * Un champ URL (lien fléché, bouton, CTA du header) accepte la valeur spéciale
 * `whatsapp` : le lien wa.me est alors construit depuis le singleton
 * Coordonnées, pour que le numéro ne soit saisi qu'à un seul endroit.
 */

import type { Coordonnees, Lien } from './types'
import { SITE_NAME } from './site'

/**
 * @returns l'URL prête à l'emploi, ou `null` si vide ou non résolvable
 * (`whatsapp` sans numéro renseigné).
 */
export function resolveUrl(url: string | null | undefined, coordonnees: Coordonnees | null): string | null {
  if (!url) return null
  if (url.trim().toLowerCase() === 'whatsapp') return whatsappUrl(coordonnees)
  return url
}

/**
 * Lien wa.me depuis le numéro international de Coordonnées (chiffres seuls).
 *
 * Le message est pré-rempli avec la page d'où part le clic, quand elle est
 * connue (`page_origine`, posé par `PageModules`). Le visiteur complète et
 * envoie : le destinataire sait d'où vient chaque contact, sans outil de
 * mesure ni cookie. L'en-tête et le pied de page, communs à toutes les pages,
 * donnent le message générique.
 */
export function whatsappUrl(coordonnees: Coordonnees | null): string | null {
  const digits = coordonnees?.whatsapp?.replace(/\D/g, '')
  if (!digits) return null

  const origine = coordonnees?.page_origine?.trim()
  const message = origine
    ? `Bonjour, je vous écris depuis la page « ${origine} » du site ${SITE_NAME}.`
    : `Bonjour, je vous écris depuis le site ${SITE_NAME}.`
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}

/**
 * Lien affichable : label non vide et URL résolue. `external` pilote
 * `target="_blank"` dans les composants (`ArrowLink`, `PaintButton`).
 *
 * @returns `null` si le lien est incomplet, ce qui permet d'écrire
 * `{lien && <ArrowLink {...lien} />}` sans autre garde.
 */
export function resolveLien(
  lien: Lien | null | undefined,
  coordonnees: Coordonnees | null
): { label: string; url: string; external: boolean } | null {
  const label = lien?.label?.trim()
  const url = resolveUrl(lien?.url, coordonnees)
  if (!label || !url) return null
  return { label, url, external: /^(https?:|mailto:|tel:)/.test(url) }
}
