import { useState, type PointerEvent } from 'react'
import {
  Circle,
  Square,
  Slash,
  Eye,
  EyeOff,
  LockKeyhole,
  LockKeyholeOpen,
  Layers,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Clock3,
  PenLine,
  Move,
  Paintbrush,
} from 'lucide-react'
import type { Project, Layer } from './project'
import { clamp, round } from './geometry'

export const icons = { ellipse: Circle, rectangle: Square, line: Slash }
type Props = {
  project: Project
  selected?: Layer
  select: (id: string) => void
  update: (l: Layer) => void
}
function color(l: Layer) {
  return l.geometry.kind !== 'line' &&
    l.style.fill !== 'none' &&
    l.style.fill !== '#222222'
    ? l.style.fill
    : '#98A6BE'
}
export function LayerList({ project, selected, select, update }: Props) {
  const [rename, setRename] = useState('')
  return (
    <aside>
      <h2>
        <Layers />
        Layers<span className="badge">{project.layers.length}</span>
      </h2>
      <div className="list">
        {project.layers
          .slice()
          .reverse()
          .map((l) => {
            const Icon = icons[l.geometry.kind],
              Visibility = l.visible ? Eye : EyeOff,
              Lock = l.locked ? LockKeyhole : LockKeyholeOpen
            return (
              <div
                key={l.id}
                className={
                  'row ' +
                  (l === selected ? 'chosen ' : '') +
                  (!l.visible ? 'hidden' : '')
                }
              >
                <button
                  className="name"
                  onClick={() => select(l.id)}
                  onDoubleClick={() => setRename(l.id)}
                >
                  <Icon color={color(l)} />
                  {rename !== l.id && <span>{l.name}</span>}
                </button>
                {rename === l.id && (
                  <input
                    autoFocus
                    maxLength={128}
                    defaultValue={l.name}
                    onFocus={(e) => e.target.select()}
                    onBlur={(e) => {
                      update({ ...l, name: e.target.value.trim() || l.name })
                      setRename('')
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                      if (e.key === 'Escape') setRename('')
                    }}
                  />
                )}
                <button
                  title={(l.visible ? 'Hide ' : 'Show ') + l.name}
                  onClick={() => update({ ...l, visible: !l.visible })}
                >
                  <Visibility />
                </button>
                <button
                  title={(l.locked ? 'Unlock ' : 'Lock ') + l.name}
                  className={l.locked ? '' : 'dim'}
                  onClick={() => update({ ...l, locked: !l.locked })}
                >
                  <Lock />
                </button>
              </div>
            )
          })}
        {!project.layers.length && <p>Draw a shape to add a layer.</p>}
      </div>
    </aside>
  )
}
function NumberBox({
  label,
  value,
  change,
  min = -1e6,
  max = 1e6,
  unit = '',
}: {
  label: string
  value: number
  change: (n: number) => void
  min?: number
  max?: number
  unit?: string
}) {
  const [draft, set] = useState<string>()
  return (
    <label className="box">
      {label}
      <input
        type="number"
        step="any"
        min={min}
        max={max}
        aria-label={
          unit === '%'
            ? 'Opacity'
            : unit === 'px'
              ? 'Stroke width'
              : unit === '°'
                ? 'Rotation'
                : label
        }
        value={draft ?? value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          set(e.target.value)
          if (e.target.value !== '')
            change(round(clamp(+e.target.value, min, max)))
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={() => set(undefined)}
      />
      {unit}
    </label>
  )
}
export function Inspector({ selected: l, update, project }: Props) {
  if (!l)
    return (
      <aside>
        <h2>Properties</h2>
        <section>
          <h3>Composition</h3>
          {project.width} × {project.height} px
          <p>Select a layer to edit its properties.</p>
        </section>
      </aside>
    )
  const g = l.geometry,
    t = l.transform,
    s = l.style,
    Icon = icons[g.kind]
  const style = (changes: Partial<Layer['style']>) => {
    update({ ...l, style: { ...s, ...changes } })
  }
  function paint(key: 'fill' | 'stroke') {
    const hex = s[key] === 'none' ? '#ffb52e' : s[key]
    return (
      <div className="paint">
        <div className="box">
          <input
            aria-label={key + ' colour'}
            type="color"
            value={hex}
            onChange={(e) => style({ [key]: e.target.value })}
          />
          <input
            aria-label={key + ' hex'}
            key={hex}
            defaultValue={hex.toUpperCase()}
            maxLength={7}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            onBlur={(e) => {
              const digits = e.target.value.replace(/^#/, '')
              if (/^[a-f0-9]{6}$/i.test(digits)) style({ [key]: '#' + digits })
              else e.target.value = hex.toUpperCase()
            }}
          />
        </div>
      </div>
    )
  }
  return (
    <aside>
      <h2>Properties</h2>
      <section className="title">
        <Icon color={color(l)} />
        <input
          aria-label="Layer name"
          maxLength={128}
          key={l.id + l.name}
          defaultValue={l.name}
          onBlur={(e) => {
            e.target.value = e.target.value.trim() || l.name
            update({ ...l, name: e.target.value })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
        {l.locked ? <LockKeyhole /> : <PenLine />}
      </section>
      <fieldset disabled={l.locked} key={l.id}>
        <section>
          <h3>
            <Move />
            Transform
          </h3>
          <small>Position</small>
          <div className="pair">
            {(['x', 'y'] as const).map((k) => (
              <NumberBox
                key={k}
                label={k.toUpperCase()}
                value={t[k]}
                change={(v) => update({ ...l, transform: { ...t, [k]: v } })}
              />
            ))}
          </div>
          <small>Dimensions</small>
          <div className="pair">
            {(['width', 'height'] as const).map((k) => (
              <NumberBox
                key={k}
                label={k === 'width' ? 'W' : 'H'}
                value={g[k]}
                min={g.kind === 'line' ? 0 : 1}
                change={(v) => update({ ...l, geometry: { ...g, [k]: v } })}
              />
            ))}
          </div>
          <div className="pair">
            <div>
              <small>Rotation</small>
              <NumberBox
                label="↻"
                unit="°"
                value={t.rotation}
                change={(rotation) =>
                  update({ ...l, transform: { ...t, rotation } })
                }
              />
            </div>
            <div>
              <small>Opacity</small>
              <NumberBox
                label=""
                unit="%"
                min={0}
                max={100}
                value={round(s.opacity * 100)}
                change={(v) => style({ opacity: v / 100 })}
              />
            </div>
          </div>
        </section>
        <section>
          <h3>
            <Paintbrush />
            Appearance
          </h3>
          {g.kind !== 'line' && (
            <>
              <small>
                Fill{' '}
                <input
                  aria-label="Enable fill"
                  type="checkbox"
                  checked={s.fill !== 'none'}
                  onChange={(e) =>
                    style({ fill: e.target.checked ? '#FFB52E' : 'none' })
                  }
                />
              </small>
              {s.fill !== 'none' && paint('fill')}
            </>
          )}
          <small>Stroke</small>
          <div className="stroke">
            {paint('stroke')}
            <NumberBox
              label=""
              unit="px"
              min={0}
              value={s.strokeWidth}
              change={(strokeWidth) => style({ strokeWidth })}
            />
          </div>
        </section>
      </fieldset>
    </aside>
  )
}
export function Timeline({
  project,
  selected,
  select,
  frame,
  seek,
}: Props & { frame: number; seek: (n: number) => void }) {
  const { fps, frames } = project,
    duration = frames / fps
  const seconds = Math.floor(frame / fps)
  const ticks = Math.min(10, Math.ceil(duration))
  const pad = (n: number) => String(n).padStart(2, '0')
  function scrub(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    seek(
      clamp(
        Math.round(((e.clientX - r.left) / r.width) * frames),
        0,
        frames - 1,
      ),
    )
  }
  return (
    <footer>
      <div className="transport">
        <h2>
          <Clock3 />
          Timeline
        </h2>
        <i />
        <b>
          {pad(Math.floor(seconds / 3600))}:{pad(Math.floor(seconds / 60) % 60)}
          :{pad(seconds % 60)}:{pad(frame % fps)}
        </b>
        <button title="First frame" onClick={() => seek(0)}>
          <ChevronFirst />
        </button>
        <button
          title="Previous frame"
          onClick={() => seek(Math.max(0, frame - 1))}
        >
          <ChevronLeft />
        </button>
        <button
          title="Next frame"
          onClick={() => seek(Math.min(frames - 1, frame + 1))}
        >
          <ChevronRight />
        </button>
        <button title="Last frame" onClick={() => seek(frames - 1)}>
          <ChevronLast />
        </button>
        <div className="spacer" />
        {duration.toFixed(2)} s<i />
        {fps} fps
      </div>
      <div className="tracks">
        <div className="ruler">
          <div>Layer</div>
          <div
            className="ticks"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              scrub(e)
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e)
            }}
          >
            {Array.from({ length: ticks + 1 }, (_, i) => (
              <span key={i}>{round((i * duration) / ticks)}s</span>
            ))}
          </div>
        </div>
        <div className="lanes">
          {project.layers
            .slice()
            .reverse()
            .map((l) => {
              const Icon = icons[l.geometry.kind]
              return (
                <button
                  key={l.id}
                  className={
                    'lane ' +
                    (l === selected ? 'chosen ' : '') +
                    (!l.visible ? 'hidden' : '')
                  }
                  onClick={() => select(l.id)}
                >
                  <span>
                    <Icon color={color(l)} />
                    <span>{l.name}</span>
                  </span>
                  <div style={{ color: color(l) }} />
                </button>
              )
            })}
        </div>
        <div className="needle">
          <div style={{ left: (frame / frames) * 100 + '%' }} />
        </div>
      </div>
    </footer>
  )
}
