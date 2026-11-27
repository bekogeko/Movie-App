/*
 * The /compare page's state lives in the URL, so every comparison is a link
 * that can be shared or bookmarked:
 *
 *   /compare?n=2&g1=Drama&f1=1980&t1=1989&g2=Drama&f2=1990&t2=1999&view=per-year
 *
 * Group i (1-based) has: g = genre, f / t = from / to year, c = country,
 * lo / hi = IMDb rating range. Any filter left out means "any".
 *
 * Page-wide: view = which chart, per = time bucket (year | 5y | decade),
 * show = share of the group or raw count (for the charts where both apply),
 * sort / dir = how the current chart is ordered (see SortKey).
 */

export const MAX_GROUPS = 4
const MIN_YEAR = 1870
const MAX_YEAR = 2100

export type CompareFilter = {
  genre: string | null
  from: number | null
  to: number | null
  country: string | null
  /** IMDb rating range, 0–10. A movie without an IMDb rating never matches a range. */
  minImdb: number | null
  maxImdb: number | null
}

export const VIEWS = [
  { id: "per-year", label: "Movies per year", hint: "How many movies each group has over time." },
  { id: "genre-year", label: "Genres per year", hint: "Each group's genre mix in every period." },
  { id: "rating-year", label: "IMDb rating per year", hint: "Average IMDb rating over time." },
  { id: "genres", label: "Genre mix", hint: "Each group's genres, side by side." },
  { id: "rating-hist", label: "Rating spread", hint: "How IMDb ratings are distributed." },
] as const

export type View = (typeof VIEWS)[number]["id"]
export type Period = "year" | "5y" | "decade"
export type BarScale = "share" | "count"

/*
 * What a chart can be ordered by. Not every chart offers every key:
 *   total  - size (genres: the largest share/count in any group; periods: all groups summed)
 *   name   - genre name, A–Z
 *   time   - chronological (periods) or by rating band (rating spread)
 *   diff   - difference between groups (B − A with two groups, the spread with more)
 *   g1..g4 - that group's value
 */
export type SortKey = "total" | "name" | "time" | "diff" | "g1" | "g2" | "g3" | "g4"
export type SortDir = "asc" | "desc"

export type CompareState = {
  groups: CompareFilter[]
  view: View
  per: Period
  show: BarScale
  /** Null: the chart's own default order. */
  sort: SortKey | null
  /** Null: the key's natural direction (see naturalDir). */
  dir: SortDir | null
}

export const EMPTY_FILTER: CompareFilter = {
  genre: null,
  from: null,
  to: null,
  country: null,
  minImdb: null,
  maxImdb: null,
}

const DEFAULT_SETTINGS = { view: "per-year", per: "year", show: "count", sort: null, dir: null } as const
const SORT_KEYS: SortKey[] = ["total", "name", "time", "diff", "g1", "g2", "g3", "g4"]

/** Used when the page is opened without any filters. */
export const DEFAULT_STATE: CompareState = {
  groups: [
    { ...EMPTY_FILTER, genre: "Drama", from: 1980, to: 1989 },
    { ...EMPTY_FILTER, genre: "Drama", from: 1990, to: 1999 },
  ],
  ...DEFAULT_SETTINGS,
}

type RawParams = Record<string, string | string[] | undefined>

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function text(value: string | string[] | undefined): string | null {
  const v = first(value)?.trim()
  return v ? v.slice(0, 80) : null
}

function year(value: string | string[] | undefined): number | null {
  const v = Number.parseInt(first(value) ?? "", 10)
  return Number.isFinite(v) && v >= MIN_YEAR && v <= MAX_YEAR ? v : null
}

function rating(value: string | string[] | undefined): number | null {
  const v = Number.parseFloat(first(value) ?? "")
  return Number.isFinite(v) && v >= 0 && v <= 10 ? Math.round(v * 10) / 10 : null
}

