import { Link } from "@tanstack/react-router";

export function NotFoundPage() {
  return (
    <div className="hud-panel mx-auto mt-10 max-w-md p-8 text-center">
      <p className="hud-label text-alert">Signal lost</p>
      <h1 className="mt-2 font-display text-2xl font-bold">There's nothing at these coordinates</h1>
      <Link
        to="/"
        className="mt-6 inline-block rounded-md bg-signal px-4 py-2 font-display font-semibold tracking-wider text-night uppercase"
      >
        Back to HQ
      </Link>
    </div>
  );
}
