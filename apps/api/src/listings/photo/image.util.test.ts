import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { processListingPhoto } from './image.util.js';

const WIDTHS = { thumb: 480, medium: 900, full: 1600 };

async function solid(color: { r: number; g: number; b: number }, w = 800, h = 600): Promise<Buffer> {
  return sharp({ create: { width: w, height: h, channels: 3, background: color } })
    .jpeg()
    .toBuffer();
}

describe('processListingPhoto', () => {
  it('produit les trois variantes WebP filigranées, chacune à sa largeur cible', async () => {
    const original = await solid({ r: 40, g: 120, b: 90 }, 3000, 2000);
    const out = await processListingPhoto(original, { widths: WIDTHS, watermarkText: 'monbail' });

    for (const [name, width] of Object.entries(WIDTHS) as Array<[keyof typeof WIDTHS, number]>) {
      const meta = await sharp(out.variants[name].webp).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.width).toBe(width);
      expect(out.variants[name].width).toBe(width);
    }
    expect(out.phash).toMatch(/^[0-9a-f]{16}$/);
  });

  it('n’agrandit aucune variante au-delà de la largeur source', async () => {
    const original = await solid({ r: 10, g: 10, b: 10 }, 640, 480);
    const out = await processListingPhoto(original, { widths: WIDTHS, watermarkText: 'x' });
    // Source à 640px : thumb (480) reste normale, medium et full sont plafonnées à 640.
    expect(out.variants.thumb.width).toBe(480);
    expect(out.variants.medium.width).toBe(640);
    expect(out.variants.full.width).toBe(640);
  });

  it('la variante thumb est bien plus légère que la full', async () => {
    const original = await solid({ r: 80, g: 30, b: 200 }, 3000, 2000);
    const out = await processListingPhoto(original, { widths: WIDTHS, watermarkText: 'x' });
    expect(out.variants.thumb.webp.byteLength).toBeLessThan(out.variants.full.webp.byteLength);
  });

  it('donne des empreintes différentes pour deux images différentes', async () => {
    const a = await processListingPhoto(await solid({ r: 0, g: 0, b: 0 }), {
      widths: WIDTHS,
      watermarkText: 'x',
    });
    const checker = await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 255, g: 255, b: 255 } },
    })
      .composite([
        {
          input: {
            create: { width: 400, height: 600, channels: 3, background: { r: 0, g: 0, b: 0 } },
          },
          left: 0,
          top: 0,
        },
      ])
      .jpeg()
      .toBuffer();
    const b = await processListingPhoto(checker, { widths: WIDTHS, watermarkText: 'x' });
    expect(a.phash).not.toBe(b.phash);
  });
});
