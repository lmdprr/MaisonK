import Link from 'next/link'
import { DocumentRenderer } from '@keystatic/core/renderer'
import Image from '@/components/ui/Img'
import type { Coordonnees, Projet } from '@/lib/types'
import { REALISATIONS_SLUG, projetPath } from '@/lib/site'
import { getImageSize } from '@/lib/imageSize'
import Section from '@/components/ui/Section'
import Heading from '@/components/ui/Heading'
import Eyebrow from '@/components/ui/Eyebrow'
import ArrowLink from '@/components/ui/ArrowLink'
import AvantApres from '@/components/interactive/AvantApres'
import { RoomSketch, SketchIcon } from '@/components/decor/Sketches'
import Wall, { Flower } from '@/components/decor/Wall'
/** Couleurs des quadrilobes du portfolio (vieux rose, sauge, terracotta), en rotation sur les puces. */
const PUCES = ['#B9878F', '#8BC1A9', '#C07454']

interface Props {
  projet: Projet
  precedent: Projet | null
  suivant: Projet | null
  coordonnees: Coordonnees | null
}

/** Zoom lent au survol, même courbe que les cartes de la galerie. */
const ZOOM = 'transition-transform duration-[1.2s] ease-[cubic-bezier(.2,.7,.2,1)] group-hover:scale-105'

/** Format réservé à une image dont les dimensions n'ont pas pu être lues. */
const FORMAT_PAR_DEFAUT = { width: 4, height: 3 }

/**
 * Récit d'un projet, dans l'ordre du portfolio : en-tête (titre, lieu, mission,
 * photo du lieu livré), contexte et parti pris décoratif, volets
 * (aménagement, décoration, optimisation…), avant / après et galerie,
 * résultat final, puis navigation vers les projets voisins.
 *
 * La galerie garde le format d'origine de chaque image, en colonnes : les
 * photos de chantier sont souvent en portrait, les rendus 3D en paysage, et
 * un recadrage commun couperait l'un ou l'autre. La légende dit ce que l'on
 * regarde, en particulier quand c'est un projet 3D et non une réalisation.
 *
 * Chaque section n'existe que si son contenu est renseigné : une fiche qui
 * n'a que son résumé et sa photo donne une page courte mais complète. Le
 * bandeau d'appel à l'action est ajouté par la route, depuis la page
 * Réalisations.
 */