function ordered(a: number | null, b: number | null): [number | null, number | null] {
  return a != null && b != null && a > b ? [b, a] : [a, b]
}

function hasAnyGroupParam(params: RawParams): boolean {
  return Object.keys(params).some((key) => /^([gftc]|lo|hi)[1-9]$/.test(key) || key === "n")
}

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}

/**
 * Read the comparison from the URL. `add` appends a group and `remove=<i>`
 * drops group i; the page redirects those to the canonical URL.
 */
export function parseCompareParams(params: RawParams): CompareState {
  const settings = {
    view: oneOf(first(params.view), VIEWS.map((v) => v.id), DEFAULT_SETTINGS.view),
    per: oneOf(first(params.per), ["year", "5y", "decade"] as const, DEFAULT_SETTINGS.per),
    show: oneOf(first(params.show), ["share", "count"] as const, DEFAULT_SETTINGS.show),
    sort: SORT_KEYS.includes(first(params.sort) as SortKey) ? (first(params.sort) as SortKey) : null,
    dir: oneOf<SortDir | "">(first(params.dir), ["asc", "desc"], "") || null,
  }

  if (!hasAnyGroupParam(params)) return { ...DEFAULT_STATE, ...settings }

  const n = Math.min(MAX_GROUPS, Math.max(1, Number.parseInt(first(params.n) ?? "2", 10) || 2))
  let groups: CompareFilter[] = Array.from({ length: n }, (_, i) => {
    const k = i + 1
    const [from, to] = ordered(year(params[`f${k}`]), year(params[`t${k}`]))
    const [minImdb, maxImdb] = ordered(rating(params[`lo${k}`]), rating(params[`hi${k}`]))
    return {
      genre: text(params[`g${k}`]),
      from,
      to,
      country: text(params[`c${k}`]),
      minImdb,
      maxImdb,
    }
  })

  const remove = Number.parseInt(first(params.remove) ?? "", 10)
  if (Number.isFinite(remove) && groups.length > 1) {
    groups = groups.filter((_, i) => i !== remove - 1)
  }
  if (first(params.add) && groups.length < MAX_GROUPS) {
    // Start the new group as a copy of the last one: the usual next step is
    // changing one filter on it.
    groups = [...groups, { ...groups[groups.length - 1] }]
  }

  return { groups, ...settings }
}

/** True when the URL carries one-off actions (add/remove) that should be redirected away. */
export function hasCompareActions(params: RawParams): boolean {
  return first(params.add) != null || first(params.remove) != null
}

export function compareHref(state: CompareState): string {
  const search = new URLSearchParams()
  search.set("n", String(state.groups.length))
  state.groups.forEach((group, i) => {
    const k = i + 1
    if (group.genre) search.set(`g${k}`, group.genre)
    if (group.from != null) search.set(`f${k}`, String(group.from))
    if (group.to != null) search.set(`t${k}`, String(group.to))
    if (group.country) search.set(`c${k}`, group.country)
    if (group.minImdb != null) search.set(`lo${k}`, String(group.minImdb))
    if (group.maxImdb != null) search.set(`hi${k}`, String(group.maxImdb))
  })
  search.set("view", state.view)
  if (state.per !== DEFAULT_SETTINGS.per) search.set("per", state.per)
  if (state.show !== DEFAULT_SETTINGS.show) search.set("show", state.show)
  if (state.sort) search.set("sort", state.sort)
  if (state.sort && state.dir && state.dir !== naturalDir(state.sort)) search.set("dir", state.dir)
  return `/compare?${search.toString()}`
}

/** "1980s", "1985–1992", "2000 or later", or null for any year. */
export function yearLabel({ from, to }: CompareFilter): string | null {
  if (from != null && to != null) {
    if (from === to) return String(from)
    if (from % 10 === 0 && to === from + 9) return `${from}s`
    return `${from}–${to}`
  }
  if (from != null) return `${from} or later`
  if (to != null) return `${to} or earlier`
  return null
}

