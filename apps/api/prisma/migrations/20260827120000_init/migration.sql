-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "analytics";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "public"."UserRole" AS ENUM ('LOCATAIRE', 'PROPRIETAIRE', 'GESTIONNAIRE', 'ADMIN');

-- CreateEnum
CREATE TYPE "public"."KycStatus" AS ENUM ('NON_VERIFIE', 'EN_COURS', 'VERIFIE', 'REJETE', 'SUSPENDU');

-- CreateEnum
CREATE TYPE "public"."KycDocumentType" AS ENUM ('CNI_RECTO', 'CNI_VERSO', 'PASSEPORT', 'SELFIE', 'TITRE_PROPRIETE', 'ATTESTATION_VILLAGEOISE', 'MANDAT_GESTION', 'RCCM', 'AGREMENT', 'CARTE_PRO', 'ATTESTATION_FISCALE');

-- CreateEnum
CREATE TYPE "public"."KycDocumentStatus" AS ENUM ('EN_ATTENTE', 'VALIDE', 'REJETE');

-- CreateEnum
CREATE TYPE "public"."MobileMoneyOperator" AS ENUM ('ORANGE', 'MTN', 'MOOV', 'WAVE');

-- CreateEnum
CREATE TYPE "public"."OrganisationStatus" AS ENUM ('EN_ATTENTE', 'AGREEE', 'SUSPENDUE', 'REJETEE');

-- CreateEnum
CREATE TYPE "public"."OrganisationRole" AS ENUM ('PROPRIETAIRE_ORG', 'AGENT', 'COMPTABLE');

-- CreateEnum
CREATE TYPE "public"."PropertyType" AS ENUM ('STUDIO', 'DEUX_PIECES', 'TROIS_PIECES', 'QUATRE_PIECES', 'CINQ_PIECES_PLUS', 'VILLA_BASSE', 'DUPLEX', 'CHAMBRE_COLOCATION');

-- CreateEnum
CREATE TYPE "public"."Commune" AS ENUM ('COCODY', 'YOPOUGON', 'MARCORY', 'KOUMASSI', 'TREICHVILLE', 'ABOBO', 'ADJAME', 'PLATEAU', 'PORT_BOUET', 'ATTECOUBE', 'BINGERVILLE', 'SONGON', 'ANYAMA');

-- CreateEnum
CREATE TYPE "public"."ListingStatus" AS ENUM ('BROUILLON', 'EN_MODERATION', 'PUBLIEE', 'RESERVEE', 'LOUEE', 'LIBEREE', 'SUSPENDUE', 'REJETEE', 'EN_LITIGE');

-- CreateEnum
CREATE TYPE "public"."VerificationLevel" AS ENUM ('NON_VERIFIE', 'DOCUMENTS_VERIFIES', 'PROPRIETE_VERIFIEE_SUR_PLACE', 'MANDAT_AGENCE_VERIFIE');

-- CreateEnum
CREATE TYPE "public"."VisitOutcome" AS ENUM ('PLANIFIEE', 'CONFORME', 'NON_CONFORME', 'BIEN_INTROUVABLE', 'PROPRIETAIRE_ABSENT', 'ANNULEE');

-- CreateEnum
CREATE TYPE "public"."ListingReportMotif" AS ENUM ('BIEN_EN_LITIGE', 'PHOTOS_VOLEES', 'DEJA_LOUE', 'FAUX_PROPRIETAIRE', 'PRIX_ABUSIF', 'COORDONNEES_DANS_ANNONCE', 'AUTRE');

-- CreateEnum
CREATE TYPE "public"."ReportStatus" AS ENUM ('OUVERT', 'EN_EXAMEN', 'FONDE', 'NON_FONDE');

-- CreateEnum
CREATE TYPE "public"."EscrowState" AS ENUM ('INITIEE', 'PAIEMENT_EN_ATTENTE', 'FONDS_SECURISES', 'AVANCE_LIBEREE', 'BAIL_ACTIF', 'REMBOURSEMENT_LOCATAIRE', 'LITIGE', 'CLOTUREE');

