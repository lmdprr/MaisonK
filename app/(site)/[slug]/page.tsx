import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { HOME_SLUG, getPageBySlug, getPublishedPageSlugs, getCoordonnees } from '@/lib/keystatic'
import { pageMetadata } from '@/lib/seo'
import PageModules from '@/components/modules/PageModules'

interface Props {
  params: Promise<{ slug: string }>
}

/**
 * Le contenu vit dans le dépôt : l'ensemble des pages est connu au build.
 *
 * `dynamicParams = false` garantit qu'aucune requête n'atteint le serveur pour
 * un slug inconnu (404 direct). Indispensable sur Workers, où le reader
 * Keystatic (système de fichiers) n'existe pas à l'exécution.
 */
export const dynamicParams = false

/** Toutes les pages publiées, sauf l'accueil, servie à la racine par `app/(site)/page.tsx`. */
export async function generateStaticParams() {
  const slugs = await getPublishedPageSlugs()
  return slugs.filter((slug) => slug !== HOME_SLUG).map((slug) => ({ slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const page = await getPageBySlug(slug)
  return page ? pageMetadata(page) : {}
}

export default async function SlugPage({ params }: Props) {
  const { slug } = await params
  const [page, coordonnees] = await Promise.all([getPageBySlug(slug), getCoordonnees()])

  if (!page) notFound()

  return <PageModules page={page} coordonnees={coordonnees} />
}
