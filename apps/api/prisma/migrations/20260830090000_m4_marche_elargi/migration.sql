-- Jalon M4a — marché élargi : location / vente, terrain, commerce, cour commune

-- ── Nouveaux enums ──────────────────────────────────────────────────────────
CREATE TYPE "public"."TransactionType" AS ENUM ('LOCATION', 'VENTE');
CREATE TYPE "public"."PropertyCategory" AS ENUM ('HABITATION', 'TERRAIN', 'COMMERCE');

-- ── Extension du catalogue de types de bien ─────────────────────────────────
ALTER TYPE "public"."PropertyType" ADD VALUE IF NOT EXISTS 'APPARTEMENT';
ALTER TYPE "public"."PropertyType" ADD VALUE IF NOT EXISTS 'MAISON';
ALTER TYPE "public"."PropertyType" ADD VALUE IF NOT EXISTS 'COUR_COMMUNE';
ALTER TYPE "public"."PropertyType" ADD VALUE IF NOT EXISTS 'TERRAIN_NU';
ALTER TYPE "public"."PropertyType" ADD VALUE IF NOT EXISTS 'TERRAIN_AGRICOLE';
ALTER TYPE "public"."PropertyType" ADD VALUE IF NOT EXISTS 'MAGASIN';
ALTER TYPE "public"."PropertyType" ADD VALUE IF NOT EXISTS 'LOCAL_COMMERCIAL';
ALTER TYPE "public"."PropertyType" ADD VALUE IF NOT EXISTS 'ENTREPOT';

-- ── Renommage de l'enum de source d'échantillon + nouvelle valeur ───────────
ALTER TYPE "public"."RentSampleSource" RENAME TO "MarketSampleSource";
ALTER TYPE "public"."MarketSampleSource" ADD VALUE IF NOT EXISTS 'VENTE_CONCLUE';

-- ── Listing : transaction, catégorie, prix de vente, champs de location relâchés
ALTER TABLE "public"."Listing"
  ADD COLUMN "transactionType" "public"."TransactionType" NOT NULL DEFAULT 'LOCATION',
  ADD COLUMN "category" "public"."PropertyCategory" NOT NULL DEFAULT 'HABITATION',
  ADD COLUMN "prixVente" INTEGER;

ALTER TABLE "public"."Listing" ALTER COLUMN "loyerMensuel" DROP NOT NULL;
ALTER TABLE "public"."Listing" ALTER COLUMN "avanceDemandee" DROP NOT NULL;
ALTER TABLE "public"."Listing" ALTER COLUMN "cautionDemandee" DROP NOT NULL;
ALTER TABLE "public"."Listing" ALTER COLUMN "nombrePieces" DROP NOT NULL;

CREATE INDEX "Listing_transactionType_category_commune_idx" ON "public"."Listing"("transactionType", "category", "commune");
CREATE INDEX "Listing_prixVente_idx" ON "public"."Listing"("prixVente");

-- ── RentSample -> MarketSample ─────────────────────────────────────────────
ALTER TABLE "public"."RentSample" RENAME TO "MarketSample";
ALTER TABLE "public"."MarketSample" RENAME COLUMN "loyerMensuel" TO "montant";
ALTER TABLE "public"."MarketSample" RENAME CONSTRAINT "RentSample_pkey" TO "MarketSample_pkey";

ALTER TABLE "public"."MarketSample"
  ADD COLUMN "transactionType" "public"."TransactionType" NOT NULL DEFAULT 'LOCATION',
  ADD COLUMN "category" "public"."PropertyCategory" NOT NULL DEFAULT 'HABITATION';

DROP INDEX "public"."RentSample_commune_propertyType_idx";
ALTER INDEX "public"."RentSample_sampledAt_idx" RENAME TO "MarketSample_sampledAt_idx";
CREATE INDEX "MarketSample_transactionType_category_commune_propertyType_idx" ON "public"."MarketSample"("transactionType", "category", "commune", "propertyType");

-- ── Data Lake : dimension transaction ──────────────────────────────────────
ALTER TABLE "analytics"."search_event" ADD COLUMN "transactionType" "public"."TransactionType";

ALTER TABLE "analytics"."listing_lifecycle_event" RENAME COLUMN "loyerAffiche" TO "montantAffiche";
ALTER TABLE "analytics"."listing_lifecycle_event" ADD COLUMN "transactionType" "public"."TransactionType" NOT NULL DEFAULT 'LOCATION';
