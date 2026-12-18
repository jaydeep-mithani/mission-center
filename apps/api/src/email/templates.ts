import { CODE_MINUTES } from "@mission-complete/core";
import type { OutgoingEmail } from "./mailer";

/**
 * The app's emails. Each is built from one email-safe layout (tables and inline styles, which every
 * mail app understands) and comes with a plain-text version.
 */

/** What a code is for, as Better Auth's email-code plugin names it. */
export type CodePurpose = "sign-in" | "email-verification" | "change-email" | "forget-password";

const CODE_USES: Record<CodePurpose, string> = {
  "sign-in": "to sign in, or to finish creating your account",
  "email-verification": "to confirm this is your email address",
  "change-email": "to confirm your new email address",
  "forget-password": "to continue",
};

const COLORS = {
  page: "#eef2f6",
  card: "#ffffff",
  line: "#d5dde6",
  ink: "#0b1622",
  mute: "#4d5e72",
  signal: "#00806e",
  codeBackground: "#eef6f4",
};

const FONT = "Arial,Helvetica,sans-serif";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? character);
}

/** Hides most of an address, as notices about an account show it: `ad•••@example.com`. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "•••";
  const local = email.slice(0, at);
  return `${local.slice(0, local.length > 3 ? 2 : 1)}•••${email.slice(at)}`;
}

type Block = { paragraph: string } | { code: string };

interface Message {
  to: string;
  subject: string;
  title: string;
  /** The line mail apps show beside the subject. */
  preview: string;
  blocks: Block[];
  /** Why this email came, in the small print. */
  reason: string;
  /** The site's address, linked at the bottom. */
  site: string;
}

function html({ title, preview, blocks, reason, site }: Message): string {
  const body = blocks
    .map((block) =>
      "code" in block
        ? `<p style="margin:0 0 16px;padding:12px 16px;border-radius:6px;background:${COLORS.codeBackground};font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;color:${COLORS.ink};">${escape(block.code)}</p>`
        : `<p style="margin:0 0 16px;">${escape(block.paragraph)}</p>`,
    )
    .join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escape(title)}</title>
</head>
<body style="margin:0;padding:0;background:${COLORS.page};">
<div style="display:none;max-height:0;overflow:hidden;">${escape(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:${COLORS.card};border:1px solid ${COLORS.line};border-radius:8px;">
<tr><td style="padding:28px 28px 0;font-family:${FONT};font-size:12px;font-weight:bold;letter-spacing:3px;text-transform:uppercase;color:${COLORS.signal};">Mission Complete</td></tr>
<tr><td style="padding:12px 28px 12px;font-family:${FONT};font-size:16px;line-height:1.5;color:${COLORS.ink};">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${escape(title)}</h1>
${body}
</td></tr>
</table>
<p style="max-width:480px;margin:16px auto 0;font-family:${FONT};font-size:12px;line-height:1.5;color:${COLORS.mute};">${escape(reason)}<br><a href="${escape(site)}" style="color:${COLORS.mute};">${escape(new URL(site).host)}</a></p>
</td></tr>
</table>
</body>
</html>`;
}

function text({ title, blocks, reason, site }: Message): string {
  const body = blocks.map((block) => ("code" in block ? `    ${block.code}` : block.paragraph));
  return [title, "", ...body.flatMap((line) => [line, ""]), "--", reason, site, ""].join("\n");
}

function build(message: Message): OutgoingEmail {
  return { to: message.to, subject: message.subject, text: text(message), html: html(message) };
}

/** A code to type into the app: to sign in or sign up, or to confirm an address. */
export function codeEmail({
  to,
  code,
  purpose,
  site,
}: {
  to: string;
  code: string;
  purpose: CodePurpose;
  site: string;
}): OutgoingEmail {
  return build({
    to,
    subject: `${code} is your Mission Complete code`,
    title: "Your code",
    preview: `Enter it ${CODE_USES[purpose]}.`,
    blocks: [
      { code },
      { paragraph: `Enter it ${CODE_USES[purpose]}. It works for ${CODE_MINUTES} minutes.` },
      {
        paragraph:
          "Didn't ask for a code? You can ignore this email. Nobody can get in without it.",
      },
    ],
    reason: "You got this because this address was entered in Mission Complete.",
    site,
  });
}

/** Tells the old address that the account's email changed, in case it wasn't its owner. */
export function emailChangedEmail({
  to,
  newEmail,
  site,
}: {
  to: string;
  newEmail: string;
  site: string;
}): OutgoingEmail {
  return build({
    to,
    subject: "Your Mission Complete email address changed",
    title: "Your email address changed",
    preview: `Your account's email is now ${maskEmail(newEmail)}.`,
    blocks: [
      {
        paragraph: `The email address on your Mission Complete account is now ${maskEmail(newEmail)}. The app's emails go there from now on.`,
      },
      { paragraph: "If you made this change, there's nothing else to do." },
      {
        paragraph: "If you didn't, reply to this email and we'll help you get your account back.",
      },
    ],
    reason: "You got this because it's about your Mission Complete account.",
    site,
  });
}
