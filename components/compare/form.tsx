import Form from "next/form"
import Link from "next/link"

import {
  compareHref,
  groupLabel,
  MAX_GROUPS,
  PRESETS,
  type CompareState,
} from "@/lib/compare"
import type { CompareOptions } from "@/lib/data/compare"

import { GROUP_COLORS, GROUP_LETTERS } from "@/components/compare/colors"
import { RangeSlider } from "@/components/range-slider"

/** Lowest end of the IMDb slider; the dataset's lowest rating is 1.6. */
const RATING_MIN = 1

const field =
  "w-full rounded-md border border-black/[.12] bg-transparent px-2 py-1.5 text-sm dark:border-white/[.18]"
const label = "flex flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400"
const button =
  "rounded-md border border-black/[.12] px-3 py-1.5 text-sm transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:hover:bg-white/[.06]"

/*
 * A plain GET form: submitting it rewrites the URL, and the page reads the
 * comparison back from the URL. "Add group" / "Remove" are submit buttons
 * that send one extra field (add / remove), which the page turns into the
 * canonical URL. No client state, so every comparison is a shareable link.
 */
export function CompareForm({
  state,
  options,
}: {
  state: CompareState
  options: CompareOptions
}) {
  const { groups } = state

  return (
    <Form action="/compare" className="flex flex-col gap-3">
      <input type="hidden" name="n" value={groups.length} />
      <input type="hidden" name="view" value={state.view} />
      <input type="hidden" name="per" value={state.per} />
      <input type="hidden" name="show" value={state.show} />
      {state.sort && <input type="hidden" name="sort" value={state.sort} />}
      {state.sort && state.dir && <input type="hidden" name="dir" value={state.dir} />}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        {groups.map((group, i) => {
          const k = i + 1
          const color = GROUP_COLORS[i]
          return (
            <fieldset
              key={i}
              className={`flex min-w-0 flex-col gap-3 rounded-xl border border-black/[.08] border-t-4 p-4 dark:border-white/[.145] ${color.border}`}
            >
              <legend className="sr-only">Group {GROUP_LETTERS[i]}</legend>
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-semibold" title={groupLabel(group)}>
                  {GROUP_LETTERS[i]} · {groupLabel(group)}
                </span>
                {groups.length > 1 && (
                  <button
                    type="submit"
                    name="remove"
                    value={k}
                    className="shrink-0 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                    aria-label={`Remove group ${GROUP_LETTERS[i]}`}
                  >
                    Remove
                  </button>
                )}
              </div>

              <label className={label}>
                Genre
                <select name={`g${k}`} defaultValue={group.genre ?? ""} className={field}>
                  <option value="">Any genre</option>
                  {options.genres.map((genre) => (
                    <option key={genre} value={genre}>{genre}</option>
                  ))}
                </select>
              </label>

              <RangeSlider
                label="Years"
                names={[`f${k}`, `t${k}`]}
                min={options.firstYear}
                max={options.lastYear}
                defaultValue={[group.from, group.to]}
              />

              <label className={label}>
                Country
                <select name={`c${k}`} defaultValue={group.country ?? ""} className={field}>
                  <option value="">Any country</option>
                  {/* Keep a country from the URL selectable even if it isn't in the top list. */}
                  {group.country && !options.countries.includes(group.country) && (
                    <option value={group.country}>{group.country}</option>
                  )}
                  {options.countries.map((country) => (
                    <option key={country} value={country}>{country}</option>
                  ))}
                </select>
              </label>

              <RangeSlider
                label="IMDb rating"
                names={[`lo${k}`, `hi${k}`]}
                min={RATING_MIN}
                max={10}
                step={0.1}
                defaultValue={[group.minImdb, group.maxImdb]}
                decimals={1}
              />
            </fieldset>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {/* First submit button, so pressing Enter compares rather than adding a group. */}
        <button
          type="submit"
          className="rounded-md bg-foreground px-4 py-1.5 text-sm font-medium text-background transition-opacity hover:opacity-90"
        >
          Compare
        </button>
        {groups.length < MAX_GROUPS && (
          <button type="submit" name="add" value="1" className={button}>
            + Add group
          </button>
        )}
      </div>
      <p className="text-xs text-zinc-500">
        Empty filters mean &ldquo;any&rdquo;. Up to {MAX_GROUPS} groups.
      </p>
    </Form>
  )
}

export function ComparePresets() {
  return (
    <nav aria-label="Example comparisons" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-zinc-500">Try:</span>
      {PRESETS.map((preset) => (
        <Link
          key={preset.label}
          href={compareHref(preset.state)}
          className="rounded-full border border-black/[.08] px-3 py-1 transition-colors hover:bg-black/[.04] dark:border-white/[.145] dark:hover:bg-white/[.06]"
        >
          {preset.label}
        </Link>
      ))}
    </nav>
  )
}
