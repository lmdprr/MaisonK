/**
 * Réduit une image dans le navigateur, avant que Keystatic ne la committe.
 *
 * Une photo de téléphone fait 4 à 12 Mo et embarque ses métadonnées (modèle
 * d'appareil, coordonnées GPS). Une fois committée, git la garde pour toujours,
 * même remplacée. La réduire ici est le seul moyen d'empêcher l'original
 * d'atteindre le dépôt : l'action GitHub `optimize-images.yml` ne passe
 * qu'après le commit.
 *
 * Ce qui est fait :
 * - JPEG ou PNG plus grand que `MAX_SIDE` : redimensionné ;
 * - JPEG porteur de métadonnées (EXIF, XMP) : ré-encodé, ce qui les supprime,
 *   l'orientation étant appliquée aux pixels au passage ;
 * - tout le reste (image déjà petite et sans métadonnées, WebP, SVG…) : rendu
 *   tel quel, pour ne pas recompresser sans raison.
 *
 * Le format ne change jamais : Keystatic garde l'extension du fichier déposé.
 * La compression finale (mozjpeg, palette PNG) reste le travail de
 * `scripts/optimize-images.mjs`. On encode donc ici en haute qualité, pour que
 * ce second passage parte d'une source propre.
 *
 * Aucune erreur ne remonte : si le navigateur ne sait pas décoder le fichier,
 * il est rendu tel quel et l'action GitHub fera ce qu'elle peut.
 */

/** Plus grand côté autorisé. Même valeur que dans `scripts/optimize-images.mjs`. */
const MAX_SIDE = 2000
const JPEG_QUALITY = 0.9

const TYPES: Record<string, 'image/jpeg' | 'image/png'> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
}

/**
 * Vrai si le JPEG contient un segment APP1 (EXIF ou XMP), là où vivent les
 * coordonnées GPS. On ne lit que les en-têtes, jusqu'au début des pixels.
 */
function aDesMetadonnees(data: Uint8Array): boolean {
  let i = 2 // après le marqueur de début d'image
  while (i + 4 <= data.length && data[i] === 0xff) {
    const marqueur = data[i + 1]
    if (marqueur === 0xe1) return true
    if (marqueur === 0xda) return false // début des pixels
    i += 2 + ((data[i + 2] << 8) | data[i + 3])
  }
  return false
}

export async function reduireImage(data: Uint8Array, extension: string): Promise<Uint8Array> {
  const type = TYPES[extension.toLowerCase()]
  if (!type) return data

  try {
    // `from-image` : l'orientation EXIF est appliquée aux pixels, sinon une
    // photo prise en portrait ressortirait couchée une fois l'EXIF supprimé.
    const bitmap = await createImageBitmap(new Blob([data as BlobPart], { type }), { imageOrientation: 'from-image' })
    const plusGrandCote = Math.max(bitmap.width, bitmap.height)
    const tropGrande = plusGrandCote > MAX_SIDE

    if (!tropGrande && !(type === 'image/jpeg' && aDesMetadonnees(data))) {
      bitmap.close()
      return data
    }

    const echelle = Math.min(1, MAX_SIDE / plusGrandCote)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * echelle)
    canvas.height = Math.round(bitmap.height * echelle)
    const ctx = canvas.getContext('2d')
    if (!ctx) return data
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, JPEG_QUALITY))
    if (!blob) return data
    return new Uint8Array(await blob.arrayBuffer())
  } catch {
    return data
  }
}
