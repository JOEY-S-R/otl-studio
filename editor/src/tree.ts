import { shape, type Layer, type Point, type Box } from './project'

export const identity = () => new DOMMatrix()
export function anchor(l: Layer) {
  const { width, height } = l.geometry
  const a = l.transform.anchor ?? { x: 0.5, y: 0.5 }
  return { x: a.x * width, y: a.y * height }
}
export function linear(l: Layer) {
  return new DOMMatrix([...(l.transform.matrix ?? [1, 0, 0, 1]), 0, 0])
}
export function placement(l: Layer) {
  const t = l.transform,
    a = anchor(l)
  return identity()
    .translate(t.x, t.y)
    .multiply(linear(l))
    .translate(a.x, a.y)
    .rotate(t.rotation)
    .translate(-a.x, -a.y)
}
export function content(l: Layer) {
  const g = l.geometry,
    b = g.box
  return b
    ? identity()
        .scale(g.width / b[2], g.height / b[3])
        .translate(-b[0], -b[1])
    : identity()
}
export function vector(m: DOMMatrix, x: number, y: number) {
  return { x: m.a * x + m.c * y, y: m.b * x + m.d * y }
}
export function shift(l: Layer, x: number, y: number): Layer {
  const t = l.transform
  return { ...l, transform: { ...t, x: t.x + x, y: t.y + y } }
}
export function reanchor(l: Layer, anchor: Point) {
  const next = { ...l, transform: { ...l.transform, anchor } }
  const before = placement(l),
    after = placement(next)
  return shift(next, before.e - after.e, before.f - after.f)
}
// Precompose a change of parent while retaining the editable rotation.
export function reparent(l: Layer, m: DOMMatrix): Layer {
  const t = l.transform,
    origin = m.transformPoint(t),
    basis = m.multiply(linear(l))
  return {
    ...l,
    transform: {
      ...t,
      x: origin.x,
      y: origin.y,
      matrix: [basis.a, basis.b, basis.c, basis.d],
    },
  }
}
export type Entry = {
  layer: Layer
  parent?: Layer
  ancestors: string[]
  space: DOMMatrix
  locked: boolean
  visible: boolean
}
export function indexTree(layers: Layer[]) {
  const map = new Map<string, Entry>()
  function visit(
    list: Layer[],
    space: DOMMatrix,
    ancestors: string[],
    parent?: Entry,
  ) {
    for (const layer of list) {
      const entry = {
        layer,
        parent: parent?.layer,
        ancestors,
        space,
        locked: layer.locked || !!parent?.locked,
        visible: layer.visible && (parent?.visible ?? true),
      }
      map.set(layer.id, entry)
      if (layer.children)
        visit(
          layer.children,
          space.multiply(placement(layer)).multiply(content(layer)),
          [...ancestors, layer.id],
          entry,
        )
    }
  }
  visit(layers, identity(), [])
  return map
}
export function corners(l: Layer, space = identity()) {
  const m = space.multiply(placement(l)),
    { width: x, height: y } = l.geometry
  return [
    { x: 0, y: 0 },
    { x, y: 0 },
    { x, y },
    { x: 0, y },
  ].map((p) => m.transformPoint(p))
}
export function bounds(points: Point[]): Box {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y)
  const x = Math.min(...xs),
    y = Math.min(...ys)
  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y]
}
export function extent(list: Layer[]): Box {
  const [x, y, w, h] = bounds(list.flatMap((l) => corners(l)))
  return [x, y, w || 1, h || 1]
}
export function group(children: Layer[], name = 'Group'): Layer {
  const box = extent(children)
  const l = shape('rectangle', name, ...box, 'none', 0)
  return { ...l, geometry: { ...l.geometry, kind: 'group', box }, children }
}
// Refit a changed group's selection frame without moving its content.
function refit(l: Layer, children: Layer[]): Layer {
  if (!children.length) return { ...l, children }
  const g = l.geometry,
    b = g.box!,
    box = extent(children)
  if (box.every((v, i) => v === b[i])) return { ...l, children }
  const next = {
    ...l,
    children,
    geometry: {
      ...g,
      box,
      width: (g.width * box[2]) / b[2],
      height: (g.height * box[3]) / b[3],
    },
  }
  const m = placement(l).multiply(content(l)),
    n = placement(next).multiply(content(next))
  return shift(next, m.e - n.e, m.f - n.f)
}
export function rewrite(
  list: Layer[],
  change: (l: Layer) => Layer[] | undefined,
): Layer[] {
  const result = list.flatMap((l) => {
    const replacement = change(l)
    if (replacement) return replacement
    if (!l.children) return [l]
    const children = rewrite(l.children, change)
    return [children === l.children ? l : refit(l, children)]
  })
  return result.length === list.length && result.every((l, i) => l === list[i])
    ? list
    : result
}
export function replace(list: Layer[], layers: Layer[]) {
  const patch = new Map(layers.map((l) => [l.id, l]))
  return rewrite(list, (l) =>
    patch.has(l.id) ? [patch.get(l.id)!] : undefined,
  )
}
export function clone(l: Layer): Layer {
  return {
    ...l,
    id: crypto.randomUUID(),
    ...(l.children ? { children: l.children.map(clone) } : {}),
  }
}
export function ungroup(l: Layer) {
  const m = placement(l).multiply(content(l))
  return l.children!.map((child) => ({
    ...reparent(child, m),
    visible: child.visible && l.visible,
    style: { ...child.style, opacity: child.style.opacity * l.style.opacity },
  }))
}
export function reorder(
  list: Layer[],
  from: Entry,
  to: Entry,
  position: 'above' | 'below' | 'inside',
) {
  if (
    from.locked ||
    to.locked ||
    to.layer === from.layer ||
    to.ancestors.includes(from.layer.id)
  )
    return list
  const inside = position === 'inside' && to.layer.children
  const space = inside
    ? to.space.multiply(placement(to.layer)).multiply(content(to.layer))
    : to.space
  const moved =
    !inside && from.parent === to.parent
      ? from.layer
      : reparent(from.layer, space.inverse().multiply(from.space))
  const rest = rewrite(list, (l) => (l.id === from.layer.id ? [] : undefined))
  return rewrite(rest, (l) =>
    l.id !== to.layer.id
      ? undefined
      : inside
        ? [refit(l, [...l.children!, moved])]
        : position === 'above'
          ? [l, moved]
          : [moved, l],
  )
}
export function worldBox(e: Entry) {
  return bounds(corners(e.layer, e.space))
}
export function moveWorld(e: Entry, x: number, y: number) {
  const delta = vector(e.space.inverse(), x, y)
  return shift(e.layer, delta.x, delta.y)
}
export function align(entries: Entry[], axis: 0 | 1, mode: number) {
  const items = entries
    .map((e) => {
      const box = worldBox(e)
      return { e, pos: box[axis], size: box[axis + 2] }
    })
    .sort((a, b) => a.pos - b.pos)
  const min = items[0].pos,
    max = Math.max(...items.map((i) => i.pos + i.size))
  const last = items.at(-1)!
  const gap =
    (last.pos + last.size - min - items.reduce((s, i) => s + i.size, 0)) /
    (items.length - 1)
  let cursor = min
  return items.map(({ e, pos, size }) => {
    const delta = (mode === 2 ? cursor : min + (max - min - size) * mode) - pos
    cursor += size + gap
    return moveWorld(e, axis ? 0 : delta, axis ? delta : 0)
  })
}
export function snap(
  entries: Entry[],
  others: Entry[],
  width: number,
  height: number,
  x: number,
  y: number,
  threshold: number,
) {
  const points = entries.flatMap((e) => corners(e.layer, e.space))
  const box = bounds(points)
  const candidates: Box[] = [
    [0, 0, width, height],
    ...others
      .filter(
        (o) =>
          o.visible &&
          !entries.some(
            (e) =>
              e === o ||
              e.ancestors.includes(o.layer.id) ||
              o.ancestors.includes(e.layer.id),
          ),
      )
      .map(worldBox),
  ]
  const delta = [x, y],
    guides: (number | undefined)[] = []
  for (const axis of [0, 1] as const) {
    let best = threshold
    for (const other of candidates)
      for (const edge of [0, 0.5, 1]) {
        const target = other[axis] + edge * other[axis + 2]
        for (const source of [0, 0.5, 1]) {
          const offset = target - box[axis] - source * box[axis + 2]
          const gap = Math.abs(offset - (axis ? y : x))
          if (gap < best) {
            best = gap
            delta[axis] = offset
            guides[axis] = target
          }
        }
      }
  }
  return { delta, guides }
}
