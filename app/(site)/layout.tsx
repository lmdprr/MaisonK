import { HOME_SLUG, getHeader, getFooter, getCoordonnees, getPageBySlug, getPrestations } from '@/lib/keystatic'
import { businessJsonLd, jsonLdScript } from '@/lib/seo'
import Header from '@/components/layout/Header'
import Footer from '@/components/layout/Footer'
import PencilFilter from '@/components/decor/PencilFilter'
import DecorRuntime from '@/components/decor/DecorRuntime'

/**
 * Habillage du site public : en-tête, pied de page, filtre SVG des croquis et
 * runtime des animations.
 *
 * Les routes de ce groupe sont toutes pré-rendues : la lecture des singletons
 * Keystatic n'a lieu qu'au build. `DecorRuntime` est le seul composant client
 * monté ici ; il observe le DOM, ce qui laisse les modules en composants serveur.
 *
 * La balise `application/ld+json` est la fiche d'identité de l'entreprise pour
 * Google et les assistants (voir `businessJsonLd`). Elle est invisible et
 * identique sur toutes les pages ; sa description est celle de l'accueil.
 */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [header, footer, coordonnees, prestations, accueil] = await Promise.all([
    getHeader(),
    getFooter(),
    getCoordonnees(),
    getPrestations(),
    getPageBySlug(HOME_SLUG),
  ])

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(businessJsonLd(coordonnees, prestations, accueil?.seo_description)) }}
      />
      <PencilFilter />
      <Header data={header} coordonnees={coordonnees} />
      <main className="flex-1">{children}</main>
      <Footer data={footer} header={header} coordonnees={coordonnees} />
      <DecorRuntime />
    </>
  )
}
