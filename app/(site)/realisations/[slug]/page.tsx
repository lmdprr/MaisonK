import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { getCoordonnees, getPageBySlug, getProjetBySlug, getProjets } from '@/lib/keystatic'
import { REALISATIONS_SLUG } from '@/lib/site'
import { projetMetadata } from '@/lib/seo'
import type { PageModule } from '@/lib/types'
import ProjetArticle from '@/components/projet/ProjetArticle'
import BandeauCta from '@/components/modules/BandeauCta'

interface Props {
  params: Promise<{ slug: string }>
}

/**
 * Page d'un projet de la collection Réalisations : le récit complet, là où
 * la fiche de `/realisations` n'en donne que le résumé.
 *
 * Même régime que les pages : tout est connu au build, `dynamicParams = false`
 * renvoie un 404 direct pour un slug inconnu (pas de reader sur Workers).
 */
export const dynamicParams = false

export async function generateStaticParams() {
  const projets = await getProjets()
  return projets.map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const found = await getProjetBySlug(slug)
  return found ? projetMetadata(found.projet) : {}
}

type ModuleBandeau = Extract<PageModule, { discriminant: 'bandeau_cta' }>

export default async function ProjetPage({ params }: Props) {
  const { slug } = await params
  const [found, coordonnees, liste] = await Promise.all([getProjetBySlug(slug), getCoordonnees(), getPageBySlug(REALISATIONS_SLUG)])
  if (!found) notFound()

  // Le message WhatsApp pré-rempli nomme le projet d'où part le contact.
  const contexte = coordonnees ? { ...coordonnees, page_origine: found.projet.titre } : null
  // Le bandeau de fin est celui de la page Réalisations : un seul texte à
  // entretenir dans l'admin pour la liste et chacune de ses pages.
  const bandeau = liste?.modules.find((m): m is ModuleBandeau => m.discriminant === 'bandeau_cta')

  return (
    <>
      <ProjetArticle {...found} coordonnees={contexte} />
      {bandeau && <BandeauCta {...bandeau.value} level={2} coordonnees={contexte} />}
    </>
  )
}
