import Link from "next/link"
import type { ReactNode } from "react"

import {
  GroupedColumnChart,
  Legend,
  LineChart,
  StackedColumnChart,
  type Tooltip,
} from "@/components/compare/charts"
import { GENRE_COLORS, GROUP_COLORS, GROUP_LETTERS, OTHER_COLOR } from "@/components/compare/colors"
import {
  activeSort,
  compareHref,
  groupLabel,
  periodLabel,
  periodSize,
  periodStart,
  sortHref,
  VIEWS,
  type CompareState,
  type Period,
  type SortDir,
  type SortKey,
  type View,
} from "@/lib/compare"
import {
  getGroupProfile,
  getGroupSummary,
  type GroupProfile,
  type GroupSummary,
} from "@/lib/data/compare"
import { displayTitle, formatCount, formatShare } from "@/lib/format"

const muted = "text-zinc-600 dark:text-zinc-400"
const card = "rounded-xl border border-black/[.08] dark:border-white/[.145]"

/** Periods with fewer IMDb-rated movies than this get no average (too noisy). */
const MIN_RATED_FOR_AVERAGE = 3
/** Genres with their own color in stacked charts; the rest are "Other". */
const STACKED_GENRES = GENRE_COLORS.length

type Data = {
  state: CompareState
  labels: string[]
  summaries: GroupSummary[]
  profiles: GroupProfile[]
}

