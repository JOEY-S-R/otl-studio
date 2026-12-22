import { evaluate, type Layer, type Project } from './project'
import { placement, content, type Entry } from './tree'

function Primitive({ layer, hit = false }: { layer: Layer; hit?: boolean }) {
  const { kind, width: w, height: h, rising, rx, ry, d } = layer.geometry
  const p = hit
    ? {
        pointerEvents: 'stroke',
        stroke: 'transparent',
        strokeWidth: 18,
        vectorEffect: 'non-scaling-stroke',
        fill: 'none',
      }
    : {}
  if (kind === 'path')
    return <path d={d} transform={content(layer).toString()} {...p} />
  if (kind === 'rectangle')
    return <rect width={w} height={h} rx={rx} ry={ry} {...p} />
  if (kind === 'ellipse')
    return <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...p} />
  return <line y1={rising ? h : 0} x2={w} y2={rising ? 0 : h} {...p} />
}
export function Artwork({
  project,
  frame,
  interactive = false,
}: {
  project: Project
  frame: number
  interactive?: boolean
}) {
  function render(l: Layer, parentLocked = false): React.ReactNode {
    if (!l.visible) return null
    const locked = parentLocked || l.locked
    return (
      <g
        key={l.id}
        data-id={l.id}
        transform={placement(l).toString()}
        {...(l.children ? { opacity: l.style.opacity } : l.style)}
        pointerEvents={locked ? 'none' : undefined}
      >
        {l.children ? (
          <g transform={content(l).toString()}>
            {l.children.map((child) => render(child, locked))}
          </g>
        ) : (
          <>
            <Primitive layer={l} />
            {interactive && !locked && <Primitive layer={l} hit />}
          </>
        )}
      </g>
    )
  }
  return (
    <svg
      width={project.width}
      height={project.height}
      overflow="hidden"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="100%" height="100%" fill={project.background} />
      {evaluate(project, frame).map((l) => render(l))}
    </svg>
  )
}
export function Selection({
  entry,
  scale,
  single,
}: {
  entry: Entry
  scale: number
  single: boolean
}) {
  const { layer, space } = entry
  const m = space.multiply(placement(layer))
  const { width: w, height: h, rising, kind } = layer.geometry
  const width = w * scale * Math.hypot(m.a, m.b),
    height = h * scale * Math.hypot(m.c, m.d)
  const line = kind === 'line'
  const hitSize = Math.min(26, Math.max(8, Math.min(width, height) * 0.65))
  const handles = line
    ? rising
      ? ['sw', 'ne']
      : ['nw', 'se']
    : [
        'nw',
        'ne',
        'sw',
        'se',
        ...(width > 60 ? ['n', 's'] : []),
        ...(height > 60 ? ['e', 'w'] : []),
      ]
  return (
    <g stroke="#087bec" strokeWidth="1.5" data-selection={layer.id}>
      {line ? (
        <line
          transform={m.toString()}
          y1={rising ? h : 0}
          x2={w}
          y2={rising ? 0 : h}
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      ) : (
        <rect
          width={w}
          height={h}
          transform={m.toString()}
          vectorEffect="non-scaling-stroke"
          fill="none"
          pointerEvents="none"
        />
      )}
      {single &&
        handles.map((k) => {
          const p = m.transformPoint({
            x: k.includes('w') ? 0 : k.includes('e') ? w : w / 2,
            y: k.includes('n') ? 0 : k.includes('s') ? h : h / 2,
          })
          return (
            <g
              key={k}
              data-handle={k}
              transform={`translate(${p.x} ${p.y}) scale(${1 / scale})`}
              style={{ cursor: k + '-resize' }}
            >
              <rect
                x={-hitSize / 2}
                y={-hitSize / 2}
                width={hitSize}
                height={hitSize}
                fill="transparent"
                stroke="none"
              />
              <rect x="-4" y="-4" width="8" height="8" rx="1" fill="white" />
            </g>
          )
        })}
    </g>
  )
}
