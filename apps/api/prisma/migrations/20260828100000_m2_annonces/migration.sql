-- M2 — Annonces : rattachement souple du bien (compteur CIE/SODECI, référence
-- foncière) ou déclaration « quartier non desservi », état de filigranage des photos.

-- ── Listing : remplacement de numeroCompteur par un rattachement multi-preuves ──
DROP INDEX "public"."Listing_numeroCompteur_key";

ALTER TABLE "public"."Listing"
  ADD COLUMN "adresseDeclaree" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "compteurCie" TEXT,
  ADD COLUMN "compteurSodeci" TEXT,
  ADD COLUMN "referenceFonciere" TEXT,
  ADD COLUMN "zoneNonDesservie" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "moderationMotif" TEXT;

-- Reprise des données existantes : l'ancien numéro de compteur devient un compteur CIE.
UPDATE "public"."Listing" SET "compteurCie" = "numeroCompteur" WHERE "numeroCompteur" IS NOT NULL;

ALTER TABLE "public"."Listing" DROP COLUMN "numeroCompteur";
ALTER TABLE "public"."Listing" ALTER COLUMN "adresseDeclaree" DROP DEFAULT;

CREATE INDEX "Listing_compteurCie_idx" ON "public"."Listing"("compteurCie");
CREATE INDEX "Listing_compteurSodeci_idx" ON "public"."Listing"("compteurSodeci");
CREATE INDEX "Listing_referenceFonciere_idx" ON "public"."Listing"("referenceFonciere");
CREATE INDEX "Listing_latitude_longitude_idx" ON "public"."Listing"("latitude", "longitude");

-- ── ListingPhoto : suivi du filigranage asynchrone ────────────────────────────
ALTER TABLE "public"."ListingPhoto"
  ADD COLUMN "processedAt" TIMESTAMP(3),
  ADD COLUMN "processingError" TEXT;
