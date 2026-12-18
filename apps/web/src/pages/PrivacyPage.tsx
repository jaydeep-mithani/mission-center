import type { ReactNode } from "react";

/** When this page last changed in a way that matters. */
const CHANGED = "18 December 2026";

const ISSUES_URL = "https://github.com/jaydeep-mithani/mission-center/issues";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-bold">{title}</h2>
      <div className="space-y-3 text-mute [&_strong]:font-semibold [&_strong]:text-ink">
        {children}
      </div>
    </section>
  );
}

/** What the app keeps about people, who else handles it, and how to delete it. */
export function PrivacyPage() {
  return (
    <article className="hud-panel mx-auto max-w-2xl space-y-8 p-6 sm:p-8">
      <header>
        <p className="hud-label text-signal">Mission Complete</p>
        <h1 className="mt-2 font-display text-3xl font-bold">Privacy</h1>
        <p className="mt-1 text-sm text-mute">Last changed {CHANGED}</p>
        <p className="mt-4">
          Mission Complete keeps what it needs to run your account and your game log, and nothing
          more. It shows no ads, sells nothing and doesn't track you.
        </p>
      </header>

      <Section title="What's kept">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Your account:</strong> your email address, display name and handle, and your
            profile photo from Google, Discord or Twitch if you sign in with one of them.
          </li>
          <li>
            <strong>Your game log:</strong> the games you add, with their status, progress, hours,
            ratings and notes, and the XP and achievements they earn.
          </li>
          <li>
            <strong>Where you're signed in:</strong> for each browser, when it signed in, its
            network (IP) address and which browser it is. A sign-in lasts a year from when it was
            last used, or until you sign out.
          </li>
          <li>
            <strong>Sign-in codes:</strong> stored scrambled, so not even the database holds a code
            anyone could use. Each stops working after 10 minutes.
          </li>
          <li>
            <strong>Counts of attempts:</strong> how often each network address has tried to sign in
            lately, and how many codes each email address has been sent, with the address scrambled.
            They stop the sign-in form being misused.
          </li>
        </ul>
        <p>A guest keeps the same game log, tied to their browser instead of an email address.</p>
      </Section>

      <Section title="Cookies and storage">
        <p>
          The app sets one cookie to keep you signed in, plus short-lived ones while you sign in
          with Google, Discord or Twitch. Your browser also remembers whether you turned sound on.
          There are no advertising or analytics cookies.
        </p>
      </Section>

      <Section title="Emails">
        <p>
          The app emails you a code when you ask for one to sign in, and tells your old address if
          your account&apos;s email address changes.
        </p>
      </Section>

      <Section title="Who else handles it">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Cloudflare</strong> runs the app, and the check that keeps bots off the email
            form (Turnstile).
          </li>
          <li>
            <strong>Neon</strong> hosts the database, in the United States.
          </li>
          <li>
            <strong>Google</strong> sends the app&apos;s emails, through Gmail.
          </li>
          <li>
            <strong>Google, Discord and Twitch</strong> sign you in, if you choose one of them, and
            share your name, email address and profile photo with the app.
          </li>
          <li>
            <strong>IGDB</strong>, run by Twitch, provides the game details. The app&apos;s server
            searches it without sending anything about you. Cover art loads from IGDB&apos;s image
            servers.
          </li>
        </ul>
      </Section>

      <Section title="Deleting your data">
        <p>
          Delete your account from the account menu, and your account, game log and sign-ins are
          deleted straight away. A guest can start over the same way. The database host&apos;s
          short-term recovery copies are replaced soon after.
        </p>
      </Section>

      <Section title="Questions">
        <p>
          Ask on the project&apos;s{" "}
          <a
            href={ISSUES_URL}
            target="_blank"
            rel="noreferrer"
            className="text-signal underline underline-offset-2"
          >
            GitHub page
          </a>
          . Issues there are public, so leave out anything personal.
        </p>
      </Section>
    </article>
  );
}
