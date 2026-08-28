import { z } from 'zod';

/** Contextes d'upload autorisés — détermine le préfixe de stockage et la visibilité. */
export const uploadPurpose = z.enum([
  'KYC',
  'LISTING_PHOTO',
  'ORG_DOC',
  'VISIT_PHOTO',
  'CHAT_ATTACHMENT',
]);
export type UploadPurpose = z.infer<typeof uploadPurpose>;

/** Types MIME acceptés pour une pièce justificative ou une photo. */
export const uploadContentType = z.enum([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
export type UploadContentType = z.infer<typeof uploadContentType>;

/** Demande d'URL signée pour téléverser un fichier directement vers le stockage objet. */
export const uploadSignSchema = z.object({
  purpose: uploadPurpose,
  filename: z.string().trim().min(1).max(200),
  contentType: uploadContentType,
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(20 * 1024 * 1024, 'Fichier trop volumineux (20 Mo max)'),
});
export type UploadSignInput = z.infer<typeof uploadSignSchema>;

/** Ticket d'upload renvoyé par l'API : le client fait un PUT sur `uploadUrl`. */
export const uploadTicketSchema = z.object({
  /** URL signée (PUT) valable `expiresIn` secondes. */
  uploadUrl: z.string().url(),
  /** Clé de l'objet à renvoyer à l'API une fois l'upload terminé. */
  storageKey: z.string().min(1),
  /** URL de lecture publique si le contexte est public (photos), sinon null. */
  publicUrl: z.string().url().nullable(),
  expiresIn: z.number().int().positive(),
  /** En-têtes à renvoyer tels quels dans la requête PUT. */
  requiredHeaders: z.record(z.string()),
});
export type UploadTicket = z.infer<typeof uploadTicketSchema>;