export default async function ProjetArticle({ projet, precedent, suivant }: Props) {
  const p = projet
  const meta = [p.lieu, p.type].filter(Boolean).join(' · ')
  const hasContexte = Array.isArray(p.contexte) && p.contexte.length > 0
  const document = p.contexte as Parameters<typeof DocumentRenderer>[0]['document']
  const volets = p.volets.filter((v) => v.titre && v.points.length > 0)
  const galerie = await Promise.all(
    p.galerie
      .filter((g) => g.image)
      .map(async (g) => ({ ...g, image: g.image!, taille: (await getImageSize(g.image)) ?? FORMAT_PAR_DEFAUT }))
  )
  const hasResultat = p.resultats.length > 0 || p.citation || p.retour_client

  return (
    <article data-projet={p.slug}>
      {/* ── En-tête ── */}
      <Section module="projet_entete" padding="tight" className="isolate overflow-hidden">
        <Wall
          variant="corner"
          className="pointer-events-none absolute right-0 top-0 -z-10 size-[min(38vw,420px)] [mask-image:radial-gradient(circle_at_100%_0,#000_40%,transparent_75%)]"
        />
        <div className="grid gap-[clamp(40px,6vw,96px)] [&>*]:min-w-0 md:grid-cols-2 md:items-center">
          <div data-reveal="" className="flex flex-col items-start">
            {/* L'eyebrow est le fil d'Ariane : retour à la liste */}
            <Link href={`/${REALISATIONS_SLUG}`} className="eyebrow mb-[22px] transition-colors duration-300 hover:text-(--accent-hover)" data-icone="cadre">
              <SketchIcon name="cadre" className="size-[26px]" />
              Réalisations
            </Link>
            <Heading level={1} className="text-[clamp(42px,5vw,76px)]">{p.titre}</Heading>
            {meta && <p className="mt-5 text-[13px] uppercase tracking-[.12em] text-(--fg-muted)">{meta}</p>}
            {p.mission && <p className="mt-6 max-w-[34ch] font-serif text-[clamp(22px,2vw,28px)] italic leading-[1.3] text-(--accent)">{p.mission}</p>}
            {p.texte && <p className="lead mt-6">{p.texte}</p>}
            <RoomSketch kind={p.type_piece} className="mt-8 h-14 w-24" />
          </div>
          {p.image_apres && (
            <figure data-reveal="" className="relative">
              {/* Cadre décalé façon passe-partout, comme le comparateur */}
              <span aria-hidden="true" className="pointer-events-none absolute -bottom-3.5 -right-3.5 left-3.5 top-3.5 rounded-mk border border-terracotta opacity-55" />
              <div className="relative aspect-[4/3] overflow-hidden rounded-mk bg-sable">
                <Image src={p.image_apres} alt={p.titre} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" priority />
              </div>
            </figure>
          )}
        </div>
      </Section>

      {/* ── Contexte et parti pris ── */}
      {(hasContexte || p.parti_pris) && (
        <Section module="projet_contexte" fond="sable">
          <div className="grid gap-[clamp(40px,6vw,96px)] [&>*]:min-w-0 md:grid-cols-2 md:items-start">
            {hasContexte && (
              <div data-reveal="">
                <Eyebrow className="mb-[22px]">Le contexte</Eyebrow>
                <div className="prose-mk lead max-w-[52ch]">
                  <DocumentRenderer document={document} />
                </div>
              </div>
            )}
            {p.parti_pris && (
              <div data-reveal="" data-reveal-delay="0.1s" className={hasContexte ? 'md:sticky md:top-24' : 'md:col-span-2'}>
                <Eyebrow icone="fauteuil" className="mb-[22px]">Mon parti pris décoratif</Eyebrow>
                <p className="max-w-[40ch] font-serif text-[clamp(21px,1.9vw,27px)] italic leading-[1.4] text-(--fg)">{p.parti_pris}</p>
              </div>
            )}
          </div>
        </Section>
      )}

      {/* ── Volets : aménagement, décoration, optimisation… ── */}
      {volets.length > 0 && (
        <Section module="projet_volets">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-[clamp(24px,3vw,48px)]">
            {volets.map((v, index) => {
              const color = PUCES[index % PUCES.length]
              return (
                <div key={`${index}-${v.titre}`} data-reveal="" data-reveal-delay={`${index * 0.1}s`} className="border-t border-(--line-strong) pt-[22px]">
                  <Flower color={color} className="size-7" />
                  <h2 className="mt-4 text-[26px]">{v.titre}</h2>
                  <ul className="mt-4 flex flex-col gap-3 text-(--fg-2)">
                    {v.points.map((point) => (
                      <li key={point} className="flex gap-3">
                        <Flower color={color} className="mt-[7px] size-2.5 shrink-0" />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
        </Section>
      )}

      {/* ── Avant / après et galerie ── */}
      {(p.image_avant || galerie.length > 0) && (
        <Section module="projet_galerie" fond="sable" size="grid">
          {p.image_avant && (
            <>
              <div data-reveal="" className="mb-head flex flex-col gap-[18px]">
                <Eyebrow>Avant / après</Eyebrow>
                <Heading level={2}>
                  Le potentiel projeté, <em>puis révélé</em>
                </Heading>
              </div>
              <AvantApres
                mode="solo"
                aide="glissez"
                projets={[{ slug: p.slug, titre: p.titre, lieu: p.lieu, type: p.type, image_apres: p.image_apres, image_avant: p.image_avant, note: p.note }]}
              />
            </>
          )}
          {galerie.length > 0 && (
            <ul className={`[--gap:clamp(16px,2.5vw,36px)] columns-1 gap-(--gap) sm:columns-2 lg:columns-3 ${p.image_avant ? 'mt-[clamp(48px,6vw,88px)]' : ''}`}>
              {galerie.map((g, index) => (
                <li key={`${index}-${g.image}`} data-reveal="" className="mb-(--gap) break-inside-avoid">
                  <figure className="group">
                    <div className="overflow-hidden rounded-mk bg-sable-2">
                      <Image
                        src={g.image}
                        alt={g.alt ?? ''}
                        width={g.taille.width}
                        height={g.taille.height}
                        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                        className={`h-auto w-full ${ZOOM}`}
                      />
                    </div>
                    {g.legende && <figcaption className="mt-3 text-[13px] uppercase tracking-[.1em] text-(--fg-muted)">{g.legende}</figcaption>}
                  </figure>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {/* ── Résultat final ── */}
      {hasResultat && (
        <Section module="projet_resultat" fond="sombre">
          <div className="grid gap-[clamp(40px,6vw,96px)] [&>*]:min-w-0 md:grid-cols-2 md:items-start">
            <div data-reveal="">
              <Eyebrow className="mb-[22px]">Résultat final</Eyebrow>
              {p.resultats.length > 0 && (
                <ul className="flex flex-col gap-5 text-lg">
                  {p.resultats.map((r, index) => (
                    <li key={r} className="flex gap-4">
                      <Flower color={PUCES[index % PUCES.length]} className="mt-[5px] size-4 shrink-0" />
                      <span className="max-w-[46ch]">{r}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {(p.citation || p.retour_client) && (
              <div data-reveal="" data-reveal-delay="0.1s" className="flex flex-col gap-10 md:pt-[46px]">
                {p.citation && <p className="max-w-[28ch] font-serif text-[clamp(24px,2.6vw,38px)] italic leading-[1.25] text-(--accent)">{p.citation}</p>}
                {p.retour_client && (
                  <div>
                    <Eyebrow className="mb-4">Retour client</Eyebrow>
                    <p className="max-w-[48ch] text-(--fg-2)">{p.retour_client}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </Section>
      )}

      {/* ── Navigation entre projets ── */}
      <Section module="projet_navigation" padding="none" className="border-t border-(--line) py-[clamp(32px,4vw,56px)]">
        <nav aria-label="Autres réalisations" className="grid items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
          <div>{precedent && <VoisinLink projet={precedent} sens="precedent" />}</div>
          <ArrowLink label="Toutes les réalisations" url={`/${REALISATIONS_SLUG}`} className="justify-self-start md:justify-self-center" />
          <div className="md:text-right">{suivant && <VoisinLink projet={suivant} sens="suivant" />}</div>
        </nav>
      </Section>
    </article>
  )
}

/** Lien vers le projet voisin : petit libellé, puis le titre en serif. */
function VoisinLink({ projet, sens }: { projet: Projet; sens: 'precedent' | 'suivant' }) {
  const suivant = sens === 'suivant'
  const arrow = (
    <span
      aria-hidden="true"
      className={`inline-block transition-transform duration-500 ease-[cubic-bezier(.5,0,.2,1)] ${
        suivant ? 'origin-left group-hover:translate-x-1 group-hover:scale-x-[1.4]' : 'origin-right group-hover:-translate-x-1 group-hover:scale-x-[1.4]'
      }`}
    >
      {suivant ? '→' : '←'}
    </span>
  )

  return (
    <Link href={projetPath(projet.slug)} className={`group inline-flex flex-col gap-1.5 ${suivant ? 'md:items-end' : ''}`}>
      <span className="text-[13px] uppercase tracking-[.14em] text-(--fg-muted)">{suivant ? 'Projet suivant' : 'Projet précédent'}</span>
      <span className="flex items-center gap-2.5 font-serif text-[clamp(20px,1.8vw,26px)] transition-colors duration-300 group-hover:text-(--accent)">
        {!suivant && arrow}
        {projet.titre}
        {suivant && arrow}
      </span>
    </Link>
  )
}
