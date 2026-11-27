import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Suspense } from "react"

import { CompareForm, ComparePresets } from "@/components/compare/form"
import { CompareResults, CompareResultsSkeleton } from "@/components/compare/results"
import ErrorBoundary from "@/components/error-boundary"
import { compareHref, hasCompareActions, parseCompareParams } from "@/lib/compare"
import { getCompareOptions } from "@/lib/data/compare"

export const metadata: Metadata = {
  title: "Compare · Movie App",
  description: "Compare groups of movies by genre, years, country and IMDb rating.",
}

/*
 * Prototype: compare up to four groups of movies side by side. The whole
 * comparison lives in the URL (see lib/compare.ts).
 */
export default function ComparePage({ searchParams }: PageProps<"/compare">) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-6 py-12">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-medium uppercase tracking-wide text-zinc-500">Prototype</p>
        <h1 className="text-3xl font-semibold tracking-tight">Compare movies</h1>
        <p className="max-w-2xl text-zinc-600 dark:text-zinc-400">
          Build up to four groups from genre, years, country and IMDb rating,
          then see how they differ over time, by genre and by rating.
        </p>
        <div className="mt-2">
          <ComparePresets />
        </div>
      </header>

      <ErrorBoundary title="Couldn't load the comparison">
        {/* searchParams are only known at request time, so they're read inside Suspense. */}
        <Suspense fallback={<CompareResultsSkeleton />}>
          {searchParams.then((params) => (
            <Comparison params={params} />
          ))}
        </Suspense>
      </ErrorBoundary>
    </main>
  )
}

async function Comparison({ params }: { params: Record<string, string | string[] | undefined> }) {
  const state = parseCompareParams(params)
  const href = compareHref(state)
  // "Add group" / "Remove" arrive as one-off fields; swap them for the clean URL.
  if (hasCompareActions(params)) redirect(href)

  const options = await getCompareOptions()

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:overflow-x-hidden lg:pb-4">
        {/* Keyed by the groups so the inputs reset when a preset changes them. */}
        <CompareForm key={`form:${href}`} state={state} options={options} />
      </aside>
      <Suspense key={`results:${href}`} fallback={<CompareResultsSkeleton />}>
        <CompareResults state={state} />
      </Suspense>
    </div>
  )
}
