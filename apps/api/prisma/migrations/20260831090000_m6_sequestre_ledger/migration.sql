-- CreateEnum
CREATE TYPE "public"."LedgerAccount" AS ENUM ('PSP', 'SEQUESTRE', 'LOCATAIRE', 'BAILLEUR', 'ACHETEUR', 'VENDEUR', 'COMMISSION_MONBAIL', 'FONDS_GARANTIE');

-- CreateEnum
CREATE TYPE "public"."LedgerDirection" AS ENUM ('DEBIT', 'CREDIT');

-- CreateEnum
CREATE TYPE "public"."SaleEscrowState" AS ENUM ('INITIEE', 'ARRHES_EN_ATTENTE', 'ARRHES_SECURISEES', 'COMPROMIS_SIGNE', 'ACTE_NOTARIE', 'FONDS_LIBERES', 'ANNULEE_REMBOURSEMENT', 'LITIGE', 'CLOTUREE');

-- AlterEnum
BEGIN;
CREATE TYPE "public"."PaymentPurpose_new" AS ENUM ('DEBLOCAGE_CONTACT', 'DEPOT_SEQUESTRE', 'LOYER_MENSUEL', 'LIBERATION_BAILLEUR', 'REMBOURSEMENT', 'RESTITUTION_CAUTION', 'DEPOT_ARRHES', 'LIBERATION_VENDEUR');
ALTER TABLE "public"."Payment" ALTER COLUMN "purpose" TYPE "public"."PaymentPurpose_new" USING ("purpose"::text::"public"."PaymentPurpose_new");
ALTER TYPE "public"."PaymentPurpose" RENAME TO "PaymentPurpose_old";
ALTER TYPE "public"."PaymentPurpose_new" RENAME TO "PaymentPurpose";
DROP TYPE "public"."PaymentPurpose_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "public"."PaymentStatus_new" AS ENUM ('EN_ATTENTE', 'CONFIRME', 'ECHOUE', 'REMBOURSE', 'ANNULE');
ALTER TABLE "public"."Payment" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "public"."Payment" ALTER COLUMN "status" TYPE "public"."PaymentStatus_new" USING ("status"::text::"public"."PaymentStatus_new");
ALTER TYPE "public"."PaymentStatus" RENAME TO "PaymentStatus_old";
ALTER TYPE "public"."PaymentStatus_new" RENAME TO "PaymentStatus";
DROP TYPE "public"."PaymentStatus_old";
ALTER TABLE "public"."Payment" ALTER COLUMN "status" SET DEFAULT 'EN_ATTENTE';
COMMIT;

-- AlterTable
ALTER TABLE "public"."Payment" ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "saleEscrowId" UUID,
ALTER COLUMN "status" SET DEFAULT 'EN_ATTENTE';

-- CreateTable
CREATE TABLE "public"."PaymentEvent" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "providerEventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "paymentId" UUID,
    "signatureValid" BOOLEAN NOT NULL,
    "rawPayload" JSONB NOT NULL,
    "outcome" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "PaymentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."LedgerEntry" (
    "id" UUID NOT NULL,
    "escrowId" UUID,
    "saleEscrowId" UUID,
    "account" "public"."LedgerAccount" NOT NULL,
    "direction" "public"."LedgerDirection" NOT NULL,
    "amountXof" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'XOF',
    "reference" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SaleEscrowTransaction" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "acheteurId" UUID NOT NULL,
    "vendeurId" UUID NOT NULL,
    "state" "public"."SaleEscrowState" NOT NULL DEFAULT 'INITIEE',
    "prixVente" INTEGER NOT NULL,
    "arrhes" INTEGER NOT NULL,
    "fraisService" INTEGER NOT NULL,
    "commission" INTEGER NOT NULL,
    "fondsGarantie" INTEGER NOT NULL,
    "soldeChezNotaire" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'XOF',
    "compromisReference" TEXT,
    "notaireNom" TEXT,
    "notaireContact" TEXT,
    "acteReference" TEXT,
    "arrhesSecuriseesAt" TIMESTAMP(3),
    "compromisSigneAt" TIMESTAMP(3),
    "acteNotarieAt" TIMESTAMP(3),
    "fondsLiberesAt" TIMESTAMP(3),
    "clotureeAt" TIMESTAMP(3),
    "annulationMotif" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SaleEscrowTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SaleEscrowEvent" (
    "id" UUID NOT NULL,
    "saleEscrowId" UUID NOT NULL,
    "fromState" "public"."SaleEscrowState" NOT NULL,
    "toState" "public"."SaleEscrowState" NOT NULL,
    "evenement" TEXT NOT NULL,
    "actorId" UUID,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SaleEscrowEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PaymentEvent_providerEventId_key" ON "public"."PaymentEvent"("providerEventId");

