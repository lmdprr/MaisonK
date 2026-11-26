#!/usr/bin/env node
/**
 * Optimise `public/images/**` en place : redimension, recompression,
 * métadonnées supprimées (EXIF, GPS).
 *
 *   node scripts/optimize-images.mjs            # traite ce qui n'est pas dans le manifeste
 *   node scripts/optimize-images.mjs --dry-run  # affiche les gains sans écrire
 *   node scripts/optimize-images.mjs --check    # code de sortie 1 s'il reste des fichiers à traiter
 *   node scripts/optimize-images.mjs --force    # ignore le manifeste (après changement des réglages)
 *
 * Pourquoi en place, sans changer de format ? Keystatic retrouve une image par
 * le chemin écrit dans le YAML : un `.jpg` converti en `.webp` serait un champ
 * vide pour l'admin. La conversion de format se fait à la diffusion
 * (`lib/imageLoader.ts`, `format=auto`).
 *
 * Lancé par l'action GitHub `optimize-images.yml` après chaque push sur `main`
 * qui touche `public/images/**`. Une photo déposée depuis /keystatic arrive
 * déjà réduite par le navigateur (`lib/reduireImage.ts`) : ce script fait la
 * compression finale, et rattrape ce que le navigateur n'a pas traité.
 * Voir docs/optimisation-images.md.
 *
 * Exécution idempotente : `public/images/.optimized.json` associe chaque
 * fichier au SHA-256 de son contenu une fois traité. Un fichier dont le hash
 * est connu est sauté, donc jamais ré-encodé une seconde fois.
 */

import { readdir, readFile, rename, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = path.join(process.cwd(), 'public', 'images')
const MANIFEST = path.join(ROOT, '.optimized.json')

/**
 * Plus grand côté autorisé. Le rendu le plus large du site est le hero à
 * 50 vw, soit ~1 920 px physiques sur un écran Retina de 1 920 px CSS.
 */
const MAX_SIDE = 2000
const JPEG_QUALITY = 80
/** Qualité de la quantification PNG. Monter à 100 si un dégradé se met à baver. */
const PNG_QUALITY = 90
/** En dessous de ce gain, le fichier est déjà bon : on le laisse intact. */
const MIN_GAIN = 0.05
/** Formats laissés tels quels : on les signale au-delà de ce poids. */
const WARN_BYTES = 500 * 1024

const DRY_RUN = process.argv.includes('--dry-run')
const CHECK = process.argv.includes('--check')
const FORCE = process.argv.includes('--force')
const READ_ONLY = DRY_RUN || CHECK

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const ko = (bytes) => `${(bytes / 1024).toFixed(0)} Ko`

/** Liste récursive des fichiers, dotfiles exclus (`.gitkeep`, le manifeste). */
async function walk(dir) {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch (err) {
    if (err.code === 'ENOENT') return []
    throw err
  }

  const files = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...(await walk(full)))
    else if (entry.isFile() && !entry.name.startsWith('.')) files.push(full)
  }
  return files
}

async function readManifest() {
  try {
    return JSON.parse(await readFile(MANIFEST, 'utf8'))
  } catch (err) {
    if (err.code === 'ENOENT') return {}
    throw err
  }
}

/** Renvoie le contenu optimisé, ou `null` si le format n'est pas pris en charge. */
async function optimise(buf, ext) {
  if (ext !== '.jpg' && ext !== '.jpeg' && ext !== '.png') return null

  // `autoOrient` applique l'orientation EXIF avant que les métadonnées ne
  // soient supprimées, sinon une photo de téléphone prise en portrait
  // s'afficherait couchée. Sans `keepMetadata`, sharp retire tout le reste et
  // convertit en sRGB.
  const img = sharp(buf, { failOn: 'none' }).autoOrient()
  const { width = 0, height = 0 } = await img.metadata()
  if (Math.max(width, height) > MAX_SIDE) {
    img.resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
  }

  if (ext === '.png') {
    // Palette quantifiée (équivalent pngquant), transparence conservée.
    return img.png({ palette: true, quality: PNG_QUALITY, compressionLevel: 9 }).toBuffer()
  }
  return img.jpeg({ quality: JPEG_QUALITY, mozjpeg: true, progressive: true }).toBuffer()
}

async function main() {
  const manifest = await readManifest()
  const files = (await walk(ROOT)).sort()
  const next = {}

  let pending = 0
  let saved = 0

  for (const file of files) {
    // Clé POSIX quel que soit l'OS : le manifeste est partagé entre Windows et la CI.
    const key = path.relative(ROOT, file).split(path.sep).join('/')
    const ext = path.extname(file).toLowerCase()
    const before = await readFile(file)
    const hash = sha256(before)

    if (!FORCE && manifest[key] === hash) {
      next[key] = hash
      continue
    }

    let after
    try {
      after = await optimise(before, ext)
    } catch (err) {
      // Fichier illisible : on le laisse en place et hors manifeste, pour
      // qu'il soit retenté au prochain passage. Ce n'est pas une erreur du
      // script : un fichier cassé ne doit pas empêcher de committer les autres.
      console.warn(`⚠ ${key} : illisible (${err.message})`)
      continue
    }

    if (!after) {
      if (before.length > WARN_BYTES) console.warn(`⚠ ${key} : ${ko(before.length)}, format non traité`)
      next[key] = hash
      continue
    }

    const gain = 1 - after.length / before.length
    if (gain < MIN_GAIN) {
      next[key] = hash
      continue
    }

    pending++
    saved += before.length - after.length
    console.log(`${READ_ONLY ? '→' : '✓'} ${key}  ${ko(before.length)} → ${ko(after.length)}  (-${(gain * 100).toFixed(0)} %)`)

    if (READ_ONLY) continue

    // Écriture atomique : pas de fichier tronqué si le process est interrompu.
    await writeFile(`${file}.tmp`, after)
    await rename(`${file}.tmp`, file)
    next[key] = sha256(after)
  }

  if (!READ_ONLY) {
    await writeFile(MANIFEST, `${JSON.stringify(next, null, 2)}\n`)
  }

  console.log(
    `\n${DRY_RUN ? '[dry-run] ' : ''}${pending} fichier(s) ${READ_ONLY ? 'à optimiser' : 'optimisé(s)'}, ${ko(saved)} gagnés, ${files.length} au total.`
  )
  if (CHECK && pending > 0) process.exitCode = 1
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
