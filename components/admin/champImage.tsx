import { fields } from '@keystatic/core'
import { reduireImage } from '@/lib/reduireImage'

/**
 * `fields.image` de Keystatic, avec réduction de l'image dans le navigateur.
 *
 * Keystatic n'a pas d'option pour traiter un fichier déposé. Mais un champ est
 * un simple objet, dont `Input` est le composant de saisie : on le reprend tel
 * quel et on intercepte son `onChange`, appelé une seule fois, quand l'éditeur
 * choisit un fichier. L'image passe par `reduireImage` avant d'entrer dans le
 * formulaire, donc avant le commit. Tout le reste du champ (lecture, écriture
 * du YAML, validation) est celui de Keystatic.
 *
 * Pas de `'use client'` ici : ce fichier est importé par `keystatic.config.ts`,
 * lui-même évalué au build par le reader, qui doit pouvoir appeler cette
 * fonction. Seul `Input` s'exécute dans le navigateur.
 *
 * Non couvert : les images insérées dans un texte riche (`fields.document`),
 * que Keystatic lit par un autre chemin. L'action GitHub les rattrape.
 */
export function champImage<IsRequired extends boolean | undefined>(
  options: Parameters<typeof fields.image<IsRequired>>[0]
): ReturnType<typeof fields.image<IsRequired>> {
  const champ = fields.image(options)
  const InputKeystatic = champ.Input

  return {
    ...champ,
    Input(props) {
      return (
        <InputKeystatic
          {...props}
          onChange={(valeur) => {
            if (!valeur) return props.onChange(valeur)
            // `reduireImage` ne rejette jamais : au pire elle rend l'original.
            void reduireImage(valeur.data, valeur.extension).then((data) => props.onChange({ ...valeur, data }))
          }}
        />
      )
    },
  }
}
