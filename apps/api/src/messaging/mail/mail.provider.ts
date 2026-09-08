/** Jeton d'injection du fournisseur e-mail actif (choisi par `MAIL_PROVIDER`). */
export const MAIL_PROVIDER = Symbol('MAIL_PROVIDER');

export interface MailMessage {
  to: string;
  subject: string;
  /** Corps texte brut (toujours fourni). */
  text: string;
  /** Corps HTML optionnel. */
  html?: string;
}

export interface MailProvider {
  readonly name: string;
  send(message: MailMessage): Promise<void>;
}
