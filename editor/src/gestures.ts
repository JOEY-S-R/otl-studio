import { useRef, type PointerEvent } from 'react'
import type { Point } from './project'
import { clamp } from './geometry'

type Event = PointerEvent<SVGSVGElement>
type View = { pan: Point; zoom: number }
type Finger = { start: Point; now: Point }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
function pair(fingers: Map<number, Finger>) {
  const [a, b] = [...fingers.values()].map((f) => f.now)
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    span: Math.max(1, distance(a, b)),
  }
}
type TouchSession = {
  fingers: Map<number, Finger>
  start: number
  count: number
  tap: boolean
  released: boolean
  base?: ReturnType<typeof pair> & View
}
export function useGestures(
  view: View,
  navigate: (v: View) => void,
  travel: (redo: boolean) => void,
  cancel: () => void,
) {
  const touch = useRef<TouchSession | null>(null)
  const pen = useRef<number | null>(null)
  const ignoreUntil = useRef(0)
  function point(e: Event) {
    const r = e.currentTarget.getBoundingClientRect()
    return {
      x: e.clientX - r.left - r.width / 2,
      y: e.clientY - r.top - r.height / 2,
    }
  }
  function down(e: Event) {
    if (e.pointerType === 'pen') {
      pen.current = e.pointerId
      if (touch.current) {
        cancel()
        touch.current = null
      }
      return false
    }
    if (e.pointerType !== 'touch')
      return !!touch.current || pen.current !== null
    if (
      pen.current !== null ||
      performance.now() < ignoreUntil.current ||
      Math.max(e.width, e.height) > 65
    )
      return true
    const p = point(e)
    const t: TouchSession = touch.current ?? {
      fingers: new Map(),
      start: e.timeStamp,
      count: 0,
      tap: true,
      released: false,
    }
    touch.current = t
    t.fingers.set(e.pointerId, { start: p, now: p })
    e.currentTarget.setPointerCapture(e.pointerId)
    t.count++
    if (t.count === 1) return false
    if (t.released || t.count > 3 || e.timeStamp - t.start > 160) t.tap = false
    if (t.count === 2) {
      cancel()
      t.base = { ...view, ...pair(t.fingers) }
    }
    return true
  }
  function move(e: Event) {
    if (e.pointerType !== 'touch') return false
    const t = touch.current,
      f = t?.fingers.get(e.pointerId)
    if (!t || !f) return true
    f.now = point(e)
    if (distance(f.start, f.now) > 8) t.tap = false
    const b = t.base
    if (b && t.count === 2 && !t.released) {
      const p = pair(t.fingers)
      if (Math.abs(p.span - b.span) > 8 || distance(p, b) > 6) t.tap = false
      if (!t.tap) {
        const zoom = clamp((b.zoom * p.span) / b.span, 0.2, 24)
        navigate({
          zoom,
          pan: {
            x: p.x + ((b.pan.x - b.x) * zoom) / b.zoom,
            y: p.y + ((b.pan.y - b.y) * zoom) / b.zoom,
          },
        })
      }
    }
    return t.count > 1
  }
  function end(e: Event, aborted = false) {
    if (e.pointerType === 'pen' && e.pointerId === pen.current) {
      pen.current = null
      ignoreUntil.current = performance.now() + 250
    }
    if (e.pointerType !== 'touch') return false
    const t = touch.current
    if (!t?.fingers.has(e.pointerId)) return true
    if (aborted) t.tap = false
    else move(e)
    t.released = true
    t.fingers.delete(e.pointerId)
    if (!t.fingers.size) {
      touch.current = null
      if (t.count > 1 && t.tap && e.timeStamp - t.start <= 300)
        travel(t.count === 3)
    }
    return t.count > 1
  }
  return { down, move, end }
}
