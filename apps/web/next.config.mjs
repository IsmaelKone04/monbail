import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// La sortie `standalone` n'est produite que pour l'image Docker (Linux).
// Sur Windows, le tracing standalone échoue à créer les symlinks pnpm (EPERM) ;
// en local on utilise `next dev` / `next start` classiques.
const standalone = process.env.BUILD_STANDALONE === '1';

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(standalone ? { output: 'standalone', outputFileTracingRoot: repoRoot } : {}),
  reactStrictMode: true,
  transpilePackages: ['@monbail/domain'],
};

export default nextConfig;
