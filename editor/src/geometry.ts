import type { Layer, Point } from './project'
export const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n))
export const round = (n: number) => Math.round(n * 100) / 100
import { placement, shift, vector } from './tree'
export function resize(
  layer: Layer,
  delta: Point,
  handle: string,
  ratio = false,
): Layer {
  const g = layer.geometry
  const m = placement(layer)
  const d = vector(m.inverse(), delta.x, delta.y)
  const line = g.kind === 'line'
  const sx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0
  const sy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0
  let w = g.width + sx * d.x,
    h = g.height + sy * d.y
  if (ratio && g.width && g.height) {
    const k = Math.max(
      0.001,
      Math.abs(w / g.width - 1) > Math.abs(h / g.height - 1)
        ? w / g.width
        : h / g.height,
    )
    w = k * g.width
    h = k * g.height
  }
  const width = round(line ? Math.abs(w) : Math.max(0.01, w)),
    height = round(line ? Math.abs(h) : Math.max(0.01, h))
  const next = {
    ...layer,
    geometry: {
      ...g,
      width,
      height,
      rising: line ? g.rising !== w * h < 0 : g.rising,
    },
  }
  const fixed = m.transformPoint({
    x: ((1 - sx) * g.width) / 2,
    y: ((1 - sy) * g.height) / 2,
  })
  const after = placement(next).transformPoint({
    x: ((1 - (line && w < 0 ? -sx : sx)) * width) / 2,
    y: ((1 - (line && h < 0 ? -sy : sy)) * height) / 2,
  })
  return shift(next, fixed.x - after.x, fixed.y - after.y)
}
