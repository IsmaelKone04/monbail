-- Jalon M4b — baromètre : agrégat matérialisé recalculé chaque nuit

CREATE TABLE "public"."BarometreAgregat" (
    "id" UUID NOT NULL,
    "transactionType" "public"."TransactionType" NOT NULL,
    "commune" "public"."Commune" NOT NULL,
    "category" "public"."PropertyCategory" NOT NULL,
    "propertyType" "public"."PropertyType" NOT NULL,
    "echantillon" INTEGER NOT NULL,
    "prixM2Median" DOUBLE PRECISION NOT NULL,
    "prixM2Moyen" DOUBLE PRECISION NOT NULL,
    "montantMedian" INTEGER NOT NULL,
    "montantMin" INTEGER NOT NULL,
    "montantMax" INTEGER NOT NULL,
    "calculeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BarometreAgregat_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BarometreAgregat_cle_unique" ON "public"."BarometreAgregat"("transactionType", "commune", "category", "propertyType");
CREATE INDEX "BarometreAgregat_tx_commune_idx" ON "public"."BarometreAgregat"("transactionType", "commune");