-- CreateIndex
CREATE INDEX "PaymentEvent_provider_receivedAt_idx" ON "public"."PaymentEvent"("provider", "receivedAt");

-- CreateIndex
CREATE INDEX "LedgerEntry_escrowId_idx" ON "public"."LedgerEntry"("escrowId");

-- CreateIndex
CREATE INDEX "LedgerEntry_saleEscrowId_idx" ON "public"."LedgerEntry"("saleEscrowId");

-- CreateIndex
CREATE INDEX "LedgerEntry_idempotencyKey_idx" ON "public"."LedgerEntry"("idempotencyKey");

-- CreateIndex
CREATE INDEX "LedgerEntry_account_createdAt_idx" ON "public"."LedgerEntry"("account", "createdAt");

-- CreateIndex
CREATE INDEX "SaleEscrowTransaction_state_idx" ON "public"."SaleEscrowTransaction"("state");

-- CreateIndex
CREATE INDEX "SaleEscrowTransaction_acheteurId_idx" ON "public"."SaleEscrowTransaction"("acheteurId");

-- CreateIndex
CREATE INDEX "SaleEscrowTransaction_vendeurId_idx" ON "public"."SaleEscrowTransaction"("vendeurId");

-- CreateIndex
CREATE INDEX "SaleEscrowTransaction_listingId_idx" ON "public"."SaleEscrowTransaction"("listingId");

-- CreateIndex
CREATE INDEX "SaleEscrowEvent_saleEscrowId_createdAt_idx" ON "public"."SaleEscrowEvent"("saleEscrowId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON "public"."Payment"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Payment_saleEscrowId_idx" ON "public"."Payment"("saleEscrowId");

-- AddForeignKey
ALTER TABLE "public"."Payment" ADD CONSTRAINT "Payment_saleEscrowId_fkey" FOREIGN KEY ("saleEscrowId") REFERENCES "public"."SaleEscrowTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PaymentEvent" ADD CONSTRAINT "PaymentEvent_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "public"."Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LedgerEntry" ADD CONSTRAINT "LedgerEntry_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "public"."EscrowTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LedgerEntry" ADD CONSTRAINT "LedgerEntry_saleEscrowId_fkey" FOREIGN KEY ("saleEscrowId") REFERENCES "public"."SaleEscrowTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SaleEscrowTransaction" ADD CONSTRAINT "SaleEscrowTransaction_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SaleEscrowTransaction" ADD CONSTRAINT "SaleEscrowTransaction_acheteurId_fkey" FOREIGN KEY ("acheteurId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SaleEscrowTransaction" ADD CONSTRAINT "SaleEscrowTransaction_vendeurId_fkey" FOREIGN KEY ("vendeurId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SaleEscrowEvent" ADD CONSTRAINT "SaleEscrowEvent_saleEscrowId_fkey" FOREIGN KEY ("saleEscrowId") REFERENCES "public"."SaleEscrowTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SaleEscrowEvent" ADD CONSTRAINT "SaleEscrowEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
