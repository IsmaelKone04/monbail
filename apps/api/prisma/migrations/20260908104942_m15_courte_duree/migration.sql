-- CreateEnum
CREATE TYPE "public"."CancellationPolicy" AS ENUM ('FLEXIBLE', 'MODEREE', 'STRICTE');

-- CreateEnum
CREATE TYPE "public"."ReservationStatus" AS ENUM ('DEMANDE', 'ACCEPTEE', 'REFUSEE', 'EXPIREE', 'CONFIRMEE', 'EN_COURS', 'TERMINEE', 'ANNULEE_VOYAGEUR', 'ANNULEE_HOTE');

-- CreateEnum
CREATE TYPE "public"."ShortStayEscrowState" AS ENUM ('INITIEE', 'PAIEMENT_EN_ATTENTE', 'FONDS_SECURISES', 'SEJOUR_EN_COURS', 'FONDS_LIBERES', 'ANNULATION_REMBOURSEMENT', 'LITIGE', 'CLOTUREE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "public"."LedgerAccount" ADD VALUE 'VOYAGEUR';
ALTER TYPE "public"."LedgerAccount" ADD VALUE 'HOTE';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "public"."PaymentPurpose" ADD VALUE 'DEPOT_SEJOUR';
ALTER TYPE "public"."PaymentPurpose" ADD VALUE 'LIBERATION_HOTE';

-- AlterEnum
ALTER TYPE "public"."TransactionType" ADD VALUE 'COURTE_DUREE';

-- AlterTable
ALTER TABLE "public"."LedgerEntry" ADD COLUMN     "reservationEscrowId" UUID;

-- AlterTable
ALTER TABLE "public"."Listing" ADD COLUMN     "animauxAutorises" BOOLEAN,
ADD COLUMN     "capaciteVoyageurs" INTEGER,
ADD COLUMN     "fetesAutorisees" BOOLEAN,
ADD COLUMN     "fumeurAutorise" BOOLEAN,
ADD COLUMN     "heureArriveeDebut" TEXT,
ADD COLUMN     "heureArriveeFin" TEXT,
ADD COLUMN     "heureDepart" TEXT,
ADD COLUMN     "mineursAutorises" BOOLEAN,
ADD COLUMN     "politiqueAnnulation" "public"."CancellationPolicy",
ADD COLUMN     "reglesComplementaires" TEXT,
ADD COLUMN     "sejourMaxNuits" INTEGER,
ADD COLUMN     "sejourMinNuits" INTEGER,
ADD COLUMN     "sejourProlongeRemisePct" INTEGER,
ADD COLUMN     "sejourProlongeSeuilNuits" INTEGER,
ADD COLUMN     "tarifDemiJournee" INTEGER,
ADD COLUMN     "tarifJournee" INTEGER;

-- AlterTable
ALTER TABLE "public"."Payment" ADD COLUMN     "reservationEscrowId" UUID;

-- CreateTable
CREATE TABLE "public"."ListingAvailabilityBlock" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "dateDebut" DATE NOT NULL,
    "dateFin" DATE NOT NULL,
    "origine" TEXT NOT NULL,
    "motif" TEXT,
    "reservationId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingAvailabilityBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Reservation" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "voyageurId" UUID NOT NULL,
    "hoteId" UUID NOT NULL,
    "conversationId" UUID,
    "status" "public"."ReservationStatus" NOT NULL DEFAULT 'DEMANDE',
    "dateArrivee" DATE NOT NULL,
    "dateDepart" DATE NOT NULL,
    "nbNuits" INTEGER NOT NULL,
    "nbVoyageurs" INTEGER NOT NULL,
    "montantSejour" INTEGER NOT NULL,
    "tarifJourneeApplique" INTEGER NOT NULL,
    "remiseSejourProlonge" INTEGER NOT NULL DEFAULT 0,
    "politiqueAnnulation" "public"."CancellationPolicy" NOT NULL,
    "heureArriveeDebut" TEXT NOT NULL,
    "heureArriveeFin" TEXT NOT NULL,
    "heureDepart" TEXT NOT NULL,
    "animauxAutorises" BOOLEAN NOT NULL,
    "fumeurAutorise" BOOLEAN NOT NULL,
    "mineursAutorises" BOOLEAN NOT NULL,
    "fetesAutorisees" BOOLEAN NOT NULL,
    "reglesComplementaires" TEXT,
    "message" TEXT,
    "motifDecision" TEXT,
    "decideeLe" TIMESTAMP(3),
    "paiementEcheanceLe" TIMESTAMP(3),
    "annuleeLe" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Reservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ReservationEscrow" (
    "id" UUID NOT NULL,
    "reservationId" UUID NOT NULL,
    "voyageurId" UUID NOT NULL,
    "hoteId" UUID NOT NULL,
    "state" "public"."ShortStayEscrowState" NOT NULL DEFAULT 'INITIEE',
    "montantSejour" INTEGER NOT NULL,
    "fraisService" INTEGER NOT NULL,
    "commission" INTEGER NOT NULL,
    "fondsGarantie" INTEGER NOT NULL,
    "netHote" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'XOF',
    "arriveeConfirmeeAt" TIMESTAMP(3),
    "liberationPrevueLe" TIMESTAMP(3),
    "fondsSecurisesAt" TIMESTAMP(3),
    "fondsLiberesAt" TIMESTAMP(3),
    "clotureeAt" TIMESTAMP(3),
    "annulationMotif" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReservationEscrow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ReservationEscrowEvent" (
    "id" UUID NOT NULL,
    "reservationEscrowId" UUID NOT NULL,
    "fromState" "public"."ShortStayEscrowState" NOT NULL,
    "toState" "public"."ShortStayEscrowState" NOT NULL,
    "evenement" TEXT NOT NULL,
    "actorId" UUID,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReservationEscrowEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ListingAvailabilityBlock_reservationId_key" ON "public"."ListingAvailabilityBlock"("reservationId");

-- CreateIndex
CREATE INDEX "ListingAvailabilityBlock_listingId_dateDebut_dateFin_idx" ON "public"."ListingAvailabilityBlock"("listingId", "dateDebut", "dateFin");

-- CreateIndex
CREATE INDEX "Reservation_listingId_status_idx" ON "public"."Reservation"("listingId", "status");

-- CreateIndex
CREATE INDEX "Reservation_voyageurId_idx" ON "public"."Reservation"("voyageurId");

-- CreateIndex
CREATE INDEX "Reservation_hoteId_idx" ON "public"."Reservation"("hoteId");

-- CreateIndex
CREATE INDEX "Reservation_status_paiementEcheanceLe_idx" ON "public"."Reservation"("status", "paiementEcheanceLe");

-- CreateIndex
CREATE UNIQUE INDEX "ReservationEscrow_reservationId_key" ON "public"."ReservationEscrow"("reservationId");

-- CreateIndex
CREATE INDEX "ReservationEscrow_state_idx" ON "public"."ReservationEscrow"("state");

-- CreateIndex
CREATE INDEX "ReservationEscrow_state_liberationPrevueLe_idx" ON "public"."ReservationEscrow"("state", "liberationPrevueLe");

-- CreateIndex
CREATE INDEX "ReservationEscrowEvent_reservationEscrowId_createdAt_idx" ON "public"."ReservationEscrowEvent"("reservationEscrowId", "createdAt");

-- CreateIndex
CREATE INDEX "LedgerEntry_reservationEscrowId_idx" ON "public"."LedgerEntry"("reservationEscrowId");

-- CreateIndex
CREATE INDEX "Payment_reservationEscrowId_idx" ON "public"."Payment"("reservationEscrowId");

-- AddForeignKey
ALTER TABLE "public"."Payment" ADD CONSTRAINT "Payment_reservationEscrowId_fkey" FOREIGN KEY ("reservationEscrowId") REFERENCES "public"."ReservationEscrow"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."LedgerEntry" ADD CONSTRAINT "LedgerEntry_reservationEscrowId_fkey" FOREIGN KEY ("reservationEscrowId") REFERENCES "public"."ReservationEscrow"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ListingAvailabilityBlock" ADD CONSTRAINT "ListingAvailabilityBlock_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ListingAvailabilityBlock" ADD CONSTRAINT "ListingAvailabilityBlock_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "public"."Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Reservation" ADD CONSTRAINT "Reservation_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Reservation" ADD CONSTRAINT "Reservation_voyageurId_fkey" FOREIGN KEY ("voyageurId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Reservation" ADD CONSTRAINT "Reservation_hoteId_fkey" FOREIGN KEY ("hoteId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Reservation" ADD CONSTRAINT "Reservation_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "public"."Conversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReservationEscrow" ADD CONSTRAINT "ReservationEscrow_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "public"."Reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReservationEscrow" ADD CONSTRAINT "ReservationEscrow_voyageurId_fkey" FOREIGN KEY ("voyageurId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReservationEscrow" ADD CONSTRAINT "ReservationEscrow_hoteId_fkey" FOREIGN KEY ("hoteId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReservationEscrowEvent" ADD CONSTRAINT "ReservationEscrowEvent_reservationEscrowId_fkey" FOREIGN KEY ("reservationEscrowId") REFERENCES "public"."ReservationEscrow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReservationEscrowEvent" ADD CONSTRAINT "ReservationEscrowEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
