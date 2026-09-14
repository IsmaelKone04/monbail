/* eslint-disable security/detect-non-literal-fs-filename -- chemins dérivés de
   `mkdtemp` (répertoire temporaire aléatoire du test), jamais d'une entrée
   utilisateur */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import ffmpegPath from 'ffmpeg-static';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { processListingVideo } from './video.util.js';

const execFileAsync = promisify(execFile);

/** Génère une courte vidéo de test (mire + son) via le générateur `lavfi` de ffmpeg. */
async function syntheticVideo(
  dir: string,
  opts: { width: number; height: number; durationSeconds: number },
): Promise<Buffer> {
  const out = join(dir, `src-${opts.width}x${opts.height}-${opts.durationSeconds}s.mp4`);
  await execFileAsync(ffmpegPath as string, [
    '-y',
    '-f',
    'lavfi',
    '-i',
    `testsrc=size=${opts.width}x${opts.height}:rate=10:duration=${opts.durationSeconds}`,
    '-f',
    'lavfi',
    '-i',
    `sine=frequency=1000:duration=${opts.durationSeconds}`,
    '-c:v',
    'libx264',
    '-c:a',
    'aac',
    '-pix_fmt',
    'yuv420p',
    out,
  ]);
  return readFile(out);
}

describe('processListingVideo', () => {
  let dir: string;
  let hd: Buffer; // 1920x1080, 2s
  let small: Buffer; // 640x480, 2s

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'monbail-video-test-'));
    [hd, small] = await Promise.all([
      syntheticVideo(dir, { width: 1920, height: 1080, durationSeconds: 2 }),
      syntheticVideo(dir, { width: 640, height: 480, durationSeconds: 2 }),
    ]);
  }, 30_000);

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  });

  it('plafonne la largeur, filigrane, et produit une vignette WebP filigranée', async () => {
    const out = await processListingVideo(hd, {
      maxWidth: 1280,
      watermarkText: 'monbail',
      maxDurationSeconds: 180,
    });
    expect(out.width).toBeLessThanOrEqual(1280);
    expect(out.width % 2).toBe(0);
    expect(out.height % 2).toBe(0);
    expect(out.durationSeconds).toBe(2);

    const posterMeta = await sharp(out.poster).metadata();
    expect(posterMeta.format).toBe('webp');
    expect(posterMeta.width).toBe(out.width);
    expect(posterMeta.height).toBe(out.height);
  }, 30_000);

  it('n’agrandit pas une vidéo plus étroite que la largeur cible', async () => {
    const out = await processListingVideo(small, {
      maxWidth: 1280,
      watermarkText: 'x',
      maxDurationSeconds: 180,
    });
    expect(out.width).toBeLessThanOrEqual(640);
    expect(out.width).toBeGreaterThan(600);
  }, 30_000);

  it('rejette une vidéo dépassant la durée maximale autorisée', async () => {
    await expect(
      processListingVideo(hd, { maxWidth: 1280, watermarkText: 'x', maxDurationSeconds: 1 }),
    ).rejects.toThrow(/trop longue/);
  }, 30_000);
});
