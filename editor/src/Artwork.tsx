import { evaluate, type Layer, type Project } from './project'

function Primitive({ layer, hit = false }: { layer: Layer; hit?: boolean }) {
  const { kind, width: w, height: h, rising } = layer.geometry
  const p = {
    pointerEvents: layer.locked ? 'none' : hit ? 'stroke' : 'visiblePainted',
    ...(hit
      ? {
          stroke: 'transparent',
          strokeWidth: 18,
          vectorEffect: 'non-scaling-stroke',
          fill: 'none',
        }
      : {}),
  }
  if (kind === 'rectangle') return <rect width={w} height={h} {...p} />
  if (kind === 'ellipse')
    return <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...p} />
  return <line y1={rising ? h : 0} x2={w} y2={rising ? 0 : h} {...p} />
}
function placement({ geometry: g, transform: t }: Layer) {
  return `translate(${t.x} ${t.y}) rotate(${t.rotation} ${g.width / 2} ${g.height / 2})`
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
  return (
    <svg
      width={project.width}
      height={project.height}
      overflow="hidden"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="100%" height="100%" fill={project.background} />
      {evaluate(project, frame).map((l) => (
        <g
          key={l.id}
          data-id={l.id}
          transform={placement(l)}
          {...l.style}
          style={{ pointerEvents: l.locked ? 'none' : undefined }}
        >
          <Primitive layer={l} />
          {interactive && !l.locked && <Primitive layer={l} hit />}
        </g>
      ))}
    </svg>
  )
}
export function Selection({ layer, scale }: { layer: Layer; scale: number }) {
  const { width: w, height: h, rising, kind } = layer.geometry
  const line = kind === 'line'
  const hitSize = Math.min(26, Math.max(8, Math.min(w, h) * scale * 0.65))
  const handles = line
    ? rising
      ? ['sw', 'ne']
      : ['nw', 'se']
    : [
        'nw',
        'ne',
        'sw',
        'se',
        ...(w * scale > 60 ? ['n', 's'] : []),
        ...(h * scale > 60 ? ['e', 'w'] : []),
      ]
  return (
    <g transform={placement(layer)} stroke="#087bec" strokeWidth={1.5 / scale}>
      {!line && <rect width={w} height={h} fill="none" pointerEvents="none" />}
      {handles.map((k) => (
        <g
          key={k}
          data-handle={k}
          transform={`translate(${k.includes('w') ? 0 : k.includes('e') ? w : w / 2} ${k.includes('n') ? 0 : k.includes('s') ? h : h / 2}) scale(${1 / scale})`}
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
          <rect
            x="-4"
            y="-4"
            width="8"
            height="8"
            rx="1"
            fill="white"
            strokeWidth="1.5"
          />
        </g>
      ))}
    </g>
  )
}