export async function CompareResults({ state }: { state: CompareState }) {
  const [summaries, profiles] = await Promise.all([
    Promise.all(state.groups.map((group) => getGroupSummary(group))),
    Promise.all(state.groups.map((group) => getGroupProfile(group))),
  ])
  const data: Data = { state, labels: state.groups.map(groupLabel), summaries, profiles }

  return (
    <div className="flex flex-col gap-8">
      <GroupCards data={data} />
      <ChartPanel data={data} />
      <SummaryTable data={data} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Group cards: the headline numbers, one card per group
// ---------------------------------------------------------------------------

function GroupCards({ data }: { data: Data }) {
  const { labels, summaries } = data
  return (
    <div className={`grid gap-3 ${summaries.length > 2 ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-2"}`}>
      {summaries.map((s, i) => (
        <div key={i} className={`${card} min-w-0 border-t-4 p-4 ${GROUP_COLORS[i].border}`}>
          <GroupTag index={i} label={labels[i]} />
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{formatCount(s.movies)}</p>
          <p className={`text-xs ${muted}`}>movies</p>
          <dl className="mt-3 grid grid-cols-3 gap-3 text-sm tabular-nums">
            <Stat label="IMDb" title="Average IMDb rating" value={s.imdb?.toFixed(1)} />
            <Stat label="Users" title="Average community rating (0.5–5 stars)" value={s.community != null ? `${s.community.toFixed(2)}★` : undefined} />
            <Stat label="Runtime" title="Average runtime" value={s.runtime != null ? `${Math.round(s.runtime)}m` : undefined} />
          </dl>
        </div>
      ))}
    </div>
  )
}

function Stat({ label, title, value }: { label: string; title: string; value: string | undefined }) {
  return (
    <div className="min-w-0" title={title}>
      <dt className="truncate text-xs text-zinc-500">{label}</dt>
      <dd className="truncate font-medium">{value ?? "—"}</dd>
    </div>
  )
}

function GroupTag({ index, label }: { index: number; label: string }) {
  return (
    // A block-level flex, so the label can truncate inside whatever holds it.
    <span className="flex min-w-0 max-w-full items-center gap-2 text-sm font-semibold">
      <span
        aria-hidden
        className={`inline-flex size-5 shrink-0 items-center justify-center rounded text-[11px] font-bold text-white ${GROUP_COLORS[index].bar}`}
      >
        {GROUP_LETTERS[index]}
      </span>
      <span className="truncate" title={label}>{label}</span>
    </span>
  )
}

// ---------------------------------------------------------------------------
// Chart panel: view tabs, options, and the chart itself
// ---------------------------------------------------------------------------

const PERIOD_VIEWS = new Set(["per-year", "genre-year", "rating-year"])
const SCALE_VIEWS = new Set(["per-year", "genre-year", "genres", "rating-hist"])

function ChartPanel({ data }: { data: Data }) {
  const { state } = data
  const view = VIEWS.find((v) => v.id === state.view)!

  return (
    <section className={`${card} flex flex-col gap-5 p-5`}>
      <nav aria-label="Charts" className="-mx-1 flex flex-wrap gap-1">
        {VIEWS.map((v) => (
          <Link
            key={v.id}
            href={compareHref({ ...state, view: v.id, sort: null, dir: null })}
            scroll={false}
            aria-current={v.id === state.view ? "page" : undefined}
            className={
              v.id === state.view
                ? "rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background"
                : "rounded-md px-3 py-1.5 text-sm text-zinc-600 transition-colors hover:bg-black/[.05] hover:text-foreground dark:text-zinc-400 dark:hover:bg-white/[.07]"
            }
          >
            {v.label}
          </Link>
        ))}
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className={`max-w-xl text-sm ${muted}`}>{viewHint(state)}</p>
        <div className="flex flex-wrap gap-2">
          <SortBar state={state} />
          {PERIOD_VIEWS.has(state.view) && (
            <Toggle
              label="Period"
              options={(["year", "5y", "decade"] as Period[]).map((per) => ({
                label: per === "year" ? "Year" : per === "5y" ? "5 years" : "Decade",
                href: compareHref({ ...state, per }),
                active: state.per === per,
              }))}
            />
          )}
          {SCALE_VIEWS.has(state.view) && (
            <Toggle
              label="Scale"
              options={[
                { label: "Count", href: compareHref({ ...state, show: "count" }), active: state.show === "count" },
                { label: "Share", href: compareHref({ ...state, show: "share" }), active: state.show === "share" },
              ]}
            />
          )}
        </div>
      </div>

      {data.summaries.every((s) => s.movies === 0) ? (
        <p className={`py-16 text-center text-sm ${muted}`}>No movies match these filters.</p>
      ) : view.id === "per-year" ? (
        <PerYear data={data} />
      ) : view.id === "genre-year" ? (
        <GenresPerYear data={data} />
      ) : view.id === "rating-year" ? (
        <RatingPerYear data={data} />
      ) : view.id === "genres" ? (
        <GenreMix data={data} />
      ) : (
        <RatingSpread data={data} />
      )}
    </section>
  )
}

function viewHint({ view, show }: CompareState): string {
  const share = show === "share"
  switch (view) {
    case "per-year":
      return share
        ? "Share of each group's movies released in each period, so groups of different sizes compare fairly."
        : "Movies released in each period. Hover a column for exact numbers."
    case "genre-year":
      return share
        ? "Genre mix in each period, as a share of all genre labels (a movie with three genres counts three times)."
        : "Genre labels in each period. A movie counts once in every genre it has."
    case "rating-year":
      return `Average IMDb rating of the movies released in each period. Periods with fewer than ${MIN_RATED_FOR_AVERAGE} rated movies are left out.`
    case "genres":
      return share
        ? "Share of each group's movies in each genre. Movies have several genres, so shares add up to more than 100%."
        : "Movies in each genre. A movie counts once in every genre it has."
    case "rating-hist":
      return share
        ? "Share of each group's IMDb-rated movies in each half-point band."
        : "IMDb-rated movies in each half-point band (7.5 means 7.5 to 7.9)."
  }
}

// ---------------------------------------------------------------------------
// Sorting: every chart but the line chart can be reordered by clicking
// ---------------------------------------------------------------------------

type SortOption = { key: SortKey; label: string; title: string; group?: number }

/** What each chart can be sorted by, and its default order. Null: not sortable. */
function sortConfig(view: View, labels: string[]): { label: string; options: SortOption[]; fallback: SortKey } | null {
  const groups = labels.length
  const byGroup: SortOption[] = Array.from({ length: groups }, (_, g) => ({
    key: `g${g + 1}` as SortKey,
    label: groups === 1 ? "Value" : GROUP_LETTERS[g],
    title: groups === 1 ? "Sort by value" : `Sort by group ${GROUP_LETTERS[g]}: ${labels[g]}`,
    group: groups === 1 ? undefined : g,
  }))
  switch (view) {
    case "per-year":
    case "rating-hist":
      return {
        label: "Sort by",
        fallback: "time",
        options: [
          view === "per-year"
            ? { key: "time", label: "Time", title: "Oldest first" }
            : { key: "time", label: "Rating", title: "Lowest rating band first" },
          ...(groups > 1 ? [{ key: "total" as SortKey, label: "Total", title: "Sort by all groups together" }] : []),
          ...byGroup,
        ],
      }
    case "genre-year":
      return {
        label: "Stack order",
        fallback: "total",
        options: [
          { key: "total", label: "Size", title: "Biggest genres at the bottom" },
          { key: "name", label: "A–Z", title: "Alphabetical, from the bottom" },
        ],
      }
    case "genres":
      return {
        label: "Sort",
        fallback: "total",
        options: [
          { key: "total", label: "Largest", title: "Largest in any group first" },
          { key: "name", label: "A–Z", title: "Alphabetical" },
          ...byGroup,
          ...(groups > 1
            ? [{ key: "diff" as SortKey, label: groups === 2 ? "B − A" : "Spread", title: groups === 2 ? "Sort by B's share minus A's" : "Sort by the gap between the highest and lowest group" }]
            : []),
        ],
      }
    case "rating-year":
      return null
  }
}

function currentSort(state: CompareState) {
  const config = sortConfig(state.view, state.groups.map(groupLabel))
  return config ? activeSort(state, config.options.map((o) => o.key), config.fallback) : null
}

/** Order items by a numeric or text value; ties fall back to `tie` ascending. */
function sortBy<T>(items: T[], dir: SortDir, value: (item: T) => number | string, tie: (item: T) => number | string): T[] {
  const sign = dir === "asc" ? 1 : -1
  const cmp = (a: number | string, b: number | string) =>
    typeof a === "string" || typeof b === "string" ? String(a).localeCompare(String(b)) : a - b
  return [...items].sort((a, b) => sign * cmp(value(a), value(b)) || cmp(tie(a), tie(b)))
}

const arrow = (dir: SortDir) => (dir === "asc" ? "↑" : "↓")

/** Segmented sort control. Clicking the active option flips its direction. */
function SortBar({ state }: { state: CompareState }) {
  const config = sortConfig(state.view, state.groups.map(groupLabel))
  const current = currentSort(state)
  // The genre list sorts from its column headers instead.
  if (!config || !current || state.view === "genres") return null
  return (
    <div role="group" aria-label={config.label} className="inline-flex items-center overflow-hidden rounded-md border border-black/[.12] text-sm dark:border-white/[.18]">
      <span className="whitespace-nowrap border-r border-black/[.12] px-2.5 py-1 text-xs text-zinc-500 dark:border-white/[.18]">{config.label}</span>
      {config.options.map((option) => {
        const active = option.key === current.key
        return (
          <Link
            key={option.key}
            href={sortHref(state, current, option.key)}
            scroll={false}
            title={active ? `${option.title} · click to reverse` : option.title}
            aria-current={active ? "true" : undefined}
            className={
              active
                ? "inline-flex items-center gap-1.5 bg-black/[.08] px-3 py-1 font-medium dark:bg-white/[.14]"
                : "inline-flex items-center gap-1.5 px-3 py-1 text-zinc-600 transition-colors hover:bg-black/[.04] dark:text-zinc-400 dark:hover:bg-white/[.06]"
            }
          >
            {option.group != null && (
              <span aria-hidden className={`size-2.5 shrink-0 rounded-sm ${GROUP_COLORS[option.group].bar}`} />
            )}
            {option.label}
            {active && <span aria-label={current.dir === "asc" ? "ascending" : "descending"}>{arrow(current.dir)}</span>}
          </Link>
        )
      })}
    </div>
  )
}

/** A clickable column header for the genre list. */
function SortHeader({
  state,
  sortKey,
  children,
  className = "",
  title,
}: {
  state: CompareState
  sortKey: SortKey
  children: ReactNode
  className?: string
  title: string
}) {
  const current = currentSort(state)!
  const active = current.key === sortKey
  return (
    <Link
      href={sortHref(state, current, sortKey)}
      scroll={false}
      title={active ? `${title} · click to reverse` : title}
      aria-label={`${title}${active ? `, sorted ${current.dir === "asc" ? "ascending" : "descending"}` : ""}`}
      className={`group/sort inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs transition-colors hover:bg-black/[.05] dark:hover:bg-white/[.08] ${active ? "font-semibold text-foreground" : "text-zinc-500"} ${className}`}
    >
      {children}
      <span aria-hidden className={active ? "" : "opacity-0 group-hover/sort:opacity-40"}>
        {arrow(active ? current.dir : sortKey === "name" ? "asc" : "desc")}
      </span>
    </Link>
  )
}

function groupLegend(data: Data) {
  return (
    <Legend
      items={data.labels.map((label, i) => ({
        label: `${GROUP_LETTERS[i]} · ${label}`,
        color: GROUP_COLORS[i].bar,
      }))}
    />
  )
}

/** Every period from the earliest to the latest year in any group, gaps included. */
function periods(data: Data): number[] {
  const years = data.profiles.flatMap((p) => p.years.map((y) => y.year))
  if (years.length === 0) return []
  const size = periodSize(data.state.per)
  const first = periodStart(Math.min(...years), data.state.per)
  const last = periodStart(Math.max(...years), data.state.per)
  const out: number[] = []
  for (let p = first; p <= last; p += size) out.push(p)
  return out
}

function PerYear({ data }: { data: Data }) {
  const { state, summaries, profiles, labels } = data
  const share = state.show === "share"
  const starts = periods(data)
  const counts = profiles.map((profile) => {
    const map = new Map<number, number>()
    for (const y of profile.years) {
      const p = periodStart(y.year, state.per)
      map.set(p, (map.get(p) ?? 0) + y.movies)
    }
    return map
  })

  const buckets = starts.map((start) => {
    const raw = counts.map((map) => map.get(start) ?? 0)
    const values = raw.map((c, g) => (share ? (summaries[g].movies > 0 ? c / summaries[g].movies : 0) : c))
    const tooltip: Tooltip = {
      title: periodLabel(start, state.per),
      lines: raw.map((c, g) => ({
        label: `${GROUP_LETTERS[g]} · ${labels[g]}`,
        value: `${formatCount(c)} (${formatShare(summaries[g].movies > 0 ? c / summaries[g].movies : 0)})`,
        color: GROUP_COLORS[g].bar,
      })),
    }
    return { label: periodLabel(start, state.per), values, raw, start, tooltip }
  })

  return (
    <div className="flex flex-col gap-4">
      {groupLegend(data)}
      <GroupedColumnChart
        buckets={orderBuckets(buckets, state)}
        series={state.groups.map((_, g) => GROUP_COLORS[g].bar)}
        formatTick={share ? (v) => formatShare(v) : formatCount}
      />
    </div>
  )
}

function GenresPerYear({ data }: { data: Data }) {
  const { state, profiles, labels } = data
  const share = state.show === "share"
  const starts = periods(data)

  // Same genres and colors in every group's chart, so they can be compared.
  const totals = new Map<string, number>()
  for (const p of profiles) for (const g of p.genres) totals.set(g.genre, (totals.get(g.genre) ?? 0) + g.movies)
  // Which genres get a color is always decided by size; the stack order is the user's choice.
  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([g]) => g)
  const sort = currentSort(state)!
  const named = sortBy(
    ranked.slice(0, STACKED_GENRES),
    sort.dir,
    (genre) => (sort.key === "name" ? genre : totals.get(genre) ?? 0),
    (genre) => genre,
  )
  const hasOther = ranked.length > STACKED_GENRES
  const segments = hasOther ? [...named, "Other"] : named
  // Colors follow size rank, so a genre keeps its color when the order changes.
  const colors = segments.map((genre, i) => (i < named.length ? GENRE_COLORS[ranked.indexOf(genre)] : OTHER_COLOR))
  const index = (genre: string) => {
    const i = named.indexOf(genre)
    return i === -1 ? named.length : i
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Legend reads top-down like the stacks. */}
      <Legend items={segments.map((label, i) => ({ label, color: colors[i] })).reverse()} />
      {profiles.map((profile, g) => {
        const table = new Map<number, number[]>()
        for (const row of profile.yearGenres) {
          const p = periodStart(row.year, state.per)
          const values = table.get(p) ?? new Array(segments.length).fill(0)
          values[index(row.genre)] += row.movies
          table.set(p, values)
        }
        const buckets = starts.map((start) => {
          const raw = table.get(start) ?? new Array(segments.length).fill(0)
          const total = raw.reduce((a, v) => a + v, 0)
          const values = share ? raw.map((v) => (total > 0 ? v / total : 0)) : raw
          // Tooltip lists genres top-down, the way they're stacked.
          const lines = segments
            .map((label, s) => ({ label, s }))
            .filter(({ s }) => raw[s] > 0)
            .reverse()
            .map(({ label, s }) => ({
              label,
              value: `${formatCount(raw[s])} (${formatShare(total > 0 ? raw[s] / total : 0)})`,
              color: colors[s],
            }))
          return {
            label: periodLabel(start, state.per),
            values,
            tooltip: {
              title: `${GROUP_LETTERS[g]} · ${periodLabel(start, state.per)}`,
              lines: lines.length > 0 ? lines : [{ label: "No movies", value: "" }],
            },
          }
        })
        return (
          <div key={g} className="flex flex-col gap-2">
            {profiles.length > 1 && <GroupTag index={g} label={labels[g]} />}
            <StackedColumnChart
              buckets={buckets}
              colors={colors}
              formatTick={share ? (v) => formatShare(v) : formatCount}
              max={share ? 1 : undefined}
            />
          </div>
        )
      })}
    </div>
  )
}

