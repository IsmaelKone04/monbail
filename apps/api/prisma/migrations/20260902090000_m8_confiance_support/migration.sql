-- M8 — confiance & support : centre d'aide, tickets, médiation des litiges, monbail Score.
-- CreateEnum
CREATE TYPE "public"."HelpArticleCategory" AS ENUM ('DEMARRAGE', 'SECURITE_FRAUDE', 'SEQUESTRE_PAIEMENT', 'ANNONCES', 'LITIGES', 'COMPTE_KYC');

-- CreateEnum
CREATE TYPE "public"."SupportTicketCategory" AS ENUM ('COMPTE', 'ANNONCE', 'PAIEMENT_SEQUESTRE', 'LITIGE', 'FRAUDE', 'SUGGESTION', 'AUTRE');

-- CreateEnum
CREATE TYPE "public"."SupportTicketStatus" AS ENUM ('OUVERT', 'EN_COURS', 'EN_ATTENTE_USAGER', 'RESOLU', 'FERME');

-- CreateEnum
CREATE TYPE "public"."SupportTicketPriority" AS ENUM ('BASSE', 'NORMALE', 'HAUTE', 'URGENTE');

-- CreateEnum
CREATE TYPE "public"."ScoreEventReason" AS ENUM ('KYC_VERIFIE', 'ANCIENNETE', 'TRANSACTION_ABOUTIE', 'LITIGE_PERDU', 'LITIGE_GAGNE', 'SIGNALEMENT_FONDE', 'MESSAGE_MASQUE', 'REACTIVITE_CHAT', 'ANNONCE_VERIFIEE_SUR_PLACE', 'AJUSTEMENT_ADMIN');

-- CreateTable
CREATE TABLE "public"."HelpArticle" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "categorie" "public"."HelpArticleCategory" NOT NULL,
    "resume" TEXT NOT NULL,
    "corps" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 100,
    "publie" BOOLEAN NOT NULL DEFAULT true,
    "vues" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HelpArticle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SupportTicket" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "requesterId" UUID,
    "email" TEXT,
    "sujet" TEXT NOT NULL,
    "categorie" "public"."SupportTicketCategory" NOT NULL,
    "priorite" "public"."SupportTicketPriority" NOT NULL DEFAULT 'NORMALE',
    "status" "public"."SupportTicketStatus" NOT NULL DEFAULT 'OUVERT',
    "assigneeId" UUID,
    "entityType" TEXT,
    "entityId" TEXT,
    "lastReplyAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SupportMessage" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "authorId" UUID,
    "fromAgent" BOOLEAN NOT NULL DEFAULT false,
    "corps" TEXT NOT NULL,
    "interne" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DisputeMessage" (
    "id" UUID NOT NULL,
    "disputeId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "fromMediateur" BOOLEAN NOT NULL DEFAULT false,
    "corps" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DisputeMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ScoreEvent" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "reason" "public"."ScoreEventReason" NOT NULL,
    "delta" INTEGER NOT NULL,
    "factKey" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScoreEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HelpArticle_slug_key" ON "public"."HelpArticle"("slug");

-- CreateIndex
CREATE INDEX "HelpArticle_categorie_publie_idx" ON "public"."HelpArticle"("categorie", "publie");

-- CreateIndex
CREATE UNIQUE INDEX "SupportTicket_reference_key" ON "public"."SupportTicket"("reference");

-- CreateIndex
CREATE INDEX "SupportTicket_status_priorite_idx" ON "public"."SupportTicket"("status", "priorite");

-- CreateIndex
CREATE INDEX "SupportTicket_requesterId_idx" ON "public"."SupportTicket"("requesterId");

-- CreateIndex
CREATE INDEX "SupportTicket_assigneeId_idx" ON "public"."SupportTicket"("assigneeId");

-- CreateIndex
CREATE INDEX "SupportMessage_ticketId_createdAt_idx" ON "public"."SupportMessage"("ticketId", "createdAt");

-- CreateIndex
CREATE INDEX "DisputeMessage_disputeId_createdAt_idx" ON "public"."DisputeMessage"("disputeId", "createdAt");

-- CreateIndex
CREATE INDEX "ScoreEvent_userId_createdAt_idx" ON "public"."ScoreEvent"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ScoreEvent_userId_factKey_key" ON "public"."ScoreEvent"("userId", "factKey");

-- AddForeignKey
ALTER TABLE "public"."SupportTicket" ADD CONSTRAINT "SupportTicket_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SupportTicket" ADD CONSTRAINT "SupportTicket_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SupportMessage" ADD CONSTRAINT "SupportMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "public"."SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SupportMessage" ADD CONSTRAINT "SupportMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DisputeMessage" ADD CONSTRAINT "DisputeMessage_disputeId_fkey" FOREIGN KEY ("disputeId") REFERENCES "public"."Dispute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DisputeMessage" ADD CONSTRAINT "DisputeMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ScoreEvent" ADD CONSTRAINT "ScoreEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

