import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'

/**
 * `/robots.txt` : tout le site public est ouvert aux moteurs, l'admin et les
 * routes techniques ne le sont pas. Le sitemap n'est annoncé que si l'adresse
 * du site est connue.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/keystatic', '/api/'] },
    sitemap: SITE_URL ? `${SITE_URL}/sitemap.xml` : undefined,
  }
}
