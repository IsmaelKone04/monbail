/* eslint-disable security/detect-non-literal-fs-filename -- tous les chemins
   sont dérivés de `mkdtemp` (répertoire temporaire aléatoire), jamais d'une
   entrée utilisateur directe */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import sharp from 'sharp';
import { watermarkSvg } from '../photo/image.util.js';

const execFileAsync = promisify(execFile);

export interface ProcessedVideo {
  /** MP4 (H.264/AAC, faststart) filigrané, redimensionné à `maxWidth` au plus. */
  video: Buffer;
  /** Vignette WebP filigranée, extraite à ~10 % de la durée. */
  poster: Buffer;
  width: number;
  height: number;
  durationSeconds: number;
}

interface ProbeResult {
  durationSeconds: number;
  width: number;
  height: number;
}

/** Interroge ffprobe pour la durée et la résolution du flux vidéo. */
async function probe(path: string): Promise<ProbeResult> {
  const { stdout } = await execFileAsync(ffprobeStatic.path, [
    '-v',
    'error',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    path,
  ]);
  const parsed = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
  };
  const videoStream = parsed.streams?.find((s) => s.codec_type === 'video');
  const durationSeconds = Number(parsed.format?.duration);
  if (!videoStream?.width || !videoStream.height || !Number.isFinite(durationSeconds)) {
    throw new Error('Fichier vidéo illisible ou sans flux image exploitable');
  }
  return { durationSeconds, width: videoStream.width, height: videoStream.height };
}

/** Filigrane une image déjà à sa taille cible (vignette extraite de la vidéo). */
async function watermarkImage(input: Buffer, text: string): Promise<Buffer> {
  const { width, height } = await sharp(input).metadata();
  const w = width ?? 0;
  const h = height ?? 0;
  return sharp(input)
    .composite([{ input: watermarkSvg(w, h, text), top: 0, left: 0 }])
    .webp({ quality: 80 })
    .toBuffer();
}

/**
 * Prépare une vidéo de visite pour diffusion publique : plafonne la durée,
 * limite la largeur (jamais d'agrandissement), superpose le même filigrane
 * diagonal que les photos sur toute la durée, ré-encode en H.264/AAC avec
 * démarrage rapide (`faststart`), et extrait une vignette filigranée.
 */
export async function processListingVideo(
  original: Buffer,
  opts: { maxWidth: number; watermarkText: string; maxDurationSeconds: number },
): Promise<ProcessedVideo> {
  if (!ffmpegPath) throw new Error('Binaire ffmpeg introuvable (ffmpeg-static)');
  const dir = await mkdtemp(join(tmpdir(), 'monbail-video-'));
  const inputPath = join(dir, 'input');
  const watermarkPath = join(dir, 'watermark.png');
  const outputPath = join(dir, 'output.mp4');
  const posterRawPath = join(dir, 'poster.jpg');

  try {
    await writeFile(inputPath, original);

    const source = await probe(inputPath);
    if (source.durationSeconds > opts.maxDurationSeconds) {
      throw new Error(
        `Vidéo trop longue (${Math.round(source.durationSeconds)}s > ${opts.maxDurationSeconds}s maximum)`,
      );
    }

    const targetWidth = Math.min(opts.maxWidth, source.width);
    const targetHeight = Math.round((targetWidth / source.width) * source.height);
    // largeur/hauteur paires — requis par le pixel format yuv420p
    const width = targetWidth % 2 === 0 ? targetWidth : targetWidth - 1;
    const height = targetHeight % 2 === 0 ? targetHeight : targetHeight - 1;

    const watermarkPng = await sharp(watermarkSvg(width, height, opts.watermarkText))
      .png()
      .toBuffer();
    await writeFile(watermarkPath, watermarkPng);

    await execFileAsync(ffmpegPath, [
      '-y',
      '-i',
      inputPath,
      '-i',
      watermarkPath,
      '-filter_complex',
      `[0:v]scale=${width}:${height}[base];[base][1:v]overlay=0:0[outv]`,
      '-map',
      '[outv]',
      '-map',
      '0:a?',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '26',
      '-c:a',
      'aac',
      '-b:a',
      '96k',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      outputPath,
    ]);

    const posterTime = Math.max(0.5, source.durationSeconds * 0.1);
    await execFileAsync(ffmpegPath, [
      '-y',
      '-ss',
      String(posterTime),
      '-i',
      outputPath,
      '-vframes',
      '1',
      posterRawPath,
    ]);

    const [video, posterRaw] = await Promise.all([readFile(outputPath), readFile(posterRawPath)]);
    const poster = await watermarkImage(posterRaw, opts.watermarkText);

    return { video, poster, width, height, durationSeconds: Math.round(source.durationSeconds) };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
