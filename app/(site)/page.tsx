import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { HOME_SLUG, getCoordonnees, getPageBySlug } from '@/lib/keystatic'
import { pageMetadata } from '@/lib/seo'
import PageModules from '@/components/modules/PageModules'

/**
 * `/` sert la page d'accueil éditable (la page Keystatic `accueil`).
 *
 * L'adresse principale d'un site doit porter son contenu : c'est elle que les
 * gens partagent et que Google retient. `/accueil` redirige ici de façon
 * permanente (voir `next.config.ts`).
 */
export async function generateMetadata(): Promise<Metadata> {
  const page = await getPageBySlug(HOME_SLUG)
  return page ? pageMetadata(page) : {}
}

export default async function HomePage() {
  const [page, coordonnees] = await Promise.all([getPageBySlug(HOME_SLUG), getCoordonnees()])
  if (!page) notFound()

  return <PageModules page={page} coordonnees={coordonnees} />
}
