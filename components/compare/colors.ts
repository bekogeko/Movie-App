/*
 * Colors for the /compare page. Full class names (not built from parts) so
 * Tailwind can find them.
 *
 * Groups: one color per group, in order A, B, C, D. Every place that uses a
 * group color also shows the group's letter, so color is never the only cue.
 */
export const GROUP_LETTERS = ["A", "B", "C", "D"] as const

export const GROUP_COLORS = [
  { bar: "bg-sky-600 dark:bg-sky-500", border: "border-t-sky-600 dark:border-t-sky-500", stroke: "stroke-sky-600 dark:stroke-sky-500" },
  { bar: "bg-amber-500 dark:bg-amber-400", border: "border-t-amber-500 dark:border-t-amber-400", stroke: "stroke-amber-500 dark:stroke-amber-400" },
  { bar: "bg-emerald-600 dark:bg-emerald-500", border: "border-t-emerald-600 dark:border-t-emerald-500", stroke: "stroke-emerald-600 dark:stroke-emerald-500" },
  { bar: "bg-violet-600 dark:bg-violet-500", border: "border-t-violet-600 dark:border-t-violet-500", stroke: "stroke-violet-600 dark:stroke-violet-500" },
] as const

/*
 * Genres in stacked charts: the biggest genres get a color each, the rest
 * share OTHER_COLOR. Legends and tooltips name every segment.
 */
export const GENRE_COLORS = [
  "bg-sky-600 dark:bg-sky-500",
  "bg-amber-500 dark:bg-amber-400",
  "bg-emerald-600 dark:bg-emerald-500",
  "bg-rose-500 dark:bg-rose-400",
  "bg-violet-600 dark:bg-violet-500",
  "bg-teal-500 dark:bg-teal-400",
  "bg-orange-600 dark:bg-orange-500",
  "bg-fuchsia-500 dark:bg-fuchsia-400",
] as const

export const OTHER_COLOR = "bg-zinc-400 dark:bg-zinc-600"
