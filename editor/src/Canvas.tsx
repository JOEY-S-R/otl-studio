import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { useGestures } from './gestures'
import { indexTree, moveWorld, replace, snap, vector, type Entry } from './tree'
import { Magnet, Minus, Plus, Scan } from 'lucide-react'
import { Artwork, Selection } from './Artwork'
import {
  shape,
  type Kind,
  type Project,
  type Layer,
  type Point,
} from './project'
import { clamp, resize } from './geometry'

export type Tool = Kind | 'select' | 'hand'
type Gesture = {
  id: number
  start: Point
  pan: Point
  layer?: Layer
  handle?: string
  targets?: Entry[]
  toggle?: boolean
  draw?: boolean
}
type Props = {
  project: Project
  frame: number
  tool: Tool
  selected?: Layer
  select: (id?: string, toggle?: boolean) => void
  index: Map<string, Entry>
  entries: Entry[]
  expanded: Set<string>
  multi: boolean
  ratio: boolean
  updateMany: (layers: Layer[]) => void
  add: (l: Layer) => void
  travel: (redo: boolean) => void
  done: () => void
}
const origin = { x: 0, y: 0 }
export function Canvas({
  project,
  frame,
  tool,
  selected,
  select,
  updateMany,
  index,
  entries,
  expanded,
  multi,
  ratio,
  add,
  travel,
  done,
}: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const [size, setSize] = useState({ w: 1, h: 1 })
  const [pan, setPan] = useState(origin)
  const [zoom, setZoom] = useState(1)
  // Only release commits a layer. Multi-touch discards the single-pointer preview.
  const [draft, setDraft] = useState<Layer[]>()
  const [magnet, setMagnet] = useState(false)
  const [guides, setGuides] = useState<(number | undefined)[]>([])
  function cancel() {
    const a = gesture.current
    if (a && !a.layer) setPan(a.pan)
    gesture.current = null
    setDraft(undefined)
    setGuides([])
  }
  const gestures = useGestures(
    { pan: gesture.current?.pan ?? pan, zoom },
    (v) => {
      setPan(v.pan)
      setZoom(v.zoom)
    },
    travel,
    cancel,
  )
  const display = draft
    ? {
        ...project,
        layers: gesture.current?.draw
          ? [...project.layers, ...draft]
          : replace(project.layers, draft),
      }
    : project
  const live = draft ? indexTree(display.layers) : index
  const highlighted = draft ? draft.map((l) => live.get(l.id)!) : entries
  const fit = Math.max(
    0.001,
    Math.min((size.w - 68) / project.width, (size.h - 68) / project.height),
  )
  const scale = fit * zoom
  const left = (size.w - project.width * scale) / 2 + pan.x
  const top = (size.h - project.height * scale) / 2 + pan.y
  function magnify(ratio: number, x = 0, y = 0) {
    const next = clamp(zoom * ratio, 0.2, 24)
    setPan({
      x: x + ((pan.x - x) * next) / zoom,
      y: y + ((pan.y - y) * next) / zoom,
    })
    setZoom(next)
  }
  useLayoutEffect(() => {
    const svg = ref.current!
    const observer = new ResizeObserver(([e]) =>
      setSize({ w: e.contentRect.width, h: e.contentRect.height }),
    )
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    const svg = ref.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      if (gesture.current) return
      const r = svg.getBoundingClientRect()
      magnify(
        Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)),
        e.clientX - r.left - r.width / 2,
        e.clientY - r.top - r.height / 2,
      )
    }
    svg.addEventListener('wheel', wheel, { passive: false })
    return () => svg.removeEventListener('wheel', wheel)
  })
  function down(e: PointerEvent<SVGSVGElement>) {
    if (e.button > 1 || gestures.down(e) || gesture.current) return
    if (document.activeElement instanceof HTMLInputElement)
      document.activeElement.blur()
    const svg = e.currentTarget,
      r = svg.getBoundingClientRect()
    const start = { x: e.clientX, y: e.clientY }
    const target = e.target as SVGElement
    const handle = target.closest<SVGElement>('[data-handle]')?.dataset.handle
    const id = target.closest<SVGElement>('[data-id]')?.dataset.id
    const action: Gesture = { id: e.pointerId, start, pan }
    if (tool === 'select' && e.button === 0) {
      const hit = id ? index.get(id) : undefined
      const collapsed = hit?.ancestors.find((key) => !expanded.has(key))
      const entry =
        handle && selected
          ? index.get(selected.id)
          : collapsed
            ? index.get(collapsed)
            : hit
      const layer = entry?.layer
      if (!entry || !layer || entry.locked) {
        if (e.pointerType !== 'touch') select(undefined)
        return
      }
      const targets =
        !handle && entries.includes(entry) && entries.every((e) => !e.locked)
          ? entries
          : [entry]
      Object.assign(action, {
        layer,
        handle,
        targets,
        toggle: multi || e.shiftKey || e.ctrlKey || e.metaKey,
      })
    } else if (tool !== 'hand' && tool !== 'select' && e.button === 0) {
      const x = Math.round((start.x - r.left - left) / scale),
        y = Math.round((start.y - r.top - top) / scale)
      if (x < 0 || y < 0 || x > project.width || y > project.height) return
      const prefix = tool[0].toUpperCase() + tool.slice(1)
      let n = 1
      while (project.layers.some((l) => l.name === prefix + ' ' + n)) n++
      action.layer = shape(
        tool,
        prefix + ' ' + n,
        x,
        y,
        0,
        0,
        tool === 'line' ? 'none' : '#FFB52E',
      )
      action.draw = true
      setDraft([action.layer])
    }
    gesture.current = action
    svg.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<SVGSVGElement>, end = false) {
    if (end ? gestures.end(e) : gestures.move(e)) return
    const a = gesture.current
    if (!a || e.pointerId !== a.id) {
      if (end && e.pointerType === 'touch' && tool === 'select' && !a)
        select(undefined)
      return
    }
    function preview(layer: Layer) {
      if (!end) setDraft([layer])
      else if (a?.draw) add(layer)
      else {
        select(layer.id)
        updateMany([layer])
      }
    }
    const dx = e.clientX - a.start.x,
      dy = e.clientY - a.start.y
    const x = Math.round(dx / scale),
      y = Math.round(dy / scale)
    const l = a.layer
    if (!l) setPan({ x: a.pan.x + dx, y: a.pan.y + dy })
    else if (!a.draw && end && Math.hypot(dx, dy) < 2) select(l.id, a.toggle)
    else if (a.draw) {
      const line = l.geometry.kind === 'line'
      const tap = end && Math.hypot(dx, dy) < 4
      preview({
        ...l,
        transform: {
          ...l.transform,
          x: l.transform.x + Math.min(0, x),
          y: l.transform.y + Math.min(0, y),
        },
        geometry: {
          ...l.geometry,
          width: tap ? 480 : Math.max(line ? 0 : 1, Math.abs(x)),
          height: tap ? (line ? 0 : 320) : Math.max(line ? 0 : 1, Math.abs(y)),
          rising: line && x * y < 0,
        },
      })
    } else if (a.handle) {
      const delta = vector(a.targets![0].space.inverse(), x, y)
      preview(resize(l, delta, a.handle, ratio || e.shiftKey))
    } else {
      const targets = a.targets!
      const result = magnet
        ? snap(
            targets,
            [...index.values()],
            project.width,
            project.height,
            x,
            y,
            6 / scale,
          )
        : { delta: [x, y], guides: [] }
      const changed = targets.map((target) =>
        moveWorld(target, result.delta[0], result.delta[1]),
      )
      if (end) {
        if (targets.length === 1) select(l.id)
        updateMany(changed)
      } else {
        setDraft(changed)
        setGuides(result.guides)
      }
    }
    if (end) {
      gesture.current = null
      setDraft(undefined)
      setGuides([])
      if (a.draw) done()
    }
  }
  function abort(e: PointerEvent<SVGSVGElement>) {
    if (!gestures.end(e, true) && gesture.current?.id === e.pointerId) cancel()
  }
  return (
    <main>
      <svg
        ref={ref}
        className={'stage ' + tool}
        onPointerDown={down}
        onPointerMove={(e) => move(e)}
        onPointerUp={(e) => move(e, true)}
        onPointerCancel={abort}
        onLostPointerCapture={abort}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${left} ${top}) scale(${scale})`}>
          <Artwork project={display} frame={frame} interactive />
          {tool === 'select' &&
            highlighted.map(
              (entry) =>
                entry?.visible &&
                !entry.locked && (
                  <Selection
                    key={entry.layer.id}
                    entry={entry}
                    scale={scale}
                    single={highlighted.length === 1}
                  />
                ),
            )}
          <g stroke="#ED4984" pointerEvents="none" strokeWidth={1.5 / scale}>
            {guides[0] !== undefined && (
              <line x1={guides[0]} x2={guides[0]} y2={project.height} />
            )}
            {guides[1] !== undefined && (
              <line y1={guides[1]} y2={guides[1]} x2={project.width} />
            )}
          </g>
        </g>
      </svg>
      <div className="viewbar">
        <span>
          {project.width} × {project.height}
        </span>
        <i /> {project.fps} fps
        <div className="spacer" />
        <button
          title="Snapping"
          aria-pressed={magnet}
          onClick={() => setMagnet(!magnet)}
        >
          <Magnet />
        </button>
        <i />
        <button title="Zoom out" onClick={() => magnify(0.8)}>
          <Minus />
        </button>
        <span className="zoom">{Math.round(scale * 1000) / 10}%</span>
        <button title="Zoom in" onClick={() => magnify(1.25)}>
          <Plus />
        </button>
        <i />
        <button
          title="Fit to screen"
          onClick={() => {
            setZoom(1)
            setPan(origin)
          }}
        >
          <Scan /> Fit
        </button>
      </div>
    </main>
  )
}
