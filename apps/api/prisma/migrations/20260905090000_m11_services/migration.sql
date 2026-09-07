-- CreateEnum
CREATE TYPE "public"."ServiceType" AS ENUM ('DEMENAGEMENT', 'MENAGE');

-- CreateEnum
CREATE TYPE "public"."ServiceRequestStatus" AS ENUM ('NOUVELLE', 'EN_QUALIFICATION', 'DEVIS_ENVOYE', 'PLANIFIEE', 'REALISEE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "public"."LogementTaille" AS ENUM ('PETIT', 'MOYEN', 'GRAND', 'TRES_GRAND');

-- CreateEnum
CREATE TYPE "public"."ServiceDistance" AS ENUM ('MEME_COMMUNE', 'GRAND_ABIDJAN', 'INTERIEUR_PAYS');

-- CreateTable
CREATE TABLE "public"."ServiceProvider" (
    "id" UUID NOT NULL,
    "nom" TEXT NOT NULL,
    "type" "public"."ServiceType" NOT NULL,
    "communes" "public"."Commune"[],
    "telephone" TEXT NOT NULL,
    "email" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "noteMoyenne" DOUBLE PRECISION,
    "nbAvis" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceProvider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ServiceRequest" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "requesterId" UUID NOT NULL,
    "type" "public"."ServiceType" NOT NULL,
    "status" "public"."ServiceRequestStatus" NOT NULL DEFAULT 'NOUVELLE',
    "taille" "public"."LogementTaille" NOT NULL,
    "commune" "public"."Commune" NOT NULL,
    "quartier" TEXT,
    "adresse" TEXT,
    "surfaceM2" INTEGER NOT NULL,
    "nombrePieces" INTEGER NOT NULL,
    "communeDepart" "public"."Commune",
    "distance" "public"."ServiceDistance",
    "etagesSansAscenseur" INTEGER,
    "emballage" BOOLEAN NOT NULL DEFAULT false,
    "menageApprofondi" BOOLEAN NOT NULL DEFAULT false,
    "vitres" BOOLEAN NOT NULL DEFAULT false,
    "dateSouhaitee" TIMESTAMP(3),
    "notes" TEXT,
    "montantEstime" INTEGER NOT NULL,
    "fourchetteBasse" INTEGER NOT NULL,
    "fourchetteHaute" INTEGER NOT NULL,
    "hypotheses" JSONB NOT NULL,
    "prestataireId" UUID,
    "montantDevis" INTEGER,
    "dateProgrammee" TIMESTAMP(3),
    "messagePrestataire" TEXT,
    "noteInterne" TEXT,
    "escrowId" UUID,
    "note" INTEGER,
    "commentaire" TEXT,
    "evalueeLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ServiceProvider_type_actif_idx" ON "public"."ServiceProvider"("type", "actif");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceRequest_reference_key" ON "public"."ServiceRequest"("reference");

-- CreateIndex
CREATE INDEX "ServiceRequest_requesterId_createdAt_idx" ON "public"."ServiceRequest"("requesterId", "createdAt");

-- CreateIndex
CREATE INDEX "ServiceRequest_status_createdAt_idx" ON "public"."ServiceRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ServiceRequest_prestataireId_idx" ON "public"."ServiceRequest"("prestataireId");

-- AddForeignKey
ALTER TABLE "public"."ServiceRequest" ADD CONSTRAINT "ServiceRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ServiceRequest" ADD CONSTRAINT "ServiceRequest_prestataireId_fkey" FOREIGN KEY ("prestataireId") REFERENCES "public"."ServiceProvider"("id") ON DELETE SET NULL ON UPDATE CASCADE;

