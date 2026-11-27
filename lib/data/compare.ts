import { cacheLife, cacheTag, io } from "next/cache"
import neo4j from "neo4j-driver"

import type { CompareFilter } from "@/lib/compare"
import { MOVIES_CACHE_TAG } from "@/lib/data/movies"
import { RATINGS_CACHE_TAG } from "@/lib/data/stats"
import { read } from "@/lib/neo4j"
import { IGNORED_GENRES } from "@/lib/rating-stats"

/*
 * Data for /compare: one summary and one breakdown per group of movies. A
 * group is a set of filters (genre, years, country, IMDb rating); see lib/compare.ts.
 *
 * Countries are stored as a list per movie, and in the recommendations
 * dataset many entries have a leading space (" USA"), so they are trimmed
 * before comparing and counting.
 */

export type GroupSummary = {
  movies: number
  /** Average IMDb rating (0–10) of movies that have one. */
  imdb: number | null
  /** Average runtime in minutes. */
  runtime: number | null
  /** RATED relationships on the group's movies. */
  ratings: number
  /** Average community rating (0.5–5) over every one of those ratings. */
  community: number | null
  firstYear: number | null
  lastYear: number | null
  /** Most-voted movies on IMDb, as examples of what's in the group. */
  examples: { movieId: string; title: string; year: number | null }[]
}

/** Everything the charts need about one group, small enough to send whole. */
export type GroupProfile = {
  /** Per year: movies, and the sum/count of IMDb ratings (so periods can be merged). */
  years: { year: number; movies: number; imdbSum: number; imdbRated: number }[]
  /** Per year and genre: movies. A movie counts once in each of its genres. */
  yearGenres: { year: number; genre: string; movies: number }[]
  /** Per genre: movies. */
  genres: { genre: string; movies: number }[]
  /** IMDb ratings in half-point bins: bin 7.5 holds 7.5 to 7.9. */
  ratingBins: { bin: number; movies: number }[]
}

export type CompareOptions = {
  genres: string[]
  countries: string[]
  firstYear: number
  lastYear: number
}

const YEAR = `coalesce(m.year, toInteger(left(toString(m.released), 4)))`

// Shared by every query below: the movies in the group, with their year.
const GROUP_MOVIES = `
MATCH (m:Movie)
WITH m, ${YEAR} AS year
WHERE ($from IS NULL OR year >= $from)
  AND ($to IS NULL OR year <= $to)
  AND ($genre IS NULL OR EXISTS { (m)-[:IN_GENRE]->(:Genre {name: $genre}) })
  AND ($country IS NULL OR any(c IN coalesce(m.countries, []) WHERE trim(c) = $country))
  AND ($minImdb IS NULL OR m.imdbRating >= $minImdb)
  AND ($maxImdb IS NULL OR m.imdbRating <= $maxImdb)
`

const GROUP_SUMMARY = `
${GROUP_MOVIES}
WITH m, year, [(m)<-[r:RATED]-(:User) | r.rating] AS rs
ORDER BY coalesce(m.imdbVotes, 0) DESC
RETURN
  count(m) AS movies,
  avg(CASE WHEN m.imdbRating > 0 THEN m.imdbRating END) AS imdb,
  avg(CASE WHEN m.runtime > 0 THEN m.runtime END) AS runtime,
  sum(size(rs)) AS ratings,
  sum(reduce(total = 0.0, x IN rs | total + x)) AS ratingSum,
  min(year) AS firstYear,
  max(year) AS lastYear,
  collect(m { .movieId, .title, year: year })[..$examples] AS examples
`

const BY_YEAR = `
${GROUP_MOVIES}
WITH m, year WHERE year IS NOT NULL
RETURN year,
  count(m) AS movies,
  sum(CASE WHEN m.imdbRating > 0 THEN m.imdbRating ELSE 0 END) AS imdbSum,
  count(CASE WHEN m.imdbRating > 0 THEN 1 END) AS imdbRated
ORDER BY year
`

const BY_YEAR_GENRE = `
${GROUP_MOVIES}
WITH m, year WHERE year IS NOT NULL
MATCH (m)-[:IN_GENRE]->(g:Genre)
WHERE NOT g.name IN $ignored
RETURN year, g.name AS genre, count(DISTINCT m) AS movies
ORDER BY year, genre
`

const BY_GENRE = `
${GROUP_MOVIES}
MATCH (m)-[:IN_GENRE]->(g:Genre)
WHERE NOT g.name IN $ignored
RETURN g.name AS genre, count(DISTINCT m) AS movies
ORDER BY movies DESC, genre
`

