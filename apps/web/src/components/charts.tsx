import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * The Records dashboard's charts, built from plain HTML. They follow one set of rules: a single
 * hue for single-series marks (--color-chart), thin bars with a 4px rounded end, hairline grids,
 * values in text colours, a tooltip on hover and on keyboard focus, and a table view of every
 * chart's numbers.
 */

/** A chart's numbers as a table: the same data, readable without the chart. */
export interface ChartTable {
  columns: string[];
  rows: (string | number)[][];
}

export function ChartCard({
  title,
  subtitle,
  table,
  className = "",
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  table: ChartTable;
  className?: string;
  children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  const titleId = useId();
  return (
    <figure aria-labelledby={titleId} className={`hud-panel flex flex-col p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="hud-label flex items-center gap-2">
            <span aria-hidden="true" className="h-px w-4 bg-signal" />
            {title}
          </h2>
          {subtitle && <p className="mt-1 text-sm text-mute">{subtitle}</p>}
        </div>
        <button
          type="button"
          aria-pressed={asTable}
          onClick={() => setAsTable(!asTable)}
          className="shrink-0 rounded-md border border-line px-2 py-1 text-xs text-mute hover:border-signal/50 hover:text-ink"
        >
          {asTable ? "Show chart" : "Show table"}
        </button>
      </div>
      {asTable ? <DataTable caption={title} table={table} /> : children}
    </figure>
  );
}

function DataTable({ caption, table }: { caption: string; table: ChartTable }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {table.columns.map((column, index) => (
              <th
                key={column}
                scope="col"
                className={`border-b border-line py-1.5 font-normal text-mute ${index === 0 ? "text-left" : "text-right"}`}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={String(row[0])} className="border-b border-line/50">
              {row.map((cell, index) =>
                index === 0 ? (
                  <th key={index} scope="row" className="py-1.5 pr-3 text-left font-normal">
                    {cell}
                  </th>
                ) : (
                  <td key={index} className="py-1.5 pl-3 text-right tabular-nums">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * One tab stop per chart: arrow keys move between its marks, and the focused mark shows the same
 * tooltip a pointer would.
 */
function useMarkFocus(count: number, axis: "x" | "y") {
  const [active, setActive] = useState<number | null>(null);
  const [back, forward] = axis === "x" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
  const onKeyDown = (event: KeyboardEvent) => {
    if (count === 0) return;
    const moves: Record<string, (index: number | null) => number> = {
      [back]: (index) => Math.max(0, (index ?? 0) - 1),
      [forward]: (index) => Math.min(count - 1, (index ?? -1) + 1),
      Home: () => 0,
      End: () => count - 1,
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setActive(move);
  };
  return {
    active,
    setActive,
    focusProps: {
      tabIndex: 0,
      onKeyDown,
      // Time runs left to right, so a time chart starts at its latest mark.
      onFocus: () => setActive((index) => index ?? (axis === "x" ? count - 1 : 0)),
      onBlur: () => setActive(null),
    },
  };
}

/** Values lead, names follow. It opens toward the side with room. */
function Tooltip({
  value,
  name,
  detail,
  align = "start",
}: {
  value: string;
  name: string;
  detail?: string;
  align?: "start" | "end";
}) {
  return (
    <span
      role="presentation"
      className={`pointer-events-none absolute bottom-full z-10 mb-2 w-max max-w-56 rounded-md border border-line bg-night px-3 py-2 text-left shadow-lg ${
        align === "end" ? "right-0" : "left-0"
      }`}
    >
      <span className="block text-sm font-semibold text-ink">{value}</span>
      <span className="block text-xs text-mute">{name}</span>
      {detail && <span className="mt-0.5 block text-xs text-mute">{detail}</span>}
    </span>
  );
}

/** What the focused mark says, for screen readers. */
function Announcer({ text }: { text: string | null }) {
  return (
    <span aria-live="polite" className="sr-only">
      {text ?? ""}
    </span>
  );
}

export interface BarRow {
  key: string;
  /** Shown beside the bar: plain text, or something richer like a status pill. */
  label: ReactNode;
  /** The label as words, for tooltips and screen readers. */
  name: string;
  value: number;
  /** The value as shown. */
  display: string;
  detail?: string;
}

/**
 * Horizontal bars, one per row. Ranked bars print the value at the bar's tip; with `outOf`, each
 * bar sits on a track standing for the whole, and the figures line up at the end.
 */
export function BarList({
  label,
  rows,
  outOf,
}: {
  label: string;
  rows: BarRow[];
  /** The whole each bar is part of. Without it, bars scale to the biggest. */
  outOf?: number;
}) {
  const scale = outOf ?? Math.max(1, ...rows.map((row) => row.value));
  const { active, setActive, focusProps } = useMarkFocus(rows.length, "y");
  const focused = active === null ? undefined : rows[active];
  return (
    <div
      {...focusProps}
      role="group"
      aria-label={`${label}. Use the arrow keys to read each bar.`}
      className="rounded-md outline-offset-4"
    >
      <ul className="space-y-3">
        {rows.map((row, index) => {
          const share = Math.min(100, (row.value / scale) * 100);
          return (
            <li
              key={row.key}
              onPointerEnter={() => setActive(index)}
              onPointerLeave={() => setActive(null)}
              className="grid grid-cols-[minmax(0,7rem)_1fr] items-center gap-3 sm:grid-cols-[minmax(0,8.5rem)_1fr]"
            >
              <span
                title={typeof row.label === "string" ? row.label : undefined}
                className="min-w-0 truncate text-sm"
              >
                {row.label}
              </span>
              <span className="relative flex h-5 items-center">
                {outOf === undefined ? (
                  // Ranked: the value rides at the tip, so the bar leaves room for it.
                  <span className="relative h-2.5 w-[calc(100%-3.75rem)]">
                    <Bar share={share} lifted={active === index} />
                    <span
                      className="absolute top-1/2 ml-2 -translate-y-1/2 text-sm whitespace-nowrap tabular-nums"
                      style={{ left: `${share}%` }}
                    >
                      {row.display}
                    </span>
                  </span>
                ) : (
                  <>
                    <span className="relative h-2.5 flex-1 rounded-full bg-chart-track">
                      <Bar share={share} lifted={active === index} rounded />
                    </span>
                    <span className="w-10 shrink-0 text-right text-sm tabular-nums">
                      {row.display}
                    </span>
                  </>
                )}
                {active === index && (
                  <span
                    className="absolute top-0"
                    style={{ left: `max(0px, min(${share}%, calc(100% - 14rem)))` }}
                  >
                    <Tooltip value={row.display} name={row.name} detail={row.detail} />
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <Announcer text={focused ? `${focused.name}: ${focused.display}` : null} />
    </div>
  );
}

function Bar({
  share,
  lifted,
  rounded = false,
}: {
  share: number;
  lifted: boolean;
  /** On a track, both ends are round. Otherwise only the data end is. */
  rounded?: boolean;
}) {
  if (share <= 0) return null;
  return (
    <span
      className={`absolute inset-y-0 left-0 bg-chart transition-[filter] ${
        rounded ? "rounded-full" : "rounded-r-[4px]"
      } ${lifted ? "brightness-125" : ""}`}
      style={{ width: `${share}%` }}
    />
  );
}

/** Round tick values for an axis that reaches `max`: 0, 50, 100, 150… */
export function niceTicks(max: number, target = 4): number[] {
  if (max <= 0) return [0];
  const rough = max / target;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 5, 10].find((factor) => factor * magnitude >= rough) ?? 10) * magnitude;
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step);
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("en");
const tick = (value: number, top: number) =>
  top >= 10_000 ? compact.format(value) : whole.format(value);

export interface Column {
  key: string;
  /** Under the column, when there's room. */
  short: string;
  /** In full, for tooltips and screen readers. */
  name: string;
  value: number;
  display: string;
  detail?: string;
  /** Whether to print `short` under it. */
  labelled: boolean;
}

/** Columns over time, oldest first, on one axis with hairline gridlines. */
export function ColumnChart({ label, columns }: { label: string; columns: Column[] }) {
  const ticks = niceTicks(Math.max(0, ...columns.map((column) => column.value)));
  const top = ticks.at(-1) || 1;
  const { active, setActive, focusProps } = useMarkFocus(columns.length, "x");
  const focused = active === null ? undefined : columns[active];
  return (
    <div
      {...focusProps}
      role="group"
      aria-label={`${label}. Use the arrow keys to read each column.`}
      className="rounded-md outline-offset-4"
    >
      <div className="flex gap-2">
        {/* Ticks, aligned to the gridlines. */}
        <div aria-hidden="true" className="relative h-44 w-9 shrink-0">
          {ticks.map((value) => (
            <span
              key={value}
              className="absolute right-0 translate-y-1/2 text-[0.7rem] text-mute tabular-nums"
              style={{ bottom: `${(value / top) * 100}%` }}
            >
              {tick(value, top)}
            </span>
          ))}
        </div>
        <div className="relative h-44 flex-1">
          {ticks.map((value) => (
            <span
              key={value}
              aria-hidden="true"
              className={`absolute inset-x-0 h-px ${value === 0 ? "bg-line" : "bg-chart-grid"}`}
              style={{ bottom: `${(value / top) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex items-end">
            {columns.map((column, index) => (
              <div
                key={column.key}
                onPointerEnter={() => setActive(index)}
                onPointerLeave={() => setActive(null)}
                className="relative flex h-full flex-1 items-end justify-center px-0.5"
              >
                {column.value > 0 && (
                  <span
                    className={`block w-full max-w-6 rounded-t-[4px] bg-chart transition-[filter] ${
                      active === index ? "brightness-125" : ""
                    }`}
                    style={{ height: `${(column.value / top) * 100}%` }}
                  />
                )}
                {active === index && (
                  <span
                    className="absolute left-1/2"
                    style={{ bottom: `${Math.max(8, (column.value / top) * 100)}%` }}
                  >
                    <Tooltip
                      value={column.display}
                      name={column.name}
                      detail={column.detail}
                      align={index >= columns.length / 2 ? "end" : "start"}
                    />
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="mt-1.5 ml-11 flex">
        {columns.map((column) => (
          <span
            key={column.key}
            className="flex-1 text-center text-[0.7rem] whitespace-nowrap text-mute"
          >
            {column.labelled ? column.short : ""}
          </span>
        ))}
      </div>
      <Announcer
        text={
          focused
            ? [focused.name, focused.display, focused.detail].filter(Boolean).join(". ")
            : null
        }
      />
    </div>
  );
}

/** A headline number, with an optional line under it. */
export function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="hud-panel px-4 py-3">
      <p className="hud-label">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {note && <p className="mt-0.5 text-xs text-mute">{note}</p>}
    </div>
  );
}

/** One ratio against its whole. */
export function Meter({
  label,
  value,
  max,
  className = "",
}: {
  label: string;
  value: number;
  max: number;
  className?: string;
}) {
  const share = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={`relative h-2.5 rounded-full bg-chart-track ${className}`}
    >
      <Bar share={share} lifted={false} rounded />
    </div>
  );
}
