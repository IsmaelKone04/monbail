/**
 * Loader d'images `next/image`.
 *
 * Les photos d'annonces sont servies par le stockage objet (MinIO / S3), qui ne
 * redimensionne pas à la volée. Le worker de filigranage (jalon M2, variantes
 * ajoutées au jalon C5) produit donc **trois tailles déjà découpées** par photo,
 * sous forme de clés prévisibles : `<id>-thumb.webp` (~480px), `<id>-medium.webp`
 * (~900px), `<id>-full.webp` (~1600px) — voir `StorageService.watermarkKey` côté
 * API. `ListingSummary.photoUrl` / `Listing.photos[].url` pointent toujours vers
 * la variante `full` : c'est ici, au moment où `next/image` demande une largeur
 * précise pour son `srcset`, qu'on choisit la variante la plus proche.
 *
 * On ne passe jamais par l'optimiseur `/_next/image` (qui, en conteneur, ne sait
 * de toute façon pas joindre l'hôte public du stockage) : `next/image` reste
 * utile sans lui pour les dimensions explicites (zéro décalage de mise en page),
 * `loading="lazy"`, `decoding="async"` et les indices de priorité.
 */
const FULL_SUFFIX = '-full.webp';

/** Doit rester cohérent avec `LISTING_PHOTO_THUMB_WIDTH` / `_MEDIUM_WIDTH` côté API. */
const THUMB_MAX_WIDTH = 480;
const MEDIUM_MAX_WIDTH = 900;

export default function storageImageLoader({
  src,
  width,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  // Clé historique (photo traitée avant les variantes C5) ou hors périmètre de
  // ce loader (rien d'autre ne l'utilise aujourd'hui) : on sert l'URL telle quelle.
  if (!src.endsWith(FULL_SUFFIX)) return src;

  if (width <= THUMB_MAX_WIDTH) return src.slice(0, -FULL_SUFFIX.length) + '-thumb.webp';
  if (width <= MEDIUM_MAX_WIDTH) return src.slice(0, -FULL_SUFFIX.length) + '-medium.webp';
  return src;
}