-- CreateEnum
CREATE TYPE "public"."PaymentPurpose" AS ENUM ('DEBLOCAGE_CONTACT', 'SEQUESTRE_AVANCE_CAUTION', 'LOYER_MENSUEL', 'REMBOURSEMENT', 'FRAIS_SERVICE');

-- CreateEnum
CREATE TYPE "public"."PaymentStatus" AS ENUM ('INITIE', 'EN_ATTENTE', 'REUSSI', 'ECHOUE', 'ANNULE', 'REMBOURSE');

-- CreateEnum
CREATE TYPE "public"."DepositState" AS ENUM ('DETENUE', 'RESTITUEE_LOCATAIRE', 'VERSEE_PROPRIETAIRE', 'PARTAGEE', 'EN_LITIGE');

-- CreateEnum
CREATE TYPE "public"."DisputeStatus" AS ENUM ('OUVERT', 'INSTRUCTION', 'TRANCHE', 'CLOS');

-- CreateEnum
CREATE TYPE "public"."DisputeDecision" AS ENUM ('LIBERER_PROPRIETAIRE', 'REMBOURSER_LOCATAIRE', 'PARTAGE');

-- CreateEnum
CREATE TYPE "public"."GuaranteeFundEntryType" AS ENUM ('DOTATION', 'PRELEVEMENT_COMMISSION', 'INDEMNISATION_VICTIME', 'RECOUVREMENT');

-- CreateEnum
CREATE TYPE "public"."NotificationChannel" AS ENUM ('PUSH', 'SMS', 'WHATSAPP', 'EMAIL', 'IN_APP');

-- CreateEnum
CREATE TYPE "public"."NotificationStatus" AS ENUM ('EN_FILE', 'ENVOYEE', 'ECHOUEE', 'LUE');

-- CreateEnum
CREATE TYPE "public"."RentSampleSource" AS ENUM ('ANNONCE_PUBLIEE', 'BAIL_CONCLU');

