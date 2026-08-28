/**
 * Jeton d'injection du client Redis, isolé dans son propre fichier pour que les
 * services qui n'ont besoin *que* du jeton (et pas d'`ioredis`) puissent
 * l'importer sans tirer la dépendance native — utile au test unitaire.
 */
export const REDIS_CLIENT = Symbol('REDIS_CLIENT');
