#!/usr/bin/env node
/**
 * Fabrique les images d'identité du site à partir du logo et d'une photo :
 *
 *   public/partage.jpg    image de partage (1 200 × 630), celle qui s'affiche
 *                         quand on colle l'adresse du site dans WhatsApp,
 *                         Instagram ou un SMS
 *   app/favicon.ico       icône d'onglet, pour les navigateurs qui ne lisent
 *                         pas `app/icon.svg`
 *   app/apple-icon.png    icône de l'écran d'accueil sur iPhone
 *
 *   node scripts/gen-identite.mjs
 *
 * À relancer si le logo ou la photo choisie changent. Les fichiers produits
 * sont versionnés : rien n'est généré au build.
 *
 * L'image de partage vit hors de `public/images` exprès : ce n'est pas du
 * contenu Keystatic, et `optimize-images.mjs` ne doit pas la recompresser.
 */

import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = process.cwd()
const LOGO = path.join(ROOT, 'public/images/logo/logo.png')
/** Première photo du diaporama d'accueil. */
const PHOTO = path.join(ROOT, 'public/images/hero/accueil/modules/0/value/slides/0/image.jpg')
const ICONE = path.join(ROOT, 'app/icon.svg')

const CREME = '#EDEAE4'
const BORDEAUX = '#551020'

async function partage() {
  const W = 1200
  const H = 630
  const PANNEAU = 520 // largeur du panneau crème qui porte le logo

  const photo = await sharp(PHOTO).resize(W - PANNEAU, H, { fit: 'cover', position: 'centre' }).toBuffer()
  const logo = await sharp(LOGO).resize({ width: 380 }).toBuffer()
  const { height: logoH = 0 } = await sharp(logo).metadata()
  // Filet bordeaux entre le panneau et la photo, rappel des bordures du site.
  const filet = await sharp({ create: { width: 6, height: H, channels: 3, background: BORDEAUX } }).png().toBuffer()

  await sharp({ create: { width: W, height: H, channels: 3, background: CREME } })
    .composite([
      { input: logo, left: Math.round((PANNEAU - 380) / 2), top: Math.round((H - logoH) / 2) },
      { input: photo, left: PANNEAU, top: 0 },
      { input: filet, left: PANNEAU, top: 0 },
    ])
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(path.join(ROOT, 'public/partage.jpg'))
}

async function icones() {
  const svg = await readFile(ICONE, 'utf8')

  // iOS arrondit lui-même les angles : on lui donne un carré plein.
  const carre = svg.replace('rx="6"', 'rx="0"')
  await sharp(Buffer.from(carre), { density: 1200 }).resize(180, 180).png().toFile(path.join(ROOT, 'app/apple-icon.png'))

  // Un .ico peut contenir un PNG tel quel : en-tête de 6 octets, une entrée de
  // 16 octets, puis l'image.
  const png = await sharp(Buffer.from(svg), { density: 1200 }).resize(48, 48).png().toBuffer()
  const entete = Buffer.alloc(22)
  entete.writeUInt16LE(1, 2) // type : icône
  entete.writeUInt16LE(1, 4) // une image
  entete.writeUInt8(48, 6) // largeur
  entete.writeUInt8(48, 7) // hauteur
  entete.writeUInt16LE(1, 10) // plans
  entete.writeUInt16LE(32, 12) // bits par pixel
  entete.writeUInt32LE(png.length, 14)
  entete.writeUInt32LE(22, 18) // position de l'image
  await writeFile(path.join(ROOT, 'app/favicon.ico'), Buffer.concat([entete, png]))
}

await partage()
await icones()
console.log('✓ public/partage.jpg, app/favicon.ico, app/apple-icon.png')
