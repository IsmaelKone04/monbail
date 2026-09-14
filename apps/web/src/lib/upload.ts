import type { UploadPurpose, UploadTicket } from '@monbail/domain';

type AuthFetch = <T>(path: string, init?: RequestInit) => Promise<T>;

const ACCEPTED = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'video/mp4',
  'video/quicktime',
  'video/webm',
] as const;
type Accepted = (typeof ACCEPTED)[number];

export function isAcceptedType(type: string): type is Accepted {
  return (ACCEPTED as readonly string[]).includes(type);
}

/**
 * Téléverse un fichier vers le stockage objet en deux temps :
 *   1. demande une URL signée à l'API ;
 *   2. PUT direct du fichier vers le stockage (l'API ne voit jamais l'octet).
 * Retourne la `storageKey` à joindre à la soumission KYC / agence.
 */
export async function uploadFile(
  authFetch: AuthFetch,
  file: File,
  purpose: UploadPurpose,
): Promise<string> {
  if (!isAcceptedType(file.type)) {
    throw new Error('Format de fichier non accepté');
  }
  const ticket = await authFetch<UploadTicket>('/uploads/sign', {
    method: 'POST',
    body: JSON.stringify({
      purpose,
      filename: file.name,
      contentType: file.type,
      sizeBytes: file.size,
    }),
  });

  const put = await fetch(ticket.uploadUrl, {
    method: 'PUT',
    headers: ticket.requiredHeaders,
    body: file,
  });
  if (!put.ok) {
    throw new Error(`Échec du téléversement (${put.status})`);
  }
  return ticket.storageKey;
}
