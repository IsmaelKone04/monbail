/** Jeton d'injection du fournisseur SMS actif (choisi par `SMS_PROVIDER`). */
export const SMS_PROVIDER = Symbol('SMS_PROVIDER');

export interface SmsMessage {
  /** Destinataire au format E.164 (`+225XXXXXXXXXX`). */
  to: string;
  /** Corps du message, texte brut. */
  body: string;
}

export interface SmsProvider {
  readonly name: string;
  /**
   * Envoie un SMS. Best-effort du point de vue métier : l'appelant décide s'il
   * propage l'échec. Un fournisseur non configuré doit lever une erreur explicite
   * plutôt que d'échouer silencieusement.
   */
  send(message: SmsMessage): Promise<void>;
}
