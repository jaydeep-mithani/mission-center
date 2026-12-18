import {
  CODE_MINUTES,
  DISPLAY_NAME_MAX,
  HANDLE_MAX,
  HANDLE_MIN,
  displayNameProblem,
  handleFromName,
  handleProblem,
  tidyDisplayName,
} from "@mission-complete/core";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { RESEND_SECONDS, type SessionUser } from "../lib/auth";
import {
  useHandleAvailability,
  useHealth,
  useSendCode,
  useSignInWithCode,
  useUpdateNames,
} from "../lib/queries";
import { useTurnstile } from "../lib/turnstile";
import { useDebouncedValue } from "../lib/use-debounced-value";
import { IconClose } from "./icons";
import { Sheet } from "./Sheet";
import { Button, ErrorNotice } from "./ui";

const INPUT_CLASS =
  "mt-2 w-full rounded-md border border-line bg-night px-3 py-2 aria-[invalid=true]:border-alert";

/** A whole address, roughly. The server checks it properly. */
const looksLikeEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

/** Who a code goes to, and for a new account, the names the form asked for. */
interface Details {
  email: string;
  name?: string;
  handle?: string;
}

/**
 * Sends sign-in codes, behind the bot check when the server asks for one. The check's container
 * goes on an element that stays put while the form changes steps, since resending needs it too.
 */
function useCodeSender() {
  const health = useHealth();
  const turnstile = useTurnstile(health.data?.turnstileSiteKey ?? null);
  const sendCode = useSendCode();
  return {
    attachBotCheck: turnstile.attach,
    checkFailed: turnstile.failed,
    /** The bot check hasn't finished yet. */
    waiting: turnstile.needed && !turnstile.token,
    /** It wants a tick in its box, which shows below the form. */
    asking: turnstile.asking,
    sending: sendCode.isPending,
    error: sendCode.error,
    reset: sendCode.reset,
    send: (email: string, onSent: () => void) =>
      sendCode.mutate(
        { email, captcha: turnstile.token },
        // Each of the check's answers works once.
        { onSuccess: onSent, onSettled: turnstile.renew },
      ),
  };
}

type CodeSender = ReturnType<typeof useCodeSender>;

function sendLabel(sender: CodeSender) {
  if (sender.sending) return "Sending…";
  if (sender.waiting) return sender.asking ? "Tick the box below" : "Checking your browser…";
  return "Send code";
}

/** Where the bot check shows if it wants a tick, and what to do when it can't run. */
function BotCheck({
  attach,
  failed,
}: {
  attach: (element: HTMLElement | null) => void;
  failed: boolean;
}) {
  return (
    <>
      <div ref={attach} />
      {failed && (
        <p role="alert" className="text-sm text-alert">
          The check that keeps bots out couldn't run. Check your connection, then reload the page.
        </p>
      )}
    </>
  );
}

/**
 * Creating an account, or signing in, with a code sent by email. Accounts made from the Sign in tab
 * get their names next, from the prompt every page shows until they have one.
 */
export function EmailSignIn({ onBack, onDone }: { onBack?: () => void; onDone?: () => void }) {
  const sender = useCodeSender();
  const [creating, setCreating] = useState(true);
  const [details, setDetails] = useState<Details>({ email: "" });
  const [sent, setSent] = useState(false);

  return (
    <div className="space-y-4">
      {sent ? (
        <CodeEntry
          details={details}
          note={
            creating ? "If that address already has an account, the code signs you in to it." : null
          }
          sender={sender}
          onChangeEmail={() => {
            sender.reset();
            setSent(false);
          }}
          onSignedIn={onDone}
        />
      ) : (
        <DetailsForm
          creating={creating}
          onCreating={setCreating}
          initial={details}
          sender={sender}
          onSend={(next) => {
            setDetails(next);
            sender.send(next.email, () => setSent(true));
          }}
        />
      )}
      <BotCheck attach={sender.attachBotCheck} failed={sender.checkFailed} />
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="text-sm text-mute underline-offset-4 hover:text-ink hover:underline"
        >
          Other ways to sign in
        </button>
      )}
    </div>
  );
}

