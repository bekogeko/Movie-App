"use client"

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react"

/*
 * A two-thumb range slider for plain forms, with no dependencies. It submits
 * through hidden inputs named `names[0]` / `names[1]`; a thumb left at its end
 * of the track submits nothing, so the full range means "any" and keeps the
 * URL short.
 *
 * Mouse, touch and pen: press anywhere on the track to move the nearest thumb,
 * then drag. Keyboard: each thumb is a focusable role="slider"; arrows move
 * one step, Page Up/Down ten steps, Home/End to the ends.
 */
export function RangeSlider({
  label,
  names,
  min,
  max,
  step = 1,
  defaultValue,
  decimals = 0,
}: {
  label: string
  names: [string, string]
  min: number
  max: number
  step?: number
  /** Null on either side means that end is open. */
  defaultValue: [number | null, number | null]
  /** Digits shown after the decimal point (props from a Server Component can't be functions). */
  decimals?: number
}) {
  const format = (v: number) => v.toFixed(decimals)
  const [value, setValue] = useState<[number, number]>(() => [
    clamp(defaultValue[0] ?? min, min, max),
    clamp(defaultValue[1] ?? max, min, max),
  ])
  const track = useRef<HTMLDivElement>(null)
  const dragging = useRef<0 | 1 | null>(null)

  const stepDecimals = (String(step).split(".")[1] ?? "").length
  const snap = (v: number) => Number((Math.round((v - min) / step) * step + min).toFixed(stepDecimals))
  const percent = (v: number) => ((v - min) / (max - min)) * 100

  function set(thumb: 0 | 1, next: number) {
    setValue(([lo, hi]) => {
      const v = clamp(snap(next), min, max)
      // Thumbs can meet but never cross.
      return thumb === 0 ? [Math.min(v, hi), hi] : [lo, Math.max(v, lo)]
    })
  }

  function valueAt(clientX: number): number {
    const rect = track.current!.getBoundingClientRect()
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1)
    return min + ratio * (max - min)
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    const v = valueAt(event.clientX)
    const [lo, hi] = value
    // Nearest thumb; when they overlap, pick the side the press is on.
    const thumb: 0 | 1 =
      Math.abs(v - lo) < Math.abs(v - hi) || (lo === hi && v < lo) ? 0 : 1
    dragging.current = thumb
    set(thumb, v)
    event.currentTarget.setPointerCapture(event.pointerId)
    // Move focus to the thumb so the keyboard continues from here.
    const handle = event.currentTarget.querySelectorAll<HTMLElement>("[role=slider]")[thumb]
    handle?.focus({ preventScroll: true })
    event.preventDefault()
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (dragging.current == null) return
    set(dragging.current, valueAt(event.clientX))
  }

  function onPointerUp() {
    dragging.current = null
  }

  function onKeyDown(thumb: 0 | 1, event: KeyboardEvent<HTMLDivElement>) {
    const current = value[thumb]
    const big = step * 10
    const next: Record<string, number> = {
      ArrowLeft: current - step,
      ArrowDown: current - step,
      ArrowRight: current + step,
      ArrowUp: current + step,
      PageDown: current - big,
      PageUp: current + big,
      Home: min,
      End: max,
    }
    if (!(event.key in next)) return
    event.preventDefault()
    set(thumb, next[event.key])
  }

  const [lo, hi] = value
  const open = [lo <= min, hi >= max] as const
  const summary =
    open[0] && open[1]
      ? "Any"
      : open[0]
        ? `up to ${format(hi)}`
        : open[1]
          ? `${format(lo)} or more`
          : lo === hi
            ? format(lo)
            : `${format(lo)} – ${format(hi)}`

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-zinc-600 dark:text-zinc-400">{label}</span>
        <span className="tabular-nums text-foreground" aria-live="polite">{summary}</span>
      </div>

      <div
        ref={track}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="relative mx-2 flex h-5 touch-none select-none items-center"
      >
        <div className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-black/[.1] dark:bg-white/[.15]">
          <div
            className="absolute h-full bg-foreground"
            style={{ left: `${percent(lo)}%`, right: `${100 - percent(hi)}%` }}
          />
        </div>
        {([0, 1] as const).map((thumb) => (
          <div
            key={thumb}
            role="slider"
            tabIndex={0}
            aria-label={`${label}, ${thumb === 0 ? "from" : "to"}`}
            aria-valuemin={thumb === 0 ? min : lo}
            aria-valuemax={thumb === 0 ? hi : max}
            aria-valuenow={value[thumb]}
            aria-valuetext={format(value[thumb])}
            onKeyDown={(event) => onKeyDown(thumb, event)}
            className="absolute block size-4 -translate-x-1/2 cursor-grab rounded-full border border-foreground/50 bg-background shadow-sm transition-[box-shadow] hover:ring-4 hover:ring-foreground/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-foreground/20 active:cursor-grabbing"
            // The upper thumb goes on top unless both sit at the right end,
            // so the lower one can still be dragged out.
            style={{ left: `${percent(value[thumb])}%`, zIndex: thumb === 1 && hi < max ? 2 : 1 }}
          />
        ))}
      </div>

      <div className="flex justify-between text-[10px] tabular-nums text-zinc-500">
        <span>{format(min)}</span>
        <span>{format(max)}</span>
      </div>

      {/* Only a narrowed end is submitted; an open end means "any". */}
      {!open[0] && <input type="hidden" name={names[0]} value={lo} />}
      {!open[1] && <input type="hidden" name={names[1]} value={hi} />}
    </div>
  )
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