-- CreateTable
CREATE TABLE "public"."User" (
    "id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "email" TEXT,
    "role" "public"."UserRole" NOT NULL DEFAULT 'LOCATAIRE',
    "kycStatus" "public"."KycStatus" NOT NULL DEFAULT 'NON_VERIFIE',
    "monbailScore" INTEGER,
    "scoreUpdatedAt" TIMESTAMP(3),
    "isSuspended" BOOLEAN NOT NULL DEFAULT false,
    "suspensionReason" TEXT,
    "lastSeenAt" TIMESTAMP(3),
    "deviceFingerprint" TEXT,
    "signupIpHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."RefreshToken" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userAgent" TEXT,
    "ipHash" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."KycDocument" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "public"."KycDocumentType" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "status" "public"."KycDocumentStatus" NOT NULL DEFAULT 'EN_ATTENTE',
    "rejectionReason" TEXT,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KycDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."MobileMoneyAccount" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "operator" "public"."MobileMoneyOperator" NOT NULL,
    "phone" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MobileMoneyAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Organisation" (
    "id" UUID NOT NULL,
    "raisonSociale" TEXT NOT NULL,
    "rccm" TEXT NOT NULL,
    "numeroAgrement" TEXT NOT NULL,
    "status" "public"."OrganisationStatus" NOT NULL DEFAULT 'EN_ATTENTE',
    "ownerId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organisation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."OrganisationDocument" (
    "id" UUID NOT NULL,
    "organisationId" UUID NOT NULL,
    "type" "public"."KycDocumentType" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrganisationDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."OrganisationMember" (
    "id" UUID NOT NULL,
    "organisationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" "public"."OrganisationRole" NOT NULL DEFAULT 'AGENT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrganisationMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Listing" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "organisationId" UUID,
    "titre" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "propertyType" "public"."PropertyType" NOT NULL,
    "commune" "public"."Commune" NOT NULL,
    "quartier" TEXT NOT NULL,
    "reperes" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "surfaceM2" INTEGER NOT NULL,
    "nombrePieces" INTEGER NOT NULL,
    "meuble" BOOLEAN NOT NULL DEFAULT false,
    "loyerMensuel" INTEGER NOT NULL,
    "avanceDemandee" INTEGER NOT NULL,
    "cautionDemandee" INTEGER NOT NULL,
    "numeroCompteur" TEXT NOT NULL,
    "indivision" BOOLEAN NOT NULL DEFAULT false,
    "status" "public"."ListingStatus" NOT NULL DEFAULT 'BROUILLON',
    "verificationLevel" "public"."VerificationLevel" NOT NULL DEFAULT 'NON_VERIFIE',
    "publishedAt" TIMESTAMP(3),
    "rentedAt" TIMESTAMP(3),
    "releasedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Listing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ListingPhoto" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "storageKey" TEXT NOT NULL,
    "watermarkedKey" TEXT,
    "phash" TEXT,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ListingModeration" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "moderatorId" UUID NOT NULL,
    "approuve" BOOLEAN NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingModeration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ListingReport" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "reporterId" UUID NOT NULL,
    "motif" "public"."ListingReportMotif" NOT NULL,
    "details" TEXT,
    "status" "public"."ReportStatus" NOT NULL DEFAULT 'OUVERT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."VerificationVisit" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "agentId" UUID NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "outcome" "public"."VisitOutcome" NOT NULL DEFAULT 'PLANIFIEE',
    "gpsLat" DOUBLE PRECISION,
    "gpsLng" DOUBLE PRECISION,
    "photos" TEXT[],
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerificationVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SavedSearch" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "criteria" JSONB NOT NULL,
    "alertEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedSearch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ContactUnlock" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "locataireId" UUID NOT NULL,
    "paymentId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactUnlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Conversation" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "locataireId" UUID NOT NULL,
    "proprietaireId" UUID NOT NULL,
    "contactDebloque" BOOLEAN NOT NULL DEFAULT false,
    "lastMessageAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Message" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "senderId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "bodyMasked" TEXT NOT NULL,
    "suspect" BOOLEAN NOT NULL DEFAULT false,
    "avertissementArnaque" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EscrowTransaction" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "conversationId" UUID,
    "locataireId" UUID NOT NULL,
    "proprietaireId" UUID NOT NULL,
    "state" "public"."EscrowState" NOT NULL DEFAULT 'INITIEE',
    "loyerMensuel" INTEGER NOT NULL,
    "avance" INTEGER NOT NULL,
    "caution" INTEGER NOT NULL,
    "fraisService" INTEGER NOT NULL,
    "commission" INTEGER NOT NULL,
    "netProprietaire" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'XOF',
    "retractationDeadline" TIMESTAMP(3),
    "fondsSecurisesAt" TIMESTAMP(3),
    "avanceLibereeAt" TIMESTAMP(3),
    "clotureeAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EscrowTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EscrowEvent" (
    "id" UUID NOT NULL,
    "escrowId" UUID NOT NULL,
    "fromState" "public"."EscrowState" NOT NULL,
    "toState" "public"."EscrowState" NOT NULL,
    "evenement" TEXT NOT NULL,
    "actorId" UUID,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EscrowEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Payment" (
    "id" UUID NOT NULL,
    "escrowId" UUID,
    "purpose" "public"."PaymentPurpose" NOT NULL,
    "provider" TEXT NOT NULL,
    "providerRef" TEXT,
    "operator" "public"."MobileMoneyOperator",
    "payerPhone" TEXT,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'XOF',
    "status" "public"."PaymentStatus" NOT NULL DEFAULT 'INITIE',
    "initiatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "rawWebhook" JSONB,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Deposit" (
    "id" UUID NOT NULL,
    "escrowId" UUID NOT NULL,
    "montant" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'XOF',
    "state" "public"."DepositState" NOT NULL DEFAULT 'DETENUE',
    "heldSince" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),
    "partLocataire" INTEGER,
    "partProprietaire" INTEGER,
    "note" TEXT,

    CONSTRAINT "Deposit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Dispute" (
    "id" UUID NOT NULL,
    "escrowId" UUID NOT NULL,
    "openedById" UUID NOT NULL,
    "motif" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "public"."DisputeStatus" NOT NULL DEFAULT 'OUVERT',
    "arbitreId" UUID,
    "decision" "public"."DisputeDecision",
    "partProprietaire" INTEGER,
    "motivation" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Dispute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GuaranteeFundEntry" (
    "id" UUID NOT NULL,
    "escrowId" UUID,
    "type" "public"."GuaranteeFundEntryType" NOT NULL,
    "montant" INTEGER NOT NULL,
    "motif" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GuaranteeFundEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."RentSample" (
    "id" UUID NOT NULL,
    "commune" "public"."Commune" NOT NULL,
    "quartier" TEXT,
    "propertyType" "public"."PropertyType" NOT NULL,
    "surfaceM2" INTEGER NOT NULL,
    "loyerMensuel" INTEGER NOT NULL,
    "prixM2" DOUBLE PRECISION NOT NULL,
    "source" "public"."RentSampleSource" NOT NULL,
    "listingId" UUID,
    "sampledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RentSample_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AuditLog" (
    "id" UUID NOT NULL,
    "actorId" UUID,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "ipHash" TEXT,
    "userAgent" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Notification" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "channel" "public"."NotificationChannel" NOT NULL,
    "template" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "public"."NotificationStatus" NOT NULL DEFAULT 'EN_FILE',
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics"."search_event" (
    "id" BIGSERIAL NOT NULL,
    "sessionHash" TEXT NOT NULL,
    "commune" "public"."Commune",
    "propertyType" "public"."PropertyType",
    "budgetCible" INTEGER,
    "criteria" JSONB NOT NULL,
    "resultCount" INTEGER NOT NULL,
    "heureLocale" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics"."listing_lifecycle_event" (
    "id" BIGSERIAL NOT NULL,
    "listingId" UUID NOT NULL,
    "event" TEXT NOT NULL,
    "commune" "public"."Commune" NOT NULL,
    "propertyType" "public"."PropertyType" NOT NULL,
    "surfaceM2" INTEGER NOT NULL,
    "loyerAffiche" INTEGER NOT NULL,
    "joursExposition" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "listing_lifecycle_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics"."transaction_outcome" (
    "id" BIGSERIAL NOT NULL,
    "escrowRef" TEXT NOT NULL,
    "commune" "public"."Commune" NOT NULL,
    "propertyType" "public"."PropertyType" NOT NULL,
    "surfaceM2" INTEGER NOT NULL,
    "loyerDemande" INTEGER NOT NULL,
    "loyerConclu" INTEGER NOT NULL,
    "ecartNegociation" INTEGER NOT NULL,
    "joursConclusion" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transaction_outcome_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics"."fraud_signal" (
    "id" BIGSERIAL NOT NULL,
    "ipHash" TEXT,
    "mmAccountHash" TEXT,
    "deviceHash" TEXT,
    "pattern" TEXT NOT NULL,
    "severite" INTEGER NOT NULL,
    "confirme" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fraud_signal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "public"."User"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "public"."User"("email");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "public"."User"("role");

-- CreateIndex
CREATE INDEX "User_kycStatus_idx" ON "public"."User"("kycStatus");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "public"."RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "public"."RefreshToken"("userId");

-- CreateIndex
CREATE INDEX "KycDocument_userId_idx" ON "public"."KycDocument"("userId");

-- CreateIndex
CREATE INDEX "KycDocument_status_idx" ON "public"."KycDocument"("status");

-- CreateIndex
CREATE INDEX "MobileMoneyAccount_userId_idx" ON "public"."MobileMoneyAccount"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MobileMoneyAccount_operator_phone_key" ON "public"."MobileMoneyAccount"("operator", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "Organisation_rccm_key" ON "public"."Organisation"("rccm");

-- CreateIndex
CREATE UNIQUE INDEX "Organisation_numeroAgrement_key" ON "public"."Organisation"("numeroAgrement");

-- CreateIndex
CREATE INDEX "OrganisationDocument_organisationId_idx" ON "public"."OrganisationDocument"("organisationId");

-- CreateIndex
CREATE UNIQUE INDEX "OrganisationMember_organisationId_userId_key" ON "public"."OrganisationMember"("organisationId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Listing_numeroCompteur_key" ON "public"."Listing"("numeroCompteur");

-- CreateIndex
CREATE INDEX "Listing_status_commune_idx" ON "public"."Listing"("status", "commune");

-- CreateIndex
CREATE INDEX "Listing_commune_propertyType_idx" ON "public"."Listing"("commune", "propertyType");

-- CreateIndex
CREATE INDEX "Listing_loyerMensuel_idx" ON "public"."Listing"("loyerMensuel");

-- CreateIndex
CREATE INDEX "Listing_ownerId_idx" ON "public"."Listing"("ownerId");

-- CreateIndex
CREATE INDEX "ListingPhoto_listingId_idx" ON "public"."ListingPhoto"("listingId");

-- CreateIndex
CREATE INDEX "ListingPhoto_phash_idx" ON "public"."ListingPhoto"("phash");

-- CreateIndex
CREATE INDEX "ListingModeration_listingId_idx" ON "public"."ListingModeration"("listingId");

-- CreateIndex
CREATE INDEX "ListingReport_listingId_idx" ON "public"."ListingReport"("listingId");

-- CreateIndex
CREATE INDEX "ListingReport_status_idx" ON "public"."ListingReport"("status");

-- CreateIndex
CREATE INDEX "VerificationVisit_listingId_idx" ON "public"."VerificationVisit"("listingId");

-- CreateIndex
CREATE INDEX "VerificationVisit_agentId_idx" ON "public"."VerificationVisit"("agentId");

-- CreateIndex
CREATE INDEX "SavedSearch_userId_idx" ON "public"."SavedSearch"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ContactUnlock_paymentId_key" ON "public"."ContactUnlock"("paymentId");

-- CreateIndex
CREATE INDEX "ContactUnlock_locataireId_idx" ON "public"."ContactUnlock"("locataireId");

-- CreateIndex
CREATE UNIQUE INDEX "ContactUnlock_listingId_locataireId_key" ON "public"."ContactUnlock"("listingId", "locataireId");

-- CreateIndex
CREATE INDEX "Conversation_proprietaireId_idx" ON "public"."Conversation"("proprietaireId");

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_listingId_locataireId_key" ON "public"."Conversation"("listingId", "locataireId");

-- CreateIndex
CREATE INDEX "Message_conversationId_createdAt_idx" ON "public"."Message"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "EscrowTransaction_state_idx" ON "public"."EscrowTransaction"("state");

-- CreateIndex
CREATE INDEX "EscrowTransaction_locataireId_idx" ON "public"."EscrowTransaction"("locataireId");

-- CreateIndex
CREATE INDEX "EscrowTransaction_proprietaireId_idx" ON "public"."EscrowTransaction"("proprietaireId");

-- CreateIndex
CREATE INDEX "EscrowEvent_escrowId_createdAt_idx" ON "public"."EscrowEvent"("escrowId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_providerRef_key" ON "public"."Payment"("providerRef");

-- CreateIndex
CREATE INDEX "Payment_escrowId_idx" ON "public"."Payment"("escrowId");

-- CreateIndex
CREATE INDEX "Payment_status_idx" ON "public"."Payment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Deposit_escrowId_key" ON "public"."Deposit"("escrowId");

-- CreateIndex
CREATE UNIQUE INDEX "Dispute_escrowId_key" ON "public"."Dispute"("escrowId");

-- CreateIndex
CREATE INDEX "GuaranteeFundEntry_type_idx" ON "public"."GuaranteeFundEntry"("type");

-- CreateIndex
CREATE INDEX "RentSample_commune_propertyType_idx" ON "public"."RentSample"("commune", "propertyType");

-- CreateIndex
CREATE INDEX "RentSample_sampledAt_idx" ON "public"."RentSample"("sampledAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "public"."AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_actorId_idx" ON "public"."AuditLog"("actorId");

-- CreateIndex
CREATE INDEX "Notification_userId_status_idx" ON "public"."Notification"("userId", "status");

-- CreateIndex
CREATE INDEX "search_event_commune_createdAt_idx" ON "analytics"."search_event"("commune", "createdAt");

-- CreateIndex
CREATE INDEX "listing_lifecycle_event_event_createdAt_idx" ON "analytics"."listing_lifecycle_event"("event", "createdAt");

-- CreateIndex
CREATE INDEX "transaction_outcome_commune_propertyType_idx" ON "analytics"."transaction_outcome"("commune", "propertyType");

-- CreateIndex
CREATE INDEX "fraud_signal_pattern_createdAt_idx" ON "analytics"."fraud_signal"("pattern", "createdAt");

-- AddForeignKey
ALTER TABLE "public"."RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."KycDocument" ADD CONSTRAINT "KycDocument_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."KycDocument" ADD CONSTRAINT "KycDocument_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."MobileMoneyAccount" ADD CONSTRAINT "MobileMoneyAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Organisation" ADD CONSTRAINT "Organisation_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrganisationDocument" ADD CONSTRAINT "OrganisationDocument_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "public"."Organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrganisationMember" ADD CONSTRAINT "OrganisationMember_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "public"."Organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."OrganisationMember" ADD CONSTRAINT "OrganisationMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Listing" ADD CONSTRAINT "Listing_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Listing" ADD CONSTRAINT "Listing_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "public"."Organisation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ListingPhoto" ADD CONSTRAINT "ListingPhoto_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ListingModeration" ADD CONSTRAINT "ListingModeration_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ListingModeration" ADD CONSTRAINT "ListingModeration_moderatorId_fkey" FOREIGN KEY ("moderatorId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ListingReport" ADD CONSTRAINT "ListingReport_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ListingReport" ADD CONSTRAINT "ListingReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."VerificationVisit" ADD CONSTRAINT "VerificationVisit_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."VerificationVisit" ADD CONSTRAINT "VerificationVisit_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SavedSearch" ADD CONSTRAINT "SavedSearch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ContactUnlock" ADD CONSTRAINT "ContactUnlock_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ContactUnlock" ADD CONSTRAINT "ContactUnlock_locataireId_fkey" FOREIGN KEY ("locataireId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ContactUnlock" ADD CONSTRAINT "ContactUnlock_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "public"."Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Conversation" ADD CONSTRAINT "Conversation_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Conversation" ADD CONSTRAINT "Conversation_locataireId_fkey" FOREIGN KEY ("locataireId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Conversation" ADD CONSTRAINT "Conversation_proprietaireId_fkey" FOREIGN KEY ("proprietaireId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Message" ADD CONSTRAINT "Message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "public"."Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Message" ADD CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EscrowTransaction" ADD CONSTRAINT "EscrowTransaction_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EscrowTransaction" ADD CONSTRAINT "EscrowTransaction_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "public"."Conversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EscrowTransaction" ADD CONSTRAINT "EscrowTransaction_locataireId_fkey" FOREIGN KEY ("locataireId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EscrowTransaction" ADD CONSTRAINT "EscrowTransaction_proprietaireId_fkey" FOREIGN KEY ("proprietaireId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EscrowEvent" ADD CONSTRAINT "EscrowEvent_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "public"."EscrowTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EscrowEvent" ADD CONSTRAINT "EscrowEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Payment" ADD CONSTRAINT "Payment_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "public"."EscrowTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Deposit" ADD CONSTRAINT "Deposit_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "public"."EscrowTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Dispute" ADD CONSTRAINT "Dispute_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "public"."EscrowTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Dispute" ADD CONSTRAINT "Dispute_openedById_fkey" FOREIGN KEY ("openedById") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Dispute" ADD CONSTRAINT "Dispute_arbitreId_fkey" FOREIGN KEY ("arbitreId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GuaranteeFundEntry" ADD CONSTRAINT "GuaranteeFundEntry_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "public"."EscrowTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "analytics"."listing_lifecycle_event" ADD CONSTRAINT "listing_lifecycle_event_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

