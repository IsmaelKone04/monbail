/**
 * Loader d'images `next/image`.
 *
 * Les photos d'annonces sont servies par le stockage objet (MinIO / S3), qui ne
 * redimensionne pas à la volée. Elles sont déjà produites en **WebP filigrané**
 * par le worker de filigrane (jalon M2). On renvoie donc l'URL telle quelle : on
 * ne passe pas par l'optimiseur `/_next/image` (qui, en conteneur, ne sait de
 * toute façon pas joindre l'hôte public du stockage).
 *
 * Le bénéfice de `next/image` reste réel sans redimensionnement serveur :
 * dimensions explicites (zéro décalage de mise en page), `loading="lazy"`,
 * `decoding="async"`, indices de priorité, et un point d'entrée unique le jour
 * où le worker générera des variantes de taille (voir C5).
 */
export default function storageImageLoader({ src }: { src: string; width: number; quality?: number }): string {
  return src;
}