/**
 * Signs in again with a code sent to the account's own address, for what needs a recent sign-in,
 * like deleting the account.
 */
export function ConfirmByEmail({ email, onConfirmed }: { email: string; onConfirmed: () => void }) {
  const sender = useCodeSender();
  const [sent, setSent] = useState(false);
  return (
    <div className="space-y-3">
      {sent ? (
        <CodeEntry details={{ email }} sender={sender} onSignedIn={onConfirmed} />
      ) : (
        <>
          <Button
            className="w-full"
            disabled={sender.sending || sender.waiting}
            onClick={() => sender.send(email, () => setSent(true))}
          >
            {sender.sending || sender.waiting ? sendLabel(sender) : "Email me a code"}
          </Button>
          {sender.error && <ErrorNotice error={sender.error} />}
        </>
      )}
      <BotCheck attach={sender.attachBotCheck} failed={sender.checkFailed} />
    </div>
  );
}

/** Continue with email, in a sheet of its own: from the guest notice on HQ. */
export function EmailSignInSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet label="Continue with email" onClose={onClose}>
      <header className="flex items-start justify-between gap-4 border-b border-line p-5">
        <div>
          <p className="hud-label text-signal">Keep your progress</p>
          <h2 className="font-display text-2xl font-bold">Continue with email</h2>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="rounded-full p-1.5 text-mute ring-1 ring-white/10 hover:text-ink"
        >
          <IconClose />
        </button>
      </header>
      <div className="p-5">
        <EmailSignIn onDone={onClose} />
      </div>
    </Sheet>
  );
}

