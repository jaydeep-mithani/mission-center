import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";

/** Shown in place of a page that crashed. The rest of the app keeps working. */
export function ErrorPage({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div role="alert" className="hud-panel mx-auto mt-10 max-w-md p-8 text-center">
      <p className="hud-label text-alert">Systems fault</p>
      <h1 className="mt-2 font-display text-2xl font-bold">This screen hit a problem</h1>
      <p className="mt-3 text-sm text-mute">
        Your missions and XP are safe. Try again, or reload the page if it keeps happening.
      </p>
      <button
        type="button"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
        className="mt-6 rounded-md bg-signal px-4 py-2 font-display font-semibold tracking-wider text-night uppercase hover:bg-signal/85"
      >
        Try again
      </button>
    </div>
  );
}
