import sharp from 'sharp';

export type PhotoVariantName = 'thumb' | 'medium' | 'full';

export interface ProcessedPhotoVariant {
  /** WebP filigrané, redimensionné à cette variante. */
  webp: Buffer;
  width: number;
  height: number;
}

export interface ProcessedPhoto {
  /** Les trois tailles servies publiquement (voir C5 — pas de redimensionnement à la volée). */
  variants: Record<PhotoVariantName, ProcessedPhotoVariant>;
  /** Hash perceptuel (average hash) sur 64 bits, en hexadécimal — invariant à la taille de sortie. */
  phash: string;
}

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (c) =>
    c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c === "'" ? '&apos;' : '&quot;',
  );
}

/**
 * Filigrane répété en diagonale : dissuade la réutilisation des photos sur
 * d'autres sites et signale l'origine monbail. Le motif s'adapte à la taille.
 * Exporté : réutilisé tel quel par `video.util.ts` (filigrane vidéo, C+vidéo).
 */
export function watermarkSvg(width: number, height: number, text: string): Buffer {
  const safe = escapeXml(text);
  const fontSize = Math.max(14, Math.round(width / 38));
  const step = fontSize * 14;
  const rows: string[] = [];
  for (let y = step; y < height + step; y += step) {
    for (let x = -step; x < width + step; x += step) {
      rows.push(
        `<text x="${x}" y="${y}" font-family="Arial, sans-serif" font-size="${fontSize}" ` +
          `fill="rgba(255,255,255,0.28)" transform="rotate(-30 ${x} ${y})">${safe}</text>`,
      );
    }
  }
  return Buffer.from(
    `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${rows.join('')}</svg>`,
  );
}

/** Average hash : 8×8 niveaux de gris, bit = pixel ≥ moyenne. */
async function averageHash(input: Buffer): Promise<string> {
  const raw = await sharp(input)
    .greyscale()
    .resize(8, 8, { fit: 'fill' })
    .raw()
    .toBuffer();
  const mean = raw.reduce((sum, v) => sum + v, 0) / raw.length;
  let bits = '';
  for (const v of raw) bits += v >= mean ? '1' : '0';
  let hex = '';
  for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

/**
 * Prépare une photo d'annonce pour diffusion publique : recadrage à trois
 * largeurs cibles (thumb / medium / full — le stockage objet ne redimensionne
 * pas à la volée, voir C5), filigrane diagonal sur chacune, sortie WebP, et une
 * empreinte perceptuelle unique calculée sur l'image orientée d'origine.
 */
export async function processListingPhoto(
  original: Buffer,
  opts: { widths: Record<PhotoVariantName, number>; watermarkText: string },
): Promise<ProcessedPhoto> {
  // `.rotate()` sans argument applique l'orientation EXIF puis la retire : les
  // variantes et le hash partent tous de la même image « à l'endroit ».
  const rotated = await sharp(original, { failOn: 'none' }).rotate().toBuffer();
  const sourceMeta = await sharp(rotated).metadata();
  const sourceWidth = sourceMeta.width ?? Math.max(...Object.values(opts.widths));
  const phash = await averageHash(rotated);

  async function renderVariant(targetWidth: number): Promise<ProcessedPhotoVariant> {
    const w = Math.min(targetWidth, sourceWidth);
    const resized = await sharp(rotated)
      .resize({ width: w, withoutEnlargement: true })
      .toBuffer();
    const { width, height } = await sharp(resized).metadata();
    const ww = width ?? w;
    const hh = height ?? w;
    const webp = await sharp(resized)
      .composite([{ input: watermarkSvg(ww, hh, opts.watermarkText), top: 0, left: 0 }])
      .webp({ quality: 80 })
      .toBuffer();
    return { webp, width: ww, height: hh };
  }

  const [thumb, medium, full] = await Promise.all([
    renderVariant(opts.widths.thumb),
    renderVariant(opts.widths.medium),
    renderVariant(opts.widths.full),
  ]);

  return { variants: { thumb, medium, full }, phash };
}
