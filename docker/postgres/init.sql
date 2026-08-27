-- Initialisation PostgreSQL monbail.
-- Exécuté une seule fois, à la création du volume de données.

-- Recherche plein-texte tolérante aux fautes (quartiers, repères d'adressage).
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Espace analytique isolé (Data Lake sans PII).
-- Prisma gère les tables via multiSchema ; on garantit juste l'existence du schéma.
CREATE SCHEMA IF NOT EXISTS analytics;

COMMENT ON SCHEMA analytics IS
  'Data Lake append-only, sans donnee personnelle. Voir docs/SOUVERAINETE-DONNEES.md';
