import { GAME_FORMAT_LABELS, GAME_FORMATS, type GameFormat } from "@mission-complete/core";
import { useId } from "react";
import { IconStar } from "./icons";

/** A big percentage with a slider and quick-step buttons, so progress takes one tap. */
export function ProgressField({
  value,
  onChange,
  steps = [5, 10, 25],
}: {
  value: number;
  onChange: (value: number) => void;
  steps?: number[];
}) {
  const id = useId();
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
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-2 h-2 w-full cursor-pointer"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {steps.map((step) => (
          <button
            key={step}
            type="button"
            disabled={value >= 100}
            onClick={() => onChange(Math.min(100, value + step))}
            className="rounded-md border border-line px-3 py-1.5 font-display text-sm font-semibold text-signal hover:border-signal/60 disabled:opacity-40"
          >
            +{step}%
          </button>
        ))}
        <button
          type="button"
          disabled={value >= 100}
          onClick={() => onChange(100)}
          className="rounded-md border border-xp/40 px-3 py-1.5 font-display text-sm font-semibold text-xp hover:bg-xp/10 disabled:opacity-40"
        >
          100%
        </button>
      </div>
    </div>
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
