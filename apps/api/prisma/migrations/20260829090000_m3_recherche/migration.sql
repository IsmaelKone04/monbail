-- Jalon M3 — recherche, assistant budget, recherches sauvegardées + alertes

-- SavedSearch : nom + horodatage de dernière vérification d'alerte
ALTER TABLE "public"."SavedSearch" ADD COLUMN "label" TEXT NOT NULL DEFAULT '';
ALTER TABLE "public"."SavedSearch" ADD COLUMN "lastCheckedAt" TIMESTAMP(3);
UPDATE "public"."SavedSearch" SET "label" = 'Ma recherche' WHERE "label" = '';
ALTER TABLE "public"."SavedSearch" ALTER COLUMN "label" DROP DEFAULT;

-- Notification : marqueur de lecture
ALTER TABLE "public"."Notification" ADD COLUMN "readAt" TIMESTAMP(3);
CREATE INDEX "Notification_userId_readAt_idx" ON "public"."Notification"("userId", "readAt");

-- SavedSearchHit : annonces trouvées par une alerte (notifiées une seule fois)
CREATE TABLE "public"."SavedSearchHit" (
    "id" UUID NOT NULL,
    "savedSearchId" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "notifiedAt" TIMESTAMP(3),
    "seenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedSearchHit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SavedSearchHit_savedSearchId_listingId_key" ON "public"."SavedSearchHit"("savedSearchId", "listingId");
CREATE INDEX "SavedSearchHit_savedSearchId_idx" ON "public"."SavedSearchHit"("savedSearchId");

ALTER TABLE "public"."SavedSearchHit" ADD CONSTRAINT "SavedSearchHit_savedSearchId_fkey" FOREIGN KEY ("savedSearchId") REFERENCES "public"."SavedSearch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."SavedSearchHit" ADD CONSTRAINT "SavedSearchHit_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "public"."Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