function RatingPerYear({ data }: { data: Data }) {
  const { state, profiles, labels } = data
  const starts = periods(data)
  const sums = profiles.map((profile) => {
    const map = new Map<number, { sum: number; n: number }>()
    for (const y of profile.years) {
      const p = periodStart(y.year, state.per)
      const cur = map.get(p) ?? { sum: 0, n: 0 }
      map.set(p, { sum: cur.sum + y.imdbSum, n: cur.n + y.imdbRated })
    }
    return map
  })

  const buckets = starts.map((start) => {
    const cells = sums.map((map) => map.get(start) ?? { sum: 0, n: 0 })
    const values = cells.map(({ sum, n }) => (n >= MIN_RATED_FOR_AVERAGE ? sum / n : null))
    return {
      label: periodLabel(start, state.per),
      values,
      tooltip: {
        title: periodLabel(start, state.per),
        lines: cells.map(({ n }, g) => ({
          label: `${GROUP_LETTERS[g]} · ${labels[g]}`,
          value: values[g] != null ? `${values[g]!.toFixed(2)} (${formatCount(n)} movies)` : `— (${formatCount(n)} movies)`,
          color: GROUP_COLORS[g].bar,
        })),
      },
    }
  })

  return (
    <div className="flex flex-col gap-4">
      {groupLegend(data)}
      <LineChart
        buckets={buckets}
        series={state.groups.map((_, g) => GROUP_COLORS[g].stroke)}
        formatTick={(v) => v.toFixed(1)}
      />
    </div>
  )
}

