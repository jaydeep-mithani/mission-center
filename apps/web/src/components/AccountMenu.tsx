import { useState } from "react";
import { ApiRequestError } from "../lib/api";
import { GUEST_SIGN_IN_NOTE, type SessionUser } from "../lib/auth";
import {
  useDeleteAccount,
  useHealth,
  useLinkedProviders,
  useSession,
  useSignOut,
} from "../lib/queries";
import { IconClose, IconUser } from "./icons";
import { Sheet } from "./Sheet";
import { ProviderButtons, StartOptions } from "./SignIn";
import { Button, ErrorNotice } from "./ui";

/** The header's account button: sign in, or see the account in use. */
export function AccountButton() {
  const session = useSession();
  const [open, setOpen] = useState(false);
  if (session.isPending || session.isError) return null;

  const user = session.data?.user ?? null;
  const label = !user ? "Sign in" : user.isAnonymous ? "Guest" : user.name;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={user ? `Account: ${label}` : "Sign in"}
        className="flex h-10 max-w-40 items-center gap-2 rounded-md border border-line px-2 text-mute hover:border-signal/50 hover:text-ink"
      >
        <Avatar user={user} />
        <span className="hidden truncate font-display text-xs tracking-wider uppercase sm:inline">
          {label}
        </span>
      </button>
      {open && (
        <Sheet label="Account" onClose={() => setOpen(false)}>
          <AccountPanel user={user} onClose={() => setOpen(false)} />
        </Sheet>
      )}
    </>
  );
}

function Avatar({ user }: { user: SessionUser | null }) {
  if (!user || user.isAnonymous) return <IconUser width={22} height={22} />;
  if (user.image) {
    return (
      <img
        src={user.image}
        alt=""
        referrerPolicy="no-referrer"
        className="h-7 w-7 shrink-0 rounded-full object-cover"
      />
    );
  }
  return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-signal/15 font-display text-sm font-bold text-signal">
      {user.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function AccountPanel({ user, onClose }: { user: SessionUser | null; onClose: () => void }) {
  const health = useHealth();
  const guest = Boolean(user?.isAnonymous);
  const canSignIn = (health.data?.signIn.length ?? 0) > 0;
  return (
    <div>
      <header className="flex items-start justify-between gap-4 border-b border-line p-5">
        <div className="min-w-0">
          <p className="hud-label text-signal">
            {!user ? "Get started" : guest ? "Not signed in" : "Signed in"}
          </p>
          <h2 className="truncate font-display text-2xl font-bold">
            {!user ? "Join the mission" : guest ? "Guest" : user.name}
          </h2>
          {user && !guest && <p className="truncate text-sm text-mute">{user.email}</p>}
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
      <div className="space-y-5 p-5">
        {!user ? (
          <StartOptions onStarted={onClose} />
        ) : guest ? (
          <>
            <p className="text-sm text-mute">
              {canSignIn ? GUEST_SIGN_IN_NOTE : "Your progress is saved in this browser."}
            </p>
            <ProviderButtons />
            <DeleteZone guest onDone={onClose} />
          </>
        ) : (
          <>
            <SignOutButton onDone={onClose} />
            <DeleteZone guest={false} onDone={onClose} />
          </>
        )}
      </div>
    </div>
  );
}

function SignOutButton({ onDone }: { onDone: () => void }) {
  const signOut = useSignOut();
  return (
    <div className="space-y-3">
      <Button
        className="w-full"
        disabled={signOut.isPending}
        onClick={() => signOut.mutate(undefined, { onSuccess: onDone })}
      >
        {signOut.isPending ? "Signing out…" : "Sign out"}
      </Button>
      {signOut.isError && <ErrorNotice error={signOut.error} />}
    </div>
  );
}

/** Deleting asks twice. A guest "starts over"; an account is deleted. */
function DeleteZone({ guest, onDone }: { guest: boolean; onDone: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const remove = useDeleteAccount();
  // Deleting an account needs a recent sign-in. Signing in again makes one.
  const needsSignIn =
    remove.error instanceof ApiRequestError && remove.error.code === "SESSION_EXPIRED";
  const linked = useLinkedProviders({ enabled: needsSignIn });

  if (!confirming) {
    return (
      <Button tone="danger" className="w-full" onClick={() => setConfirming(true)}>
        {guest ? "Start over" : "Delete account"}
      </Button>
    );
  }
  return (
    <div className="space-y-3 rounded-md border border-alert/40 bg-alert/5 p-4">
      <p className="text-sm">
        {guest
          ? "This deletes the guest and everything it has logged. It can't be undone."
          : "This deletes your account and everything you've logged, on every device. It can't be undone."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          tone="danger"
          disabled={remove.isPending}
          onClick={() => remove.mutate({ guest }, { onSuccess: onDone })}
        >
          {remove.isPending ? "Deleting…" : guest ? "Delete and start over" : "Delete my account"}
        </Button>
        <Button onClick={() => setConfirming(false)}>Keep it</Button>
      </div>
      {needsSignIn ? (
        <>
          <p className="text-sm text-alert">
            For your safety, sign in again first. Then you can delete your account.
          </p>
          {/* Only this account's own sign-in methods: another could sign in to another account. */}
          {linked.data && <ProviderButtons only={linked.data} />}
        </>
      ) : (
        remove.isError && <ErrorNotice error={remove.error} />
      )}
    </div>
  );
}
