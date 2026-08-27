import sharp from 'sharp';

export interface ProcessedPhoto {
  /** WebP filigrané, redimensionné. */
  webp: Buffer;
  /** Hash perceptuel (average hash) sur 64 bits, en hexadécimal. */
  phash: string;
  width: number;
  height: number;
}

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (c) =>
    c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c === "'" ? '&apos;' : '&quot;',
  );
}

/**
 * Filigrane répété en diagonale : dissuade la réutilisation des photos sur
 * d'autres sites et signale l'origine monbail. Le motif s'adapte à la taille.
 */
function watermarkSvg(width: number, height: number, text: string): Buffer {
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
 * Prépare une photo d'annonce pour diffusion publique : recadrage à la largeur
 * cible, filigrane diagonal, sortie WebP, et empreinte perceptuelle.
 */
export async function processListingPhoto(
  original: Buffer,
  opts: { maxWidth: number; watermarkText: string },
): Promise<ProcessedPhoto> {
  const base = sharp(original, { failOn: 'none' }).rotate();
  const meta = await base.metadata();
  const targetWidth = Math.min(opts.maxWidth, meta.width ?? opts.maxWidth);

  const resized = await base
    .resize({ width: targetWidth, withoutEnlargement: true })
    .toBuffer();
  const { width, height } = await sharp(resized).metadata();
  const w = width ?? targetWidth;
  const h = height ?? targetWidth;

  const webp = await sharp(resized)
    .composite([{ input: watermarkSvg(w, h, opts.watermarkText), top: 0, left: 0 }])
    .webp({ quality: 80 })
    .toBuffer();

  return { webp, phash: await averageHash(resized), width: w, height: h };
}
