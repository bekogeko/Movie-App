import type { ReactNode } from "react"

/*
 * Small, dependency-free charts for /compare, rendered on the server as HTML
 * (columns) and SVG (lines). Every column shows a tooltip on hover/focus with
 * the exact numbers, so values never depend on reading bar heights.
 */

export type Tooltip = { title: string; lines: { label: string; value: string; color?: string }[] }

type Bucket = {
  label: string
  tooltip: Tooltip
}

/** Round `max` up to a readable axis top and return evenly spaced ticks from `min`. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const span = max - min
  if (span <= 0) return [min, min + 1]
  const raw = span / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw
  const top = Math.ceil(max / step) * step
  const bottom = Math.floor(min / step) * step
  const ticks: number[] = []
  for (let v = bottom; v <= top + step / 2; v += step) ticks.push(Number(v.toFixed(6)))
  return ticks
}

/** Show at most ~12 x-axis labels, keeping round years when the labels are years. */
function labelEvery(count: number): number {
  if (count <= 12) return 1
  const candidates = [2, 5, 10, 20, 25, 50]
  return candidates.find((c) => count / c <= 12) ?? Math.ceil(count / 12)
}

function ChartFrame({
  ticks,
  formatTick,
  buckets,
  children,
  overlay,
}: {
  ticks: number[]
  formatTick: (v: number) => string
  buckets: Bucket[]
  /** One element per bucket, drawn as the bucket's column. */
  children: (bucket: number) => ReactNode
  /** Drawn behind the columns, filling the plot area (e.g. an SVG line). */
  overlay?: ReactNode
}) {
  const min = ticks[0]
  const max = ticks[ticks.length - 1]
  const every = labelEvery(buckets.length)
  // When labels are years, label the round ones instead of every n-th.
  // Only while the columns are in time order; sorted by value they're not.
  const years = buckets.map((b) => (/^\d{4}/.test(b.label) ? Number.parseInt(b.label, 10) : Number.NaN))
  const numeric = years.every((y, i) => !Number.isNaN(y) && (i === 0 || y > years[i - 1]))
  const showLabel = (i: number) =>
    numeric && every > 1
      ? Number.parseInt(buckets[i].label, 10) % every === 0
      : i % every === 0

  return (
    <div className="mt-3 grid grid-cols-[3rem_1fr] gap-x-2">
      <div className="relative h-64">
        {ticks.map((t) => (
          <span
            key={t}
            className="absolute right-0 translate-y-1/2 text-[11px] tabular-nums text-zinc-500"
            style={{ bottom: `${((t - min) / (max - min)) * 100}%` }}
          >
            {formatTick(t)}
          </span>
        ))}
      </div>
      <div className="relative h-64 border-b border-black/[.15] dark:border-white/[.2]">
        {ticks.map((t) => (
          <div
            key={t}
            aria-hidden
            className="absolute inset-x-0 border-t border-dashed border-black/[.07] dark:border-white/[.09]"
            style={{ bottom: `${((t - min) / (max - min)) * 100}%` }}
          />
        ))}
        {overlay && <div className="pointer-events-none absolute inset-0">{overlay}</div>}
        <div className="absolute inset-0 flex items-end">
          {buckets.map((bucket, i) => (
            <div
              key={bucket.label}
              tabIndex={0}
              aria-label={`${bucket.tooltip.title}: ${bucket.tooltip.lines.map((l) => `${l.label} ${l.value}`).join(", ")}`}
              className="group/col relative flex h-full min-w-0 flex-1 items-end justify-center outline-none hover:bg-black/[.04] focus-visible:bg-black/[.06] dark:hover:bg-white/[.05]"
            >
              {/* Inner box so the gap between columns scales with the column, not the chart. */}
              <div className="flex h-full w-4/5 items-end justify-center gap-px">{children(i)}</div>
              <TooltipBox tooltip={bucket.tooltip} align={i < buckets.length / 3 ? "left" : i > (buckets.length * 2) / 3 ? "right" : "center"} />
            </div>
          ))}
        </div>
      </div>
      <div />
      <div className="relative flex h-5">
        {buckets.map((bucket, i) => (
          <div key={bucket.label} className="relative min-w-0 flex-1">
            {showLabel(i) && (
              <span className="absolute left-1/2 top-1 -translate-x-1/2 whitespace-nowrap text-[11px] tabular-nums text-zinc-500">
                {bucket.label}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function TooltipBox({ tooltip, align }: { tooltip: Tooltip; align: "left" | "center" | "right" }) {
  const position =
    align === "left" ? "left-0" : align === "right" ? "right-0" : "left-1/2 -translate-x-1/2"
  return (
    <div
      role="tooltip"
      className={`pointer-events-none absolute bottom-full z-20 mb-2 hidden min-w-40 rounded-lg bg-zinc-900 px-3 py-2 text-xs text-white shadow-lg group-hover/col:block group-focus-visible/col:block dark:bg-zinc-100 dark:text-zinc-900 ${position}`}
    >
      <p className="mb-1 font-semibold">{tooltip.title}</p>
      <ul className="flex flex-col gap-0.5">
        {tooltip.lines.map((line) => (
          <li key={line.label} className="flex items-center justify-between gap-4 whitespace-nowrap">
            <span className="inline-flex items-center gap-1.5">
              {line.color && <span aria-hidden className={`size-2 rounded-sm ${line.color}`} />}
              {line.label}
            </span>
            <span className="tabular-nums">{line.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Columns side by side in each bucket, one per series (group). */
export function GroupedColumnChart({
  buckets,
  series,
  formatTick,
}: {
  buckets: (Bucket & { values: number[] })[]
  /** One color class per series, in the same order as each bucket's values. */
  series: string[]
  formatTick: (v: number) => string
}) {
  const max = Math.max(0, ...buckets.flatMap((b) => b.values))
  const ticks = niceTicks(0, max || 1)
  const top = ticks[ticks.length - 1]
  return (
    <ChartFrame ticks={ticks} formatTick={formatTick} buckets={buckets}>
      {(i) =>
        buckets[i].values.map((v, s) => (
          <div
            key={s}
            className={`min-w-px flex-1 rounded-t-[2px] ${series[s]}`}
            style={{ height: `${(v / top) * 100}%`, maxWidth: "2.5rem" }}
          />
        ))
      }
    </ChartFrame>
  )
}

/** One stacked column per bucket; segments are drawn bottom-up in the given order. */
export function StackedColumnChart({
  buckets,
  colors,
  formatTick,
  max: fixedMax,
}: {
  buckets: (Bucket & { values: number[] })[]
  /** One color class per segment. */
  colors: string[]
  formatTick: (v: number) => string
  /** Fix the axis top (e.g. 1 for 100% stacks). */
  max?: number
}) {
  const max = fixedMax ?? Math.max(0, ...buckets.map((b) => b.values.reduce((a, v) => a + v, 0)))
  const ticks = fixedMax != null ? [0, 0.25, 0.5, 0.75, 1].map((t) => t * fixedMax) : niceTicks(0, max || 1)
  const top = ticks[ticks.length - 1]
  return (
    <ChartFrame ticks={ticks} formatTick={formatTick} buckets={buckets}>
      {(i) => (
        <div className="flex h-full w-full max-w-10 flex-col-reverse justify-start">
          {buckets[i].values.map((v, s) =>
            v > 0 ? (
              <div key={s} className={colors[s]} style={{ height: `${(v / top) * 100}%` }} />
            ) : null,
          )}
        </div>
      )}
    </ChartFrame>
  )
}

/** One line per series. Null values leave a gap. */
export function LineChart({
  buckets,
  series,
  formatTick,
}: {
  buckets: (Bucket & { values: (number | null)[] })[]
  /** One stroke color class per series. */
  series: string[]
  formatTick: (v: number) => string
}) {
  const all = buckets.flatMap((b) => b.values).filter((v): v is number => v != null)
  const ticks = all.length > 0 ? niceTicks(Math.min(...all), Math.max(...all)) : [0, 1]
  const min = ticks[0]
  const top = ticks[ticks.length - 1]
  const n = buckets.length
  const y = (v: number) => 100 - ((v - min) / (top - min)) * 100

  // Split each series into runs of consecutive non-null points.
  const paths = series.map((_, s) => {
    const runs: string[] = []
    let current: string[] = []
    buckets.forEach((b, i) => {
      const v = b.values[s]
      if (v == null) {
        if (current.length) runs.push(current.join(" "))
        current = []
      } else {
        current.push(`${i + 0.5},${y(v)}`)
      }
    })
    if (current.length) runs.push(current.join(" "))
    return runs
  })

  const overlay = (
    <svg viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" className="h-full w-full overflow-visible">
      {paths.map((runs, s) =>
        runs.map((points, r) =>
          points.includes(" ") ? (
            <polyline
              key={`${s}-${r}`}
              points={points}
              fill="none"
              strokeWidth={2.25}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className={series[s]}
            />
          ) : (
            // A lone point: draw a short tick so it isn't invisible.
            <polyline
              key={`${s}-${r}`}
              points={`${Number(points.split(",")[0]) - 0.2},${points.split(",")[1]} ${Number(points.split(",")[0]) + 0.2},${points.split(",")[1]}`}
              fill="none"
              strokeWidth={4}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className={series[s]}
            />
          ),
        ),
      )}
    </svg>
  )

  return (
    <ChartFrame ticks={ticks} formatTick={formatTick} buckets={buckets} overlay={overlay}>
      {() => null}
    </ChartFrame>
  )
}

export function Legend({ items }: { items: { label: ReactNode; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
      {items.map((item, i) => (
        <li key={i} className="inline-flex items-center gap-1.5">
          <span aria-hidden className={`size-2.5 rounded-sm ${item.color}`} />
          {item.label}
        </li>
      ))}
    </ul>
  )
}
