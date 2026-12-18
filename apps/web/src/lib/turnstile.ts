import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Cloudflare Turnstile, the bot check before a sign-in code is emailed, so nobody can use the form
 * to flood inboxes. Its script loads only when an email form opens, and the check stays invisible
 * unless Cloudflare wants someone to tick a box.
 */

interface TurnstileOptions {
  sitekey: string;
  theme?: "auto" | "light" | "dark";
  appearance?: "always" | "execute" | "interaction-only";
  size?: "normal" | "flexible" | "compact";
  "response-field"?: boolean;
  retry?: "auto" | "never";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "before-interactive-callback"?: () => void;
  "after-interactive-callback"?: () => void;
  "error-callback"?: (code: string) => boolean | void;
}

interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileOptions): string | undefined;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let loading: Promise<TurnstileApi> | null = null;

/** Loads Turnstile's script once, however many forms ask for it. */
function loadTurnstile(): Promise<TurnstileApi> {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error("Turnstile didn't start"));
    };
    script.onerror = () => {
      // Lets the next form try again, as after a dropped connection.
      loading = null;
      script.remove();
      reject(new Error("Turnstile didn't load"));
    };
    document.head.append(script);
  });
  return loading;
}

/**
 * The bot check for a form, when the server asks for one (`siteKey`). Pass `attach` as the `ref` of
 * an empty element where the check can show if it needs a tick, and `asking` says when it does.
 * Each token works once: `renew` after using it gets the next.
 */
export function useTurnstile(siteKey: string | null) {
  const [container, attach] = useState<HTMLElement | null>(null);
  const widget = useRef<string | undefined>(undefined);
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!siteKey || !container) return;
    let gone = false;
    loadTurnstile().then(
      (turnstile) => {
        if (gone) return;
        widget.current = turnstile.render(container, {
          sitekey: siteKey,
          theme: "dark",
          appearance: "interaction-only",
          size: "flexible",
          "response-field": false,
          retry: "auto",
          callback: (value) => {
            setToken(value);
            setFailed(false);
            setAsking(false);
          },
          "expired-callback": () => setToken(null),
          "before-interactive-callback": () => setAsking(true),
          "after-interactive-callback": () => setAsking(false),
          "error-callback": () => {
            setToken(null);
            setFailed(true);
            setAsking(false);
            // Handled: the form explains it, and Turnstile tries again by itself.
            return true;
          },
        });
      },
      () => {
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = undefined;
    };
  }, [siteKey, container]);

  const renew = useCallback(() => {
    setToken(null);
    if (widget.current) window.turnstile?.reset(widget.current);
  }, []);

  return { attach, needed: siteKey !== null, token, failed, asking, renew };
}
