-- CreateEnum
CREATE TYPE "public"."LocationVenteEscrowState" AS ENUM ('INITIEE', 'PAIEMENT_EN_ATTENTE', 'FONDS_SECURISES', 'BAIL_ACTIF', 'OPTION_LEVEE', 'ACTE_NOTARIE', 'OPTION_EXPIREE', 'REMBOURSEMENT_LOCATAIRE', 'LITIGE', 'CLOTUREE');

-- AlterEnum
ALTER TYPE "public"."TransactionType" ADD VALUE 'LOCATION_VENTE';

-- AlterEnum
ALTER TYPE "public"."ReceiptType" ADD VALUE 'COMMISSION_SEQUESTRE_LOCATION_VENTE';

-- AlterTable
ALTER TABLE "public"."Deposit" ADD COLUMN     "locationVenteEscrowId" UUID,
ALTER COLUMN "escrowId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "public"."Dispute" ADD COLUMN     "locationVenteEscrowId" UUID,
ALTER COLUMN "escrowId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "public"."GuaranteeFundEntry" ADD COLUMN     "locationVenteEscrowId" UUID;

-- AlterTable
ALTER TABLE "public"."LedgerEntry" ADD COLUMN     "locationVenteEscrowId" UUID;

-- AlterTable
ALTER TABLE "public"."Listing" ADD COLUMN     "dureeOptionMois" INTEGER,
ADD COLUMN     "partAchatPourcentage" INTEGER,
ADD COLUMN     "prixConvenu" INTEGER;

-- AlterTable
ALTER TABLE "public"."Payment" ADD COLUMN     "locationVenteEscrowId" UUID;

-- CreateTable
CREATE TABLE "public"."LocationVenteTransaction" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "acheteurLocataireId" UUID NOT NULL,
    "bailleurId" UUID NOT NULL,
    "state" "public"."LocationVenteEscrowState" NOT NULL DEFAULT 'INITIEE',
    "loyerMensuel" INTEGER NOT NULL,
    "avance" INTEGER NOT NULL,
    "caution" INTEGER NOT NULL,
    "fraisService" INTEGER NOT NULL,
    "prixConvenu" INTEGER NOT NULL,
    "partAchatPourcentage" INTEGER NOT NULL,
    "dureeOptionMois" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'XOF',
    "montantCreditAchatAccumule" INTEGER NOT NULL DEFAULT 0,
    "nombreEcheancesPayees" INTEGER NOT NULL DEFAULT 0,
    "fondsSecurisesAt" TIMESTAMP(3),
    "bailActifAt" TIMESTAMP(3),
    "dateLimiteOption" TIMESTAMP(3),
    "optionLeveeAt" TIMESTAMP(3),
    "acteNotarieAt" TIMESTAMP(3),
    "optionExpireeAt" TIMESTAMP(3),
    "clotureeAt" TIMESTAMP(3),
    "compromisReference" TEXT,
    "notaireNom" TEXT,
    "notaireContact" TEXT,
    "acteReference" TEXT,
    "annulationMotif" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LocationVenteTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."LocationVenteEvent" (
    "id" UUID NOT NULL,
    "transactionId" UUID NOT NULL,
    "fromState" "public"."LocationVenteEscrowState" NOT NULL,
    "toState" "public"."LocationVenteEscrowState" NOT NULL,
    "evenement" TEXT NOT NULL,
    "actorId" UUID,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LocationVenteEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LocationVenteTransaction_state_idx" ON "public"."LocationVenteTransaction"("state");

-- CreateIndex
CREATE INDEX "LocationVenteTransaction_acheteurLocataireId_idx" ON "public"."LocationVenteTransaction"("acheteurLocataireId");

-- CreateIndex
CREATE INDEX "LocationVenteTransaction_bailleurId_idx" ON "public"."LocationVenteTransaction"("bailleurId");

-- CreateIndex
CREATE INDEX "LocationVenteTransaction_listingId_idx" ON "public"."LocationVenteTransaction"("listingId");

-- CreateIndex
CREATE INDEX "LocationVenteEvent_transactionId_createdAt_idx" ON "public"."LocationVenteEvent"("transactionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Deposit_locationVenteEscrowId_key" ON "public"."Deposit"("locationVenteEscrowId");

-- CreateIndex
CREATE UNIQUE INDEX "Dispute_locationVenteEscrowId_key" ON "public"."Dispute"("locationVenteEscrowId");

-- CreateIndex
CREATE INDEX "GuaranteeFundEntry_locationVenteEscrowId_idx" ON "public"."GuaranteeFundEntry"("locationVenteEscrowId");

-- CreateIndex
CREATE INDEX "LedgerEntry_locationVenteEscrowId_idx" ON "public"."LedgerEntry"("locationVenteEscrowId");

-- CreateIndex
CREATE INDEX "Listing_prixConvenu_idx" ON "public"."Listing"("prixConvenu");

-- CreateIndex
CREATE INDEX "Payment_locationVenteEscrowId_idx" ON "public"."Payment"("locationVenteEscrowId");

-- AddForeignKey
ALTER TABLE "public"."Payment" ADD CONSTRAINT "Payment_locationVenteEscrowId_fkey" FOREIGN KEY ("locationVenteEscrowId") REFERENCES "public"."LocationVenteTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LedgerEntry" ADD CONSTRAINT "LedgerEntry_locationVenteEscrowId_fkey" FOREIGN KEY ("locationVenteEscrowId") REFERENCES "public"."LocationVenteTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LocationVenteTransaction" ADD CONSTRAINT "LocationVenteTransaction_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LocationVenteTransaction" ADD CONSTRAINT "LocationVenteTransaction_acheteurLocataireId_fkey" FOREIGN KEY ("acheteurLocataireId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LocationVenteTransaction" ADD CONSTRAINT "LocationVenteTransaction_bailleurId_fkey" FOREIGN KEY ("bailleurId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LocationVenteEvent" ADD CONSTRAINT "LocationVenteEvent_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "public"."LocationVenteTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LocationVenteEvent" ADD CONSTRAINT "LocationVenteEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Deposit" ADD CONSTRAINT "Deposit_locationVenteEscrowId_fkey" FOREIGN KEY ("locationVenteEscrowId") REFERENCES "public"."LocationVenteTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Dispute" ADD CONSTRAINT "Dispute_locationVenteEscrowId_fkey" FOREIGN KEY ("locationVenteEscrowId") REFERENCES "public"."LocationVenteTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GuaranteeFundEntry" ADD CONSTRAINT "GuaranteeFundEntry_locationVenteEscrowId_fkey" FOREIGN KEY ("locationVenteEscrowId") REFERENCES "public"."LocationVenteTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