/** "IMDb 7+", "IMDb ≤ 5", "IMDb 6–8", or null for any rating. */
export function ratingLabel({ minImdb, maxImdb }: CompareFilter): string | null {
  if (minImdb != null && maxImdb != null) return `IMDb ${minImdb}–${maxImdb}`
  if (minImdb != null) return `IMDb ${minImdb}+`
  if (maxImdb != null) return `IMDb ≤ ${maxImdb}`
  return null
}

/** A short name for a group: "Drama · 1980s · USA · IMDb 7+", or "All movies". */
export function groupLabel(filter: CompareFilter): string {
  const parts = [filter.genre, yearLabel(filter), filter.country, ratingLabel(filter)].filter(Boolean)
  return parts.length > 0 ? parts.join(" · ") : "All movies"
}

/** Ready-made comparisons, shown as links above the form. */
export const PRESETS: { label: string; state: CompareState }[] = [
  { label: "1980s vs 1990s Drama", state: { ...DEFAULT_STATE, view: "genres", show: "share" } },
  {
    label: "Genres across the 1990s",
    state: {
      groups: [{ ...EMPTY_FILTER, from: 1990, to: 1999 }],
      view: "genre-year",
      per: "year",
      show: "count",
      sort: null,
      dir: null,
    },
  },
  {
    label: "Comedy vs Drama over time",
    state: {
      groups: [
        { ...EMPTY_FILTER, genre: "Comedy" },
        { ...EMPTY_FILTER, genre: "Drama" },
      ],
      view: "per-year",
      per: "5y",
      show: "count",
      sort: null,
      dir: null,
    },
  },
  {
    label: "Acclaimed vs panned",
    state: {
      groups: [
        { ...EMPTY_FILTER, minImdb: 8 },
        { ...EMPTY_FILTER, maxImdb: 5 },
      ],
      view: "genres",
      per: "year",
      show: "share",
      sort: null,
      dir: null,
    },
  },
  {
    label: "USA vs France vs Japan",
    state: {
      groups: [
        { ...EMPTY_FILTER, country: "USA" },
        { ...EMPTY_FILTER, country: "France" },
        { ...EMPTY_FILTER, country: "Japan" },
      ],
      view: "rating-year",
      per: "decade",
      show: "count",
      sort: null,
      dir: null,
    },
  },
]

/** The first year of the period `year` falls in. */
export function periodStart(year: number, per: Period): number {
  const size = per === "decade" ? 10 : per === "5y" ? 5 : 1
  return Math.floor(year / size) * size
}

export function periodLabel(start: number, per: Period): string {
  if (per === "decade") return `${start}s`
  if (per === "5y") return `${start}–${String(start + 4).slice(2)}`
  return String(start)
}

export function periodSize(per: Period): number {
  return per === "decade" ? 10 : per === "5y" ? 5 : 1
}

/** Names and time read naturally A→Z / oldest first; numbers biggest first. */
export function naturalDir(key: SortKey): SortDir {
  return key === "name" || key === "time" ? "asc" : "desc"
}

/** The order a chart uses: the one in the URL if the chart offers it, else the chart's default. */
export function activeSort(
  state: CompareState,
  offered: SortKey[],
  fallback: SortKey,
): { key: SortKey; dir: SortDir } {
  const key = state.sort && offered.includes(state.sort) ? state.sort : fallback
  return { key, dir: key === state.sort && state.dir ? state.dir : naturalDir(key) }
}

/**
 * The link for clicking a sort control: a new key starts in its natural
 * direction, clicking the active key again flips it.
 */
export function sortHref(
  state: CompareState,
  current: { key: SortKey; dir: SortDir },
  key: SortKey,
): string {
  const dir: SortDir =
    key === current.key ? (current.dir === "asc" ? "desc" : "asc") : naturalDir(key)
  return compareHref({ ...state, sort: key, dir })
}
