/**
 * Clé Redis où les fournisseurs « console » déposent le dernier message émis vers
 * un destinataire donné. Sert uniquement aux tests de bout en bout (le contenu
 * n'est jamais renvoyé par une route HTTP). TTL court, posé à l'écriture.
 */
export function lastMessageKey(canal: 'sms' | 'mail', destinataire: string): string {
  return `messaging:last:${canal}:${destinataire.trim().toLowerCase()}`;
}