const RATING_BINS = `
${GROUP_MOVIES}
WITH m WHERE m.imdbRating > 0
RETURN floor(m.imdbRating * 2) / 2.0 AS bin, count(m) AS movies
ORDER BY bin
`

const GENRE_OPTIONS = `
MATCH (g:Genre) WHERE NOT g.name IN $ignored AND EXISTS { (g)<-[:IN_GENRE]-(:Movie) }
RETURN g.name AS name ORDER BY name
`

const COUNTRY_OPTIONS = `
MATCH (m:Movie)
UNWIND coalesce(m.countries, []) AS raw
WITH trim(raw) AS country, m WHERE country <> ""
RETURN country, count(DISTINCT m) AS movies
ORDER BY movies DESC, country
LIMIT $limit
`

const YEAR_RANGE = `
MATCH (m:Movie) WITH ${YEAR} AS year
RETURN min(year) AS firstYear, max(year) AS lastYear
`

function filterParams(filter: CompareFilter) {
  return {
    genre: filter.genre,
    country: filter.country,
    // Integers so the comparison with the (integer) year needs no conversion.
    from: filter.from == null ? null : neo4j.int(filter.from),
    to: filter.to == null ? null : neo4j.int(filter.to),
    minImdb: filter.minImdb,
    maxImdb: filter.maxImdb,
  }
}

// ---------------------------------------------------------------------------
// Cached reads (see lib/data/stats.ts for why each public function awaits io())
// ---------------------------------------------------------------------------

async function cachedSummary(filter: CompareFilter): Promise<GroupSummary> {
  "use cache"
  cacheLife("hours")
  cacheTag(MOVIES_CACHE_TAG, RATINGS_CACHE_TAG)

  const [row] = await read<Omit<GroupSummary, "community"> & { ratingSum: number }>(
    GROUP_SUMMARY,
    { ...filterParams(filter), examples: neo4j.int(3) },
  )
  if (!row) {
    return {
      movies: 0, imdb: null, runtime: null, ratings: 0, community: null,
      firstYear: null, lastYear: null, examples: [],
    }
  }
  const { ratingSum, ...rest } = row
  return { ...rest, community: row.ratings > 0 ? ratingSum / row.ratings : null }
}

async function cachedProfile(filter: CompareFilter): Promise<GroupProfile> {
  "use cache"
  cacheLife("days")
  cacheTag(MOVIES_CACHE_TAG)

  const params = { ...filterParams(filter), ignored: [...IGNORED_GENRES] }
  const [years, yearGenres, genres, ratingBins] = await Promise.all([
    read<GroupProfile["years"][number]>(BY_YEAR, params),
    read<GroupProfile["yearGenres"][number]>(BY_YEAR_GENRE, params),
    read<GroupProfile["genres"][number]>(BY_GENRE, params),
    read<GroupProfile["ratingBins"][number]>(RATING_BINS, params),
  ])
  return { years, yearGenres, genres, ratingBins }
}

async function cachedOptions(): Promise<CompareOptions> {
  "use cache"
  cacheLife("days")
  cacheTag(MOVIES_CACHE_TAG)

  const [genres, countries, [range]] = await Promise.all([
    read<{ name: string }>(GENRE_OPTIONS, { ignored: [...IGNORED_GENRES] }),
    read<{ country: string }>(COUNTRY_OPTIONS, { limit: neo4j.int(40) }),
    read<{ firstYear: number | null; lastYear: number | null }>(YEAR_RANGE),
  ])
  return {
    genres: genres.map((g) => g.name),
    countries: countries.map((c) => c.country).sort((a, b) => a.localeCompare(b)),
    firstYear: range?.firstYear ?? 1900,
    lastYear: range?.lastYear ?? new Date().getFullYear(),
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Counts, averages and example titles for one group. */
export async function getGroupSummary(filter: CompareFilter): Promise<GroupSummary> {
  await io()
  return cachedSummary(filter)
}

/** Per-year, per-genre and rating-spread counts for one group: the data behind every chart. */
export async function getGroupProfile(filter: CompareFilter): Promise<GroupProfile> {
  await io()
  return cachedProfile(filter)
}

/** Values for the filter dropdowns: genres, the 40 biggest countries, the year range. */
export async function getCompareOptions(): Promise<CompareOptions> {
  await io()
  return cachedOptions()
}
