import Link from "next/link"
import { Suspense } from "react"

import ErrorBoundary from "@/components/error-boundary"
import { GenreRows, GenreRowsSkeleton } from "@/components/genre-rows"
import { SearchResults } from "@/components/search-results"
import { normalizeSearchQuery } from "@/lib/data/movies"
import { getMovieNodeCount } from "@/lib/data/stats"

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-6 py-16">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Movie App</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Movie recommendations from a Neo4j graph.
        </p>
      </header>

      {/* No fallback: most visits have no query, and a skeleton here would
          flash on every load. Keyed by query so an error clears on a new search. */}
      <Suspense fallback={null}>
        {searchParams.then(({ q }) => {
          const query = normalizeSearchQuery(q)
          if (!query) return null
          return (
            <ErrorBoundary key={query} title="Search failed">
              <SearchResults query={query} />
            </ErrorBoundary>
          )
        })}
      </Suspense>

      <Link
        href="/stats"
        className="group/stats flex items-center justify-between gap-6 rounded-xl border border-black/[.08] p-5 transition-colors hover:bg-black/[.03] focus-visible:bg-black/[.03] focus-visible:outline-none dark:border-white/[.145] dark:hover:bg-white/[.05] dark:focus-visible:bg-white/[.05]"
      >
        <span className="flex flex-col gap-1">
          <span className="font-medium">What the ratings say</span>
          <span className="text-sm text-zinc-600 dark:text-zinc-400">
            The most divisive movies and where this community disagrees with
            IMDb.
          </span>
        </span>
        <span
          aria-hidden
          className="shrink-0 text-zinc-500 transition-transform group-hover/stats:translate-x-0.5"
        >
          →
        </span>
      </Link>

      <Link
        href="/compare"
        className="group/compare flex items-center justify-between gap-6 rounded-xl border border-black/[.08] p-5 transition-colors hover:bg-black/[.03] focus-visible:bg-black/[.03] focus-visible:outline-none dark:border-white/[.145] dark:hover:bg-white/[.05] dark:focus-visible:bg-white/[.05]"
      >
        <span className="flex flex-col gap-1">
          <span className="font-medium">Compare movies</span>
          <span className="text-sm text-zinc-600 dark:text-zinc-400">
            Put groups side by side, like 1980s vs 1990s Drama, or the genre
            mix of a decade.
          </span>
        </span>
        <span
          aria-hidden
          className="shrink-0 text-zinc-500 transition-transform group-hover/compare:translate-x-0.5"
        >
          →
        </span>
      </Link>

      <section className="grid gap-4 sm:grid-cols-2">
        <ErrorBoundary title="Couldn't reach Neo4j">
          <Suspense fallback={<StatCardSkeleton label="Movies in the database" />}>
            <NodeCount />
          </Suspense>
        </ErrorBoundary>
      </section>

      <ErrorBoundary title="Couldn't load the genre lists">
        <Suspense fallback={<GenreRowsSkeleton />}>
          <GenreRows />
        </Suspense>
      </ErrorBoundary>
    </main>
  )
}

async function NodeCount() {
  const count = await getMovieNodeCount()
  return <StatCard label="Movies in the database" value={count.toLocaleString("en-US")} />
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-black/[.08] p-5 dark:border-white/[.145]">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{label}</p>
      <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">{value}</p>
    </div>
  )
}

function StatCardSkeleton({ label }: { label: string }) {
  return (
    <div className="rounded-xl border border-black/[.08] p-5 dark:border-white/[.145]">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{label}</p>
      <div className="mt-2 h-9 w-32 animate-pulse rounded-md bg-black/[.06] dark:bg-white/[.08]" />
    </div>
  )
}
