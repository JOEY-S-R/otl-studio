import type { Layer, Point } from './project'
export const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n))
export const round = (n: number) => Math.round(n * 100) / 100
export function rotate(x: number, y: number, degrees: number) {
  const a = (degrees * Math.PI) / 180
  return {
    x: x * Math.cos(a) - y * Math.sin(a),
    y: x * Math.sin(a) + y * Math.cos(a),
  }
}
export function resize(layer: Layer, delta: Point, handle: string): Layer {
  const { geometry: g, transform: t } = layer
  const d = rotate(delta.x, delta.y, -t.rotation)
  const line = g.kind === 'line'
  const sx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0
  const sy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0
  const w = line ? g.width + sx * d.x : Math.max(1, g.width + sx * d.x)
  const h = line ? g.height + sy * d.y : Math.max(1, g.height + sy * d.y)
  const shift = rotate(
    (sx * (w - g.width)) / 2,
    (sy * (h - g.height)) / 2,
    t.rotation,
  )
  const width = round(Math.abs(w)),
    height = round(Math.abs(h))
  return {
    ...layer,
    geometry: { ...g, width, height, rising: g.rising !== w * h < 0 },
    transform: {
      ...t,
      x: round(t.x + shift.x + (g.width - width) / 2),
      y: round(t.y + shift.y + (g.height - height) / 2),
    },
  }
}
