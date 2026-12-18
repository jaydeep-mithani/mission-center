/** An email ready to send. Each has a plain-text version, for mail apps that don't show HTML. */
export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Extra headers, such as List-Unsubscribe. */
  headers?: Record<string, string>;
}

/**
 * Sends the app's email. The Worker sends through Gmail (gmail.ts), local development prints to the
 * terminal (console.ts), and the tests keep what's sent to read back.
 */
export interface Mailer {
  send(email: OutgoingEmail): Promise<void>;
}
