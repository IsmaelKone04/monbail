import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { processListingPhoto } from './image.util.js';

async function solid(color: { r: number; g: number; b: number }, w = 800, h = 600): Promise<Buffer> {
  return sharp({ create: { width: w, height: h, channels: 3, background: color } })
    .jpeg()
    .toBuffer();
}

describe('processListingPhoto', () => {
  it('produit un WebP filigrané redimensionné à la largeur cible', async () => {
    const original = await solid({ r: 40, g: 120, b: 90 }, 3000, 2000);
    const out = await processListingPhoto(original, { maxWidth: 1600, watermarkText: 'monbail' });

    const meta = await sharp(out.webp).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1600);
    expect(out.phash).toMatch(/^[0-9a-f]{16}$/);
  });

  it('n’agrandit pas une image plus petite que la largeur cible', async () => {
    const original = await solid({ r: 10, g: 10, b: 10 }, 640, 480);
    const out = await processListingPhoto(original, { maxWidth: 1600, watermarkText: 'x' });
    const meta = await sharp(out.webp).metadata();
    expect(meta.width).toBe(640);
  });

  it('donne des empreintes différentes pour deux images différentes', async () => {
    const a = await processListingPhoto(await solid({ r: 0, g: 0, b: 0 }), {
      maxWidth: 800,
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
    const b = await processListingPhoto(checker, { maxWidth: 800, watermarkText: 'x' });
    expect(a.phash).not.toBe(b.phash);
  });
});
