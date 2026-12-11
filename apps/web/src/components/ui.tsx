import type { ButtonHTMLAttributes, ReactNode } from "react";

type Tone = "primary" | "xp" | "ghost" | "danger";

const TONES: Record<Tone, string> = {
  primary: "bg-signal font-semibold text-night hover:bg-signal/85",
  xp: "bg-xp font-semibold text-night hover:bg-xp/85",
  ghost: "border border-line text-ink hover:border-signal/60 hover:text-signal",
  danger: "border border-alert/50 text-alert hover:bg-alert/10",
};

export function Button({
  tone = "ghost",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 py-2 font-display text-sm tracking-wider uppercase transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${TONES[tone]} ${className}`}
    />
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`hud-panel p-5 ${className}`}>{children}</section>;
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="hud-label flex items-center gap-2">
        <span aria-hidden="true" className="h-px w-4 bg-signal" />
        {children}
      </h2>
      {aside}
    </div>
  );
}

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

/** A row of toggle buttons where exactly one is chosen. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  columns = "grid-cols-2 sm:grid-cols-4",
}: {
  label: string;
  value: T;
  options: ChoiceOption<T>[];
  onChange: (value: T) => void;
  columns?: string;
}) {
  return (
    <fieldset>
      <legend className="hud-label mb-2">{label}</legend>
      <div className={`grid gap-2 ${columns}`}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={`flex flex-col items-start rounded-md border px-3 py-2 text-left transition-colors ${
                selected
                  ? "border-signal bg-signal/10 text-ink"
                  : "border-line text-mute hover:border-signal/50 hover:text-ink"
              }`}
            >
              <span className="font-display text-sm font-semibold tracking-wide uppercase">
                {option.label}
              </span>
              {option.hint && <span className="text-xs text-mute">{option.hint}</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-line px-6 py-10 text-center">
      <p className="font-display text-lg font-semibold">{title}</p>
      {children && <div className="max-w-md text-sm text-mute">{children}</div>}
      {action}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-md bg-white/5 ${className}`} />;
}

export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-alert/40 bg-alert/5 px-4 py-3 text-sm"
    >
      <span>{message}</span>
      {onRetry && (
        <Button tone="danger" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