function RatingSpread({ data }: { data: Data }) {
  const { state, profiles, labels } = data
  const share = state.show === "share"
  const bins = profiles.flatMap((p) => p.ratingBins.map((b) => b.bin))
  if (bins.length === 0) return <p className={`py-16 text-center text-sm ${muted}`}>None of these movies has an IMDb rating.</p>
  const lo = Math.min(...bins)
  const hi = Math.max(...bins)
  const steps: number[] = []
  for (let b = lo; b <= hi + 0.01; b += 0.5) steps.push(Math.round(b * 2) / 2)

  const maps = profiles.map((p) => new Map(p.ratingBins.map((b) => [b.bin, b.movies])))
  const totals = profiles.map((p) => p.ratingBins.reduce((a, b) => a + b.movies, 0))

  const buckets = steps.map((bin) => {
    const raw = maps.map((m) => m.get(bin) ?? 0)
    return {
      label: bin.toFixed(1),
      start: bin,
      raw,
      values: raw.map((c, g) => (share ? (totals[g] > 0 ? c / totals[g] : 0) : c)),
      tooltip: {
        title: `IMDb ${bin.toFixed(1)}–${(bin + 0.4).toFixed(1)}`,
        lines: raw.map((c, g) => ({
          label: `${GROUP_LETTERS[g]} · ${labels[g]}`,
          value: `${formatCount(c)} (${formatShare(totals[g] > 0 ? c / totals[g] : 0)})`,
          color: GROUP_COLORS[g].bar,
        })),
      },
    }
  })

  return (
    <div className="flex flex-col gap-4">
      {groupLegend(data)}
      <GroupedColumnChart
        buckets={orderBuckets(buckets, state)}
        series={state.groups.map((_, g) => GROUP_COLORS[g].bar)}
        formatTick={share ? (v) => formatShare(v) : formatCount}
      />
    </div>
  )
}

