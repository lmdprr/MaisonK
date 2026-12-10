import ModuleRenderer from './ModuleRenderer'
import type { Coordonnees, Page } from '@/lib/types'

interface Props {
  page: Page
  coordonnees: Coordonnees | null
}

/**
 * Rendu d'une page : la liste ordonnée de ses modules. Partagé par la racine
 * (`/`, la page d'accueil) et par `/[slug]` (toutes les autres).
 *
 * Coordonnées est transmis à chaque module avec le titre de la page en cours
 * (`page_origine`), que `lib/links.ts` glisse dans le message WhatsApp
 * pré-rempli : on sait ainsi de quelle page vient un contact.
 */
export default function PageModules({ page, coordonnees }: Props) {
  const contexte = coordonnees ? { ...coordonnees, page_origine: page.title } : null

  return (
    <>
      {page.modules.map((mod, index) => (
        <ModuleRenderer key={index} module={mod} index={index} pageSlug={page.slug} coordonnees={contexte} />
      ))}
    </>
  )
}
