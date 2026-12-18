import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Mailer, OutgoingEmail } from "./mailer";

/**
 * Local development's mailer. Nothing is sent: each email is printed in the API's terminal,
 * sign-in codes included, and its HTML is saved in `folder` to open in a browser.
 */
export class ConsoleMailer implements Mailer {
  readonly #folder: string;

  constructor(folder: string) {
    this.#folder = folder;
  }

  async send(email: OutgoingEmail): Promise<void> {
    await mkdir(this.#folder, { recursive: true });
    const file = join(this.#folder, `${new Date().toISOString().replace(/[:.]/g, "-")}.html`);
    await writeFile(file, email.html);
    console.log(
      [
        "",
        `Email to ${email.to}: ${email.subject}`,
        email.text.replace(/^/gm, "  | "),
        `  (HTML saved in ${file})`,
        "",
      ].join("\n"),
    );
  }
}