/** Apply the chosen order to period / rating-band columns. */
function orderBuckets<T extends { start: number; raw: number[]; values: number[] }>(buckets: T[], state: CompareState): T[] {
  const sort = currentSort(state)
  if (!sort) return buckets
  const value = (b: T): number => {
    if (sort.key === "time") return b.start
    if (sort.key === "total") return b.raw.reduce((a, v) => a + v, 0)
    const g = Number(sort.key.slice(1)) - 1
    return b.values[g] ?? 0
  }
  return sortBy(buckets, sort.dir, value, (b) => b.start)
}

function GenreMix({ data }: { data: Data }) {
  const { state, summaries, profiles } = data
  const show = state.show
  const lookups = profiles.map((p) => new Map(p.genres.map((r) => [r.genre, r.movies])))
  const value = (group: number, key: string) => {
    const count = lookups[group].get(key) ?? 0
    const total = summaries[group].movies
    return { count, share: total > 0 ? count / total : 0 }
  }

  const sort = currentSort(state)!
  const all = [...new Set(profiles.flatMap((p) => p.genres.map((r) => r.genre)))]
  const shares = (key: string) => state.groups.map((_, g) => value(g, key).share)
  const sortValue = (key: string): number | string => {
    switch (sort.key) {
      case "name":
        return key
      case "diff": {
        const s = shares(key)
        // Two groups: signed B − A, so both directions are meaningful. More: the gap.
        return s.length === 2 ? s[1] - s[0] : Math.max(...s) - Math.min(...s)
      }
      case "total":
        // The larger of the groups, so a genre that matters to any group ranks high.
        return Math.max(...state.groups.map((_, g) => value(g, key)[show]))
      default:
        return value(Number(sort.key.slice(1)) - 1, key)[show]
    }
  }
  const keys = sortBy(all, sort.dir, sortValue, (key) => key)

  const max = Math.max(0, ...keys.flatMap((key) => state.groups.map((_, g) => value(g, key)[show])))
  const twoGroups = state.groups.length === 2

  return (
    <div className="flex flex-col gap-4">
      {groupLegend(data)}
      <div role="row" className="-mb-2 grid grid-cols-[7rem_1fr] items-center gap-3 border-b border-black/[.08] pb-2 sm:grid-cols-[9rem_1fr_5rem] dark:border-white/[.145]">
        <SortHeader state={state} sortKey="name" title="Sort by genre name" className="-ml-1.5 justify-self-start">
          Genre
        </SortHeader>
        <div className="flex flex-wrap items-center gap-1">
          <SortHeader state={state} sortKey="total" title="Sort by the largest value in any group">
            Largest
          </SortHeader>
          {state.groups.length > 1 &&
            state.groups.map((_, g) => (
              <SortHeader key={g} state={state} sortKey={`g${g + 1}` as SortKey} title={`Sort by group ${GROUP_LETTERS[g]}`}>
                <span aria-hidden className={`size-2 rounded-sm ${GROUP_COLORS[g].bar}`} />
                {GROUP_LETTERS[g]}
              </SortHeader>
            ))}
        </div>
        {state.groups.length > 1 && (
          <SortHeader
            state={state}
            sortKey="diff"
            title={twoGroups ? "Sort by B's share minus A's" : "Sort by the gap between groups"}
            className="hidden justify-self-end sm:inline-flex"
          >
            {twoGroups ? "B − A" : "Spread"}
          </SortHeader>
        )}
      </div>
      <ol className="divide-y divide-black/[.06] dark:divide-white/[.1]">
        {keys.map((key) => {
          const values = state.groups.map((_, g) => value(g, key))
          const diff = twoGroups
            ? (values[1].share - values[0].share) * 100
            : values.length > 2
              ? (Math.max(...values.map((v) => v.share)) - Math.min(...values.map((v) => v.share))) * 100
              : null
          return (
            <li key={key} className="grid grid-cols-[7rem_1fr] items-center gap-3 py-2 sm:grid-cols-[9rem_1fr_5rem]">
              <span className="truncate text-sm font-medium" title={key}>{key}</span>
              <div className="flex flex-col gap-1">
                {values.map((v, g) => (
                  <div key={g} className="flex items-center gap-2">
                    <span className="w-3 shrink-0 text-[10px] font-semibold text-zinc-500">{GROUP_LETTERS[g]}</span>
                    <div className="h-2.5 flex-1">
                      <div
                        className={`h-full rounded-r-[3px] ${GROUP_COLORS[g].bar}`}
                        style={{ width: `${max > 0 ? Math.max((v[show] / max) * 100, v[show] > 0 ? 0.75 : 0) : 0}%` }}
                      />
                    </div>
                    <span className="w-24 shrink-0 text-right text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                      {show === "share"
                        ? `${formatShare(v.share)} (${formatCount(v.count)})`
                        : `${formatCount(v.count)} (${formatShare(v.share)})`}
                    </span>
                  </div>
                ))}
              </div>
              {diff != null && (
                <span
                  className="col-start-2 text-xs tabular-nums text-zinc-500 sm:col-start-3 sm:text-right"
                  title={twoGroups ? "Group B's share minus group A's, in percentage points" : "Gap between the highest and lowest group's share, in percentage points"}
                >
                  {!twoGroups
                    ? `${diff.toFixed(1)} pts`
                    : Math.abs(diff) < 0.05
                      ? "±0 pts"
                      : `${diff > 0 ? "+" : "−"}${Math.abs(diff).toFixed(1)} pts`}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Toggle({
  label,
  options,
}: {
  label: string
  options: { label: string; href: string; active: boolean }[]
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex overflow-hidden rounded-md border border-black/[.12] text-sm dark:border-white/[.18]">
      {options.map((option) => (
        <Link
          key={option.label}
          href={option.href}
          scroll={false}
          aria-current={option.active ? "true" : undefined}
          className={
            option.active
              ? "bg-black/[.08] px-3 py-1 font-medium dark:bg-white/[.14]"
              : "px-3 py-1 text-zinc-600 transition-colors hover:bg-black/[.04] dark:text-zinc-400 dark:hover:bg-white/[.06]"
          }
        >
          {option.label}
        </Link>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Detail table
// ---------------------------------------------------------------------------

type Metric = {
  label: string
  value: (s: GroupSummary) => number | null
  format: (v: number) => string
  /** How to write the difference from group A; omitted where it means little. */
  delta?: (d: number) => string
}

const signed = (digits: number, unit = "") => (d: number) =>
  `${d >= 0 ? "+" : "−"}${Math.abs(d).toFixed(digits)}${unit}`

const METRICS: Metric[] = [
  { label: "Movies", value: (s) => s.movies, format: formatCount, delta: (d) => `${d >= 0 ? "+" : "−"}${formatCount(Math.abs(d))}` },
  { label: "Avg IMDb rating", value: (s) => s.imdb, format: (v) => v.toFixed(2), delta: signed(2) },
  { label: "Avg community rating", value: (s) => s.community, format: (v) => `${v.toFixed(2)}★`, delta: signed(2) },
  { label: "Community ratings", value: (s) => s.ratings, format: formatCount },
  { label: "Ratings per movie", value: (s) => (s.movies > 0 ? s.ratings / s.movies : null), format: (v) => v.toFixed(1), delta: signed(1) },
  { label: "Avg runtime", value: (s) => s.runtime, format: (v) => `${Math.round(v)} min`, delta: signed(0, " min") },
]

function SummaryTable({ data }: { data: Data }) {
  const { labels, summaries } = data
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold tracking-tight">Details</h2>
      <div className={`overflow-x-auto ${card}`}>
        <table className="w-full min-w-[32rem] table-fixed text-sm">
          <thead>
            <tr className="border-b border-black/[.08] dark:border-white/[.145]">
              <th className="w-44 p-3 text-left" scope="col"><span className="sr-only">Metric</span></th>
              {labels.map((label, i) => (
                <th key={i} scope="col" className="p-3 text-left align-bottom">
                  <GroupTag index={i} label={label} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[.08] dark:divide-white/[.145]">
            {METRICS.map((metric) => {
              const base = metric.value(summaries[0])
              return (
                <tr key={metric.label}>
                  <th scope="row" className={`p-3 text-left font-normal ${muted}`}>{metric.label}</th>
                  {summaries.map((summary, i) => {
                    const value = metric.value(summary)
                    const showDelta = i > 0 && metric.delta && value != null && base != null
                    return (
                      <td key={i} className="p-3 tabular-nums">
                        <span className="font-medium">{value == null ? "—" : metric.format(value)}</span>
                        {showDelta && <span className="ml-2 text-xs text-zinc-500">{metric.delta!(value - base)} vs A</span>}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
            <tr>
              <th scope="row" className={`p-3 text-left font-normal ${muted}`}>Years in data</th>
              {summaries.map((s, i) => (
                <td key={i} className="p-3 tabular-nums">{s.firstYear != null ? `${s.firstYear}–${s.lastYear}` : "—"}</td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={`p-3 text-left align-top font-normal ${muted}`}>Most voted</th>
              {summaries.map((s, i) => (
                <td key={i} className="p-3 align-top">
                  {s.examples.length === 0 ? (
                    "—"
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {s.examples.map((m) => (
                        <li key={m.movieId}>
                          <Link href={`/movies/${encodeURIComponent(m.movieId)}`} className="underline-offset-2 hover:underline">
                            {displayTitle(m.title)}
                          </Link>
                          {m.year != null && <span className="ml-1 font-mono text-xs text-zinc-500">{m.year}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function CompareResultsSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-36 animate-pulse rounded-xl bg-black/[.04] dark:bg-white/[.06]" />
        <div className="h-36 animate-pulse rounded-xl bg-black/[.04] dark:bg-white/[.06]" />
      </div>
      <div className="h-96 animate-pulse rounded-xl bg-black/[.04] dark:bg-white/[.06]" />
    </div>
  )
}
