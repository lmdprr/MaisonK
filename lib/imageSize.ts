import { readFile } from 'node:fs/promises'
import path from 'node:path'

export interface ImageSize {
  width: number
  height: number
}

/**
 * Dimensions d'une image de `public/`, lues dans l'en-tête du fichier.
 *
 * Sert aux mises en page qui respectent le format d'origine (galerie d'un
 * projet, où portraits et paysages se côtoient) : `next/image` a besoin de la
 * largeur et de la hauteur pour réserver la place avant le chargement.
 * Keystatic ne stocke que le chemin, d'où cette lecture.
 *
 * Appelée uniquement pendant le pré-rendu : le runtime Workers n'a pas de
 * système de fichiers, et les pages qui s'en servent sont toutes statiques.
 * JPEG et PNG seulement, ce que produit l'admin. Tout autre cas renvoie
 * `null` et l'appelant retombe sur un format par défaut.
 */
export async function getImageSize(src: string | null | undefined): Promise<ImageSize | null> {
  if (!src || !src.startsWith('/')) return null
  try {
    const buf = await readFile(path.join(process.cwd(), 'public', src))
    return readPng(buf) ?? readJpeg(buf)
  } catch {
    return null
  }
}

function readPng(buf: Buffer): ImageSize | null {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

/** Parcourt les segments jusqu'au premier SOF, qui porte hauteur et largeur. */
function readJpeg(buf: Buffer): ImageSize | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let offset = 2
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) return null
    const marker = buf[offset + 1]
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isSof) return { width: buf.readUInt16BE(offset + 7), height: buf.readUInt16BE(offset + 5) }
    offset += 2 + buf.readUInt16BE(offset + 2)
  }
  return null
}
