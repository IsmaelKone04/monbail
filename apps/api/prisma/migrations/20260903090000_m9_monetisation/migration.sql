-- M9 — monétisation : barème, boosts d'annonce, pack vente sécurisée, reçus.
-- CreateEnum
CREATE TYPE "public"."BoostOffer" AS ENUM ('REMONTEE_7J', 'MISE_EN_AVANT_14J', 'URGENT_30J');

-- CreateEnum
CREATE TYPE "public"."BoostStatus" AS ENUM ('EN_ATTENTE_PAIEMENT', 'ACTIF', 'EXPIRE', 'ANNULE');

-- CreateEnum
CREATE TYPE "public"."SalePackStatus" AS ENUM ('EN_ATTENTE_PAIEMENT', 'ACTIF', 'TERMINE', 'ANNULE');

-- CreateEnum
CREATE TYPE "public"."SalePackTaskStatus" AS ENUM ('A_FAIRE', 'EN_COURS', 'FAIT', 'NON_APPLICABLE');

-- CreateEnum
CREATE TYPE "public"."ReceiptType" AS ENUM ('COMMISSION_SEQUESTRE_LOCATION', 'COMMISSION_SEQUESTRE_VENTE', 'BOOST_ANNONCE', 'PACK_VENTE_SECURISEE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "public"."PaymentPurpose" ADD VALUE 'BOOST_ANNONCE';
ALTER TYPE "public"."PaymentPurpose" ADD VALUE 'PACK_VENTE_SECURISEE';

-- AlterTable
ALTER TABLE "public"."Listing" ADD COLUMN     "boostedUntil" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "public"."PricingConfig" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "escrowCommissionRate" DOUBLE PRECISION NOT NULL DEFAULT 0.05,
    "escrowServiceFee" INTEGER NOT NULL DEFAULT 2000,
    "saleCommissionRate" DOUBLE PRECISION NOT NULL DEFAULT 0.01,
    "saleServiceFee" INTEGER NOT NULL DEFAULT 50000,
    "boostRemontee7jPrice" INTEGER NOT NULL DEFAULT 2000,
    "boostMiseEnAvant14jPrice" INTEGER NOT NULL DEFAULT 6000,
    "boostUrgent30jPrice" INTEGER NOT NULL DEFAULT 12000,
    "salePackPrice" INTEGER NOT NULL DEFAULT 75000,
    "tvaRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updatedById" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ListingBoost" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "offer" "public"."BoostOffer" NOT NULL,
    "montant" INTEGER NOT NULL,
    "status" "public"."BoostStatus" NOT NULL DEFAULT 'EN_ATTENTE_PAIEMENT',
    "startsAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "paymentId" UUID,
    "salePackId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingBoost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SalePackOrder" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "montant" INTEGER NOT NULL,
    "status" "public"."SalePackStatus" NOT NULL DEFAULT 'EN_ATTENTE_PAIEMENT',
    "paymentId" UUID,
    "verifFonciereStatus" "public"."SalePackTaskStatus" NOT NULL DEFAULT 'A_FAIRE',
    "verifFonciereNote" TEXT,
    "photosProStatus" "public"."SalePackTaskStatus" NOT NULL DEFAULT 'A_FAIRE',
    "photosProNote" TEXT,
    "paidAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalePackOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Receipt" (
    "id" UUID NOT NULL,
    "sequence" SERIAL NOT NULL,
    "numero" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "type" "public"."ReceiptType" NOT NULL,
    "lignes" JSONB NOT NULL,
    "montantHT" INTEGER NOT NULL,
    "montantTVA" INTEGER NOT NULL,
    "montantTTC" INTEGER NOT NULL,
    "tvaRate" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'XOF',
    "paymentId" UUID,
    "escrowId" UUID,
    "emisLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Receipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ListingBoost_paymentId_key" ON "public"."ListingBoost"("paymentId");

-- CreateIndex
CREATE INDEX "ListingBoost_listingId_idx" ON "public"."ListingBoost"("listingId");

-- CreateIndex
CREATE INDEX "ListingBoost_status_expiresAt_idx" ON "public"."ListingBoost"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "SalePackOrder_paymentId_key" ON "public"."SalePackOrder"("paymentId");

-- CreateIndex
CREATE INDEX "SalePackOrder_status_idx" ON "public"."SalePackOrder"("status");

-- CreateIndex
CREATE INDEX "SalePackOrder_listingId_idx" ON "public"."SalePackOrder"("listingId");

-- CreateIndex
CREATE UNIQUE INDEX "Receipt_sequence_key" ON "public"."Receipt"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "Receipt_numero_key" ON "public"."Receipt"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "Receipt_paymentId_key" ON "public"."Receipt"("paymentId");

-- CreateIndex
CREATE INDEX "Receipt_userId_emisLe_idx" ON "public"."Receipt"("userId", "emisLe");

-- AddForeignKey
ALTER TABLE "public"."PricingConfig" ADD CONSTRAINT "PricingConfig_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ListingBoost" ADD CONSTRAINT "ListingBoost_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ListingBoost" ADD CONSTRAINT "ListingBoost_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ListingBoost" ADD CONSTRAINT "ListingBoost_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "public"."Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ListingBoost" ADD CONSTRAINT "ListingBoost_salePackId_fkey" FOREIGN KEY ("salePackId") REFERENCES "public"."SalePackOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalePackOrder" ADD CONSTRAINT "SalePackOrder_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalePackOrder" ADD CONSTRAINT "SalePackOrder_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SalePackOrder" ADD CONSTRAINT "SalePackOrder_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "public"."Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Receipt" ADD CONSTRAINT "Receipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Receipt" ADD CONSTRAINT "Receipt_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "public"."Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