function DetailsForm({
  creating,
  onCreating,
  initial,
  sender,
  onSend,
}: {
  creating: boolean;
  onCreating: (creating: boolean) => void;
  initial: Details;
  sender: CodeSender;
  onSend: (details: Details) => void;
}) {
  const emailId = useId();
  const emailNoteId = useId();
  const [name, setName] = useState(initial.name ?? "");
  // The handle follows the display name until it's typed in itself.
  const [typedHandle, setTypedHandle] = useState(initial.handle ?? null);
  const [email, setEmail] = useState(initial.email);
  const [tried, setTried] = useState(false);
  const handle = typedHandle ?? handleFromName(name);
  const handleCheck = useHandleCheck(creating ? handle : "");
  const nameProblem = displayNameProblem(name);
  const emailProblem = looksLikeEmail(email.trim())
    ? null
    : "Enter a whole email address, like name@example.com.";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (emailProblem || (creating && (nameProblem || handleCheck.blocks))) return;
    onSend({
      email: email.trim(),
      ...(creating ? { name: tidyDisplayName(name), handle } : {}),
    });
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <div
        role="group"
        aria-label="Create an account or sign in"
        className="grid grid-cols-2 gap-1 rounded-md border border-line p-1"
      >
        {(
          [
            [true, "Create account"],
            [false, "Sign in"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={label}
            type="button"
            aria-pressed={creating === value}
            onClick={() => {
              sender.reset();
              onCreating(value);
            }}
            className={`rounded px-3 py-2 font-display text-sm tracking-wider uppercase transition-colors ${
              creating === value ? "bg-signal/15 text-ink" : "text-mute hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {creating && (
        <NameFields
          name={name}
          onName={setName}
          nameProblem={tried ? nameProblem : null}
          handle={handle}
          onHandle={setTypedHandle}
          handleCheck={handleCheck}
        />
      )}

      <div>
        <label htmlFor={emailId} className="hud-label">
          Email
        </label>
        <input
          id={emailId}
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={tried && emailProblem !== null}
          aria-describedby={tried && emailProblem ? emailNoteId : undefined}
          className={INPUT_CLASS}
        />
        {tried && emailProblem && (
          <p id={emailNoteId} className="mt-1.5 text-xs text-alert">
            {emailProblem}
          </p>
        )}
      </div>

      <Button
        tone="primary"
        type="submit"
        className="w-full"
        disabled={sender.sending || sender.waiting}
      >
        {sendLabel(sender)}
      </Button>
      {sender.error && <ErrorNotice error={sender.error} />}
      <p className="text-xs text-mute">
        {creating
          ? "We'll email you a 6-digit code to confirm the address. There's no password to remember."
          : "We'll email you a 6-digit code. An address with no account yet gets one."}{" "}
        <a
          href="/privacy"
          target="_blank"
          rel="noopener"
          className="underline underline-offset-2 hover:text-ink"
        >
          How your data is used
        </a>
      </p>
    </form>
  );
}

/** Typing in the code that was sent, with a way to send another. */
function CodeEntry({
  details,
  note,
  sender,
  onChangeEmail,
  onSignedIn,
}: {
  details: Details;
  /** A line after "It works for 10 minutes." */
  note?: string | null;
  sender: CodeSender;
  onChangeEmail?: () => void;
  onSignedIn?: () => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const signIn = useSignInWithCode();
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((left) => left - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const check = (value: string) => {
    if (value.length !== 6 || signIn.isPending) return;
    signIn.mutate(
      {
        email: details.email,
        code: value,
        ...(details.name ? { name: details.name } : {}),
        ...(details.handle ? { handle: details.handle } : {}),
      },
      { onSuccess: () => onSignedIn?.(), onError: () => input.current?.select() },
    );
  };

  const resend = () =>
    sender.send(details.email, () => {
      setWait(RESEND_SECONDS);
      setCode("");
      signIn.reset();
      input.current?.focus();
    });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        check(code);
      }}
      className="space-y-4"
    >
      <div>
        <h3 className="font-display text-xl font-bold">Check your email</h3>
        <p className="mt-1 text-sm text-mute">
          We sent a 6-digit code to <span className="break-all text-ink">{details.email}</span>. It
          works for {CODE_MINUTES} minutes.{note ? ` ${note}` : ""}
        </p>
      </div>
      <div>
        <label htmlFor={id} className="hud-label">
          Code
        </label>
        <input
          ref={input}
          id={id}
          value={code}
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(digits);
            check(digits);
          }}
          className="mt-2 w-full rounded-md border border-line bg-night px-3 py-2 text-center font-display text-2xl tracking-[0.5em] tabular-nums"
        />
      </div>
      <Button
        tone="primary"
        type="submit"
        className="w-full"
        disabled={code.length !== 6 || signIn.isPending}
      >
        {signIn.isPending ? "Checking…" : "Continue"}
      </Button>
      {signIn.isError && <ErrorNotice error={signIn.error} />}
      {sender.error && <ErrorNotice error={sender.error} />}
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <button
          type="button"
          onClick={resend}
          disabled={wait > 0 || sender.sending || sender.waiting}
          className="text-signal hover:underline disabled:cursor-not-allowed disabled:text-mute disabled:no-underline"
        >
          {wait > 0
            ? `Send a new code in ${wait}s`
            : sender.sending || sender.waiting
              ? sendLabel(sender)
              : "Send a new code"}
        </button>
        {onChangeEmail && (
          <button type="button" onClick={onChangeEmail} className="text-mute hover:text-ink">
            Use a different email
          </button>
        )}
      </div>
    </form>
  );
}

type Tone = "mute" | "alert" | "signal";

const TONE_CLASS: Record<Tone, string> = {
  mute: "text-mute",
  alert: "text-alert",
  signal: "text-signal",
};

interface HandleCheck {
  tone: Tone;
  message: string;
  /** Whether the form shouldn't go ahead with it. */
  blocks: boolean;
}

/**
 * What to say under the handle field as it's typed. `own` is the player's handle already, which
 * they can keep.
 */
function useHandleCheck(handle: string, own?: string | null): HandleCheck {
  const settled = useDebouncedValue(handle, 400);
  const problem = handle ? handleProblem(handle) : null;
  const isOwn = (value: string) => Boolean(own) && value.toLowerCase() === own?.toLowerCase();
  const mine = isOwn(handle);
  // Asks about the handle once typing pauses, and never about the player's own.
  const availability = useHandleAvailability(problem === null && !isOwn(settled) ? settled : "");

  if (!handle) {
    return {
      tone: "mute",
      message: `${HANDLE_MIN} to ${HANDLE_MAX} letters, numbers and underscores.`,
      blocks: true,
    };
  }
  if (problem) return { tone: "alert", message: problem, blocks: true };
  if (mine) return { tone: "mute", message: "That's your handle now.", blocks: false };
  if (settled !== handle || availability.isLoading) {
    return { tone: "mute", message: "Checking…", blocks: false };
  }
  if (availability.data === false) {
    return { tone: "alert", message: "That handle is taken. Try another.", blocks: true };
  }
  if (availability.data === true) {
    return { tone: "signal", message: `@${handle} is free.`, blocks: false };
  }
  // It couldn't be checked: the server makes sure it's free when the account is saved.
  return { tone: "mute", message: "", blocks: false };
}

function NameFields({
  name,
  onName,
  nameProblem,
  handle,
  onHandle,
  handleCheck,
}: {
  name: string;
  onName: (name: string) => void;
  nameProblem: string | null;
  handle: string;
  onHandle: (handle: string) => void;
  handleCheck: HandleCheck;
}) {
  const nameId = useId();
  const nameNoteId = useId();
  const handleId = useId();
  const handleNoteId = useId();
  return (
    <>
      <div>
        <label htmlFor={nameId} className="hud-label">
          Display name
        </label>
        <input
          id={nameId}
          value={name}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="nickname"
          onChange={(event) => onName(event.target.value)}
          aria-invalid={nameProblem !== null}
          aria-describedby={nameNoteId}
          className={INPUT_CLASS}
        />
        <p id={nameNoteId} className={`mt-1.5 text-xs ${nameProblem ? "text-alert" : "text-mute"}`}>
          {nameProblem ?? "What the app greets you by."}
        </p>
      </div>
      <div>
        <label htmlFor={handleId} className="hud-label">
          Handle
        </label>
        <div className="relative mt-2">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-mute"
          >
            @
          </span>
          <input
            id={handleId}
            value={handle}
            maxLength={HANDLE_MAX}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(event) => onHandle(event.target.value.replace(/^@/, ""))}
            aria-invalid={handleCheck.tone === "alert"}
            aria-describedby={handleNoteId}
            className="w-full rounded-md border border-line bg-night py-2 pr-3 pl-7 aria-[invalid=true]:border-alert"
          />
        </div>
        <p
          id={handleNoteId}
          aria-live="polite"
          className={`mt-1.5 min-h-4 text-xs ${TONE_CLASS[handleCheck.tone]}`}
        >
          {handleCheck.message}
        </p>
      </div>
    </>
  );
}

/**
 * Asks an account with no display name for one, and lets it change the handle it was given. On
 * every page until it's done: accounts made from the Sign in tab start without a name.
 */
export function NamePrompt({ user }: { user: SessionUser }) {
  const update = useUpdateNames();
  const [name, setName] = useState("");
  const [handle, setHandle] = useState(user.displayUsername ?? "");
  const [tried, setTried] = useState(false);
  const handleCheck = useHandleCheck(handle, user.username);
  const nameProblem = displayNameProblem(name);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (nameProblem || handleCheck.blocks) return;
    update.mutate({
      name: tidyDisplayName(name),
      ...(handle !== user.displayUsername ? { handle } : {}),
    });
  };

  return (
    <section
      aria-labelledby="name-prompt-title"
      className="hud-panel mb-6 border-signal/30 p-5 sm:p-6"
    >
      <p className="hud-label text-signal">Account created</p>
      <h2 id="name-prompt-title" className="mt-1 font-display text-2xl font-bold">
        What should we call you?
      </h2>
      <p className="mt-1 text-sm text-mute">
        Pick a display name, and keep or change the handle you were given.
      </p>
      <form noValidate onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
        <NameFields
          name={name}
          onName={setName}
          nameProblem={tried ? nameProblem : null}
          handle={handle}
          onHandle={setHandle}
          handleCheck={handleCheck}
        />
        <div className="space-y-3 sm:col-span-2">
          <Button tone="primary" type="submit" disabled={update.isPending}>
            {update.isPending ? "Saving…" : "Save"}
          </Button>
          {update.isError && <ErrorNotice error={update.error} />}
        </div>
      </form>
    </section>
  );
}
