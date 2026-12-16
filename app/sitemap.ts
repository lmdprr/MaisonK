import type { MetadataRoute } from 'next'
import { getPageBySlug, getProjets, getPublishedPageSlugs } from '@/lib/keystatic'
import { SITE_URL, pagePath, projetPath } from '@/lib/site'

/**
 * `/sitemap.xml` : la liste des pages publiées et indexables, générée au build
 * depuis Keystatic, suivie des pages projet. Une page passée en brouillon ou
 * en « ne pas indexer » en sort toute seule.
 *
 * Vide tant que `NEXT_PUBLIC_SITE_URL` n'est pas renseignée : un sitemap
 * n'accepte que des adresses absolues.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!SITE_URL) return []

  const slugs = await getPublishedPageSlugs()
  const [pages, projets] = await Promise.all([Promise.all(slugs.map((slug) => getPageBySlug(slug))), getProjets()])

  const paths = pages.flatMap((page) => (page && !page.seo_no_index ? [pagePath(page.slug)] : [])).sort()
  const projetPaths = projets.map((p) => projetPath(p.slug))

  return [...paths, ...projetPaths].map((path) => ({ url: `${SITE_URL}${path}` }))
}
