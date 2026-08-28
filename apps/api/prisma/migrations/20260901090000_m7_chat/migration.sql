-- M7 — chat temps réel : métadonnées anti-fuite et pièces jointes sur les messages.
-- AlterTable
ALTER TABLE "public"."Message" ADD COLUMN     "attachments" TEXT[],
ADD COLUMN     "raisons" TEXT[],
ADD COLUMN     "severite" INTEGER NOT NULL DEFAULT 0;
