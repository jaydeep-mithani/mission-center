import { WorkerMailer } from "worker-mailer";
import type { Mailer, OutgoingEmail } from "./mailer";

/** The Gmail account the app sends from, and an app password made for it: never its real password. */
export interface GmailAccount {
  address: string;
  appPassword: string;
}

/**
 * Sends through Gmail's SMTP server over Cloudflare's TCP sockets, so it runs only in the Worker.
 * Gmail lets a personal account send about 500 emails a day.
 */
export class GmailMailer implements Mailer {
  readonly #account: GmailAccount;

  constructor(account: GmailAccount) {
    this.#account = account;
  }

  async send(email: OutgoingEmail): Promise<void> {
    await WorkerMailer.send(
      {
        host: "smtp.gmail.com",
        port: 465,
        secure: true,
        authType: "plain",
        credentials: {
          username: this.#account.address,
          // Google shows app passwords in groups of four with spaces between them.
          password: this.#account.appPassword.replace(/\s+/g, ""),
        },
        socketTimeoutMs: 15_000,
        responseTimeoutMs: 15_000,
      },
      {
        from: { name: "Mission Complete", email: this.#account.address },
        to: email.to,
        subject: email.subject,
        text: email.text,
        html: email.html,
        ...(email.headers ? { headers: email.headers } : {}),
      },
    );
  }
}
