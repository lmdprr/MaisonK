import type { MetadataRoute } from 'next'
import { getPageBySlug, getPublishedPageSlugs } from '@/lib/keystatic'
import { SITE_URL, pagePath } from '@/lib/site'

/**
 * `/sitemap.xml` : la liste des pages publiées et indexables, générée au build
 * depuis Keystatic. Une page passée en brouillon ou en « ne pas indexer » en
 * sort toute seule.
 *
 * Vide tant que `NEXT_PUBLIC_SITE_URL` n'est pas renseignée : un sitemap
 * n'accepte que des adresses absolues.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!SITE_URL) return []

  const slugs = await getPublishedPageSlugs()
  const pages = await Promise.all(slugs.map((slug) => getPageBySlug(slug)))

  return pages
    .flatMap((page) => (page && !page.seo_no_index ? [pagePath(page.slug)] : []))
    .sort()
    .map((path) => ({ url: `${SITE_URL}${path}` }))
}
