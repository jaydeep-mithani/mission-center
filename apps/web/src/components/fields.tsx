import { GAME_FORMAT_LABELS, GAME_FORMATS, type GameFormat } from "@mission-complete/core";
import { useId } from "react";
import { IconStar } from "./icons";

/** A big percentage with a slider and quick-step buttons, so progress takes one tap. */
export function ProgressField({
  value,
  onChange,
  steps = [5, 10, 25],
  min = 0,
  locked = false,
  hint,
}: {
  value: number;
  onChange: (value: number) => void;
  steps?: number[];
  /** The least it can go, like a finished game's threshold. The slider stops there. */
  min?: number;
  /** For platinum, which is always 100%. */
  locked?: boolean;
  /** A line under the slider that explains its limits. */
  hint?: string | null;
}) {
  const id = useId();
  const hintId = useId();
  const full = locked || value >= 100;
  return (
    <div>
      <div className="flex items-end justify-between">
        <label htmlFor={id} className="hud-label">
          Progress
        </label>
        <output htmlFor={id} className="font-display text-4xl font-bold text-signal tabular-nums">
          {value}%
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        disabled={locked}
        aria-describedby={hint ? hintId : undefined}
        onChange={(event) => onChange(Math.max(min, Number(event.target.value)))}
        className="mt-2 h-2 w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {steps.map((step) => (
          <button
            key={step}
            type="button"
            disabled={full}
            onClick={() => onChange(Math.min(100, value + step))}
            className="rounded-md border border-line px-3 py-1.5 font-display text-sm font-semibold text-signal hover:border-signal/60 disabled:opacity-40"
          >
            +{step}%
          </button>
        ))}
        <button
          type="button"
          disabled={full}
          onClick={() => onChange(100)}
          className="rounded-md border border-xp/40 px-3 py-1.5 font-display text-sm font-semibold text-xp hover:bg-xp/10 disabled:opacity-40"
        >
          100%
        </button>
      </div>
      {hint && (
        <p id={hintId} className="mt-2 text-xs text-mute">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Stars a game for the Hall of Fame. */
export function FavouriteField({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={value}
      onClick={() => onChange(!value)}
      className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm ${
        value ? "border-xp/60 bg-xp/10 text-xp" : "border-line text-mute hover:text-ink"
      }`}
    >
      <IconStar filled={value} />
      Hall of Fame
    </button>
  );
}

export function FormatField({
  value,
  onChange,
}: {
  value: GameFormat | null;
  onChange: (value: GameFormat | null) => void;
}) {
  return (
    <fieldset>
      <legend className="hud-label mb-2">Format</legend>
      <div className="flex flex-wrap gap-2">
        {GAME_FORMATS.map((format) => (
          <button
            key={format}
            type="button"
            aria-pressed={value === format}
            onClick={() => onChange(value === format ? null : format)}
            className={`rounded-md border px-3 py-1.5 text-sm ${
              value === format
                ? "border-signal bg-signal/10 text-ink"
                : "border-line text-mute hover:text-ink"
            }`}
          >
            {GAME_FORMAT_LABELS[format]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function RatingField({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <fieldset>
      <legend className="hud-label mb-2">Rating</legend>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((stars) => (
          <button
            key={stars}
            type="button"
            aria-label={`${stars} out of 5`}
            aria-pressed={value === stars}
            onClick={() => onChange(value === stars ? null : stars)}
            className={`rounded p-1 ${value !== null && stars <= value ? "text-xp" : "text-line hover:text-mute"}`}
          >
            <IconStar filled={value !== null && stars <= value} width={24} height={24} />
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Whether a game never ends, as a small switch for beside the statuses it changes: endless
 * games can't be accomplished or platinum, and pay ribbons for hours instead. Most players never
 * need it, since the catalog guesses, so it stays small.
 */
export function EndlessToggle({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const hintId = useId();
  const hint =
    "Endless games, like Fortnite or Valorant, have no campaign to finish. Log hours to earn service ribbons instead.";
  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-describedby={hintId}
        title={hint}
        onClick={() => onChange(!value)}
        className={`inline-flex items-center gap-2 rounded-full border py-0.5 pr-1 pl-2.5 text-xs transition-colors ${
          value
            ? "border-xp/50 bg-xp/10 text-xp"
            : "border-line text-mute hover:border-signal/50 hover:text-ink"
        }`}
      >
        <span>
          <span aria-hidden="true">∞ </span>Endless
        </span>
        <span
          aria-hidden="true"
          className={`relative h-4 w-7 rounded-full transition-colors ${value ? "bg-xp/80" : "bg-raised ring-1 ring-line ring-inset"}`}
        >
          <span
            className={`absolute top-0.5 left-0.5 size-3 rounded-full bg-ink shadow transition-transform ${
              value ? "translate-x-3" : ""
            }`}
          />
        </span>
      </button>
      <span id={hintId} className="sr-only">
        {hint}
      </span>
    </>
  );
}
