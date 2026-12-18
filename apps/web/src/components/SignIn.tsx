import type { SignInProvider } from "@mission-complete/core";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { useState, type ComponentType, type SVGProps } from "react";
import { GUEST_SIGN_IN_NOTE, PROVIDER_NAMES, signInErrorMessage } from "../lib/auth";
import {
  pageWithoutSignInError,
  useCanSignIn,
  useContinueAsGuest,
  useHealth,
  useSignIn,
} from "../lib/queries";
import { EmailSignIn, EmailSignInSheet } from "./EmailSignIn";
import { IconClose, IconMail, LogoDiscord, LogoGoogle, LogoTwitch } from "./icons";
import { Button, ErrorNotice, Panel } from "./ui";

const PROVIDER_LOOKS: Record<
  SignInProvider,
  { logo: ComponentType<SVGProps<SVGSVGElement>>; className: string }
> = {
  // Google's dark button, as its sign-in guidelines describe it.
  google: {
    logo: LogoGoogle,
    className: "border border-[#8e918f] bg-[#131314] text-[#e3e3e3] hover:bg-[#1e1f20]",
  },
  discord: { logo: LogoDiscord, className: "bg-[#5865f2] text-white hover:bg-[#4752c4]" },
  twitch: { logo: LogoTwitch, className: "bg-[#9146ff] text-white hover:bg-[#772ce8]" },
};

const SIGN_IN_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-3 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors disabled:cursor-wait disabled:opacity-70";

/**
 * "Continue with …" for each provider the server has keys for, or only those in `only`, and with
 * email when there's `onEmail` and the server can send codes. Nothing when there are none. In a row
 * on wider screens when `row` is set.
 */
export function ProviderButtons({
  row = false,
  only,
  onEmail,
}: {
  row?: boolean;
  only?: readonly string[];
  onEmail?: () => void;
}) {
  const health = useHealth();
  const signIn = useSignIn();
  const providers = (health.data?.signIn ?? []).filter(
    (provider) => !only || only.includes(provider),
  );
  const email = onEmail !== undefined && health.data?.email === true;
  if (providers.length === 0 && !email) return null;

  return (
    <div className={row ? "w-full sm:w-auto" : ""}>
      <div className={`grid gap-2 ${row ? "sm:auto-cols-fr sm:grid-flow-col" : ""}`}>
        {providers.map((provider) => {
          const { logo: Logo, className: look } = PROVIDER_LOOKS[provider];
          const name = PROVIDER_NAMES[provider];
          return (
            <button
              key={provider}
              type="button"
              disabled={signIn.isPending}
              onClick={() => signIn.mutate(provider)}
              className={`${SIGN_IN_BUTTON} ${look}`}
            >
              <Logo width={18} height={18} />
              {signIn.isPending && signIn.variables === provider
                ? `Opening ${name}…`
                : `Continue with ${name}`}
            </button>
          );
        })}
        {email && (
          <button
            type="button"
            onClick={onEmail}
            className={`${SIGN_IN_BUTTON} border border-line bg-raised text-ink hover:border-signal/50`}
          >
            <IconMail width={18} height={18} />
            Continue with email
          </button>
        )}
      </div>
      {signIn.isError && (
        <div className="mt-2">
          <ErrorNotice error={signIn.error} />
        </div>
      )}
    </div>
  );
}

/** The two ways in: continue as a guest straight away, or sign in. */
export function StartOptions({ onStarted }: { onStarted?: () => void }) {
  const canSignIn = useCanSignIn();
  const guest = useContinueAsGuest();
  const [email, setEmail] = useState(false);

  if (email) return <EmailSignIn onBack={() => setEmail(false)} onDone={onStarted} />;
  return (
    <div className="space-y-4">
      <Button
        tone="primary"
        className="w-full"
        disabled={guest.isPending}
        onClick={() => guest.mutate(undefined, { onSuccess: onStarted })}
      >
        {guest.isPending ? "Starting…" : "Continue as guest"}
      </Button>
      {guest.isError && <ErrorNotice error={guest.error} />}
      {canSignIn && (
        <>
          <p className="flex items-center gap-3 text-xs text-mute">
            <span aria-hidden="true" className="h-px flex-1 bg-line" />
            or sign in to keep your progress on every device
            <span aria-hidden="true" className="h-px flex-1 bg-line" />
          </p>
          <ProviderButtons onEmail={() => setEmail(true)} />
          <p className="text-xs text-mute">
            Guests can sign in later and move their progress to a new account.
          </p>
        </>
      )}
    </div>
  );
}

/** What visitors see on HQ, the hangar and the service record before they've started. */
export function Welcome() {
  return (
    <div className="mx-auto mt-2 max-w-md sm:mt-6">
      <Panel className="border-signal/20 p-6 sm:p-8">
        <p className="hud-label text-signal">Mission Complete</p>
        <h1 className="mt-2 font-display text-3xl leading-tight font-bold [text-wrap:balance]">
          Every game you own is a mission
        </h1>
        <p className="mt-3 text-mute">
          Track what you play on any platform. Each session you log earns XP, ranks and
          achievements, so finishing a game feels like winning one.
        </p>
        <div className="mt-6">
          <StartOptions />
        </div>
      </Panel>
    </div>
  );
}

/** A nudge on HQ for guests with progress worth keeping. */
export function GuestNotice() {
  const canSignIn = useCanSignIn();
  const [email, setEmail] = useState(false);
  if (!canSignIn) return null;

  return (
    <Panel className="border-xp/30">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-56 flex-1">
          <p className="hud-label text-xp">Guest account</p>
          <p className="mt-1 text-sm text-mute">{GUEST_SIGN_IN_NOTE}</p>
        </div>
        <ProviderButtons row onEmail={() => setEmail(true)} />
      </div>
      {email && <EmailSignInSheet onClose={() => setEmail(false)} />}
    </Panel>
  );
}

/** Explains a sign-in that came back with an error: the provider adds ?error=<code> to the page. */
export function SignInError() {
  const router = useRouter();
  const code = useRouterState({
    select: (state) => {
      const error = (state.location.search as Record<string, unknown>).error;
      return typeof error === "string" ? error : null;
    },
  });
  if (!code) return null;

  return (
    <div
      role="alert"
      className="mb-6 flex items-start justify-between gap-3 rounded-md border border-alert/40 bg-alert/5 px-4 py-3 text-sm"
    >
      <span>{signInErrorMessage(code)}</span>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => router.history.replace(pageWithoutSignInError())}
        className="text-mute hover:text-ink"
      >
        <IconClose width={18} height={18} />
      </button>
    </div>
  );
}
