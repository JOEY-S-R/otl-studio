import type { Project } from './project'

export const layerLimit = 1000
export const fileLimit = 4 * 1024 * 1024
export const validName = (v: unknown): v is string =>
  typeof v === 'string' &&
  v.length <= 128 &&
  !!v.trim() &&
  !/[\x00-\x1f]/.test(v)
const color = (v: unknown) =>
  typeof v === 'string' && /^#[a-fA-F0-9]{6}$/.test(v)
function check(ok: unknown, field: string): asserts ok {
  if (!ok) throw new Error('Invalid ' + field + '.')
}
function fields(
  item: unknown,
  keys: string,
  path: string,
): asserts item is Record<string, unknown> {
  check(item && typeof item === 'object' && !Array.isArray(item), path)
  const expected = keys.split(' ')
  for (const k of expected)
    check(Object.hasOwn(item as object, k), path + '.' + k)
  check(
    Object.keys(item as object).length === expected.length,
    path + ' fields',
  )
}
function number(v: unknown, lo = -1e6, hi = 1e6): v is number {
  return typeof v === 'number' && v >= lo && v <= hi
}
export function validate(p: unknown): asserts p is Project {
  fields(
    p,
    'version name width height fps frames background layers animation',
    'project',
  )
  if (p.version !== 1) throw new Error('Only OTL version 1 is supported.')
  check(validName(p.name), 'project name')
  for (const k of ['width', 'height'])
    check(Number.isInteger(p[k]) && number(p[k], 1, 16384), k)
  check(Number.isInteger(p.fps) && number(p.fps, 1, 120), 'fps')
  check(
    Number.isInteger(p.frames) && number(p.frames, 1, p.fps * 3600),
    'frames',
  )
  check(color(p.background), 'background')
  fields(p.animation, 'tracks', 'animation')
  check(
    Array.isArray(p.animation.tracks) && !p.animation.tracks.length,
    'animation (tracks must be empty)',
  )
  check(
    Array.isArray(p.layers) && p.layers.length <= layerLimit,
    'layers (maximum 1000)',
  )
  const ids = new Set<string>()
  p.layers.forEach((l, i) => {
    const path = 'layer ' + (i + 1)
    fields(l, 'id name visible locked geometry transform style', path)
    check(
      typeof l.id === 'string' &&
        /^[A-Za-z0-9_-]{1,128}$/.test(l.id) &&
        !ids.has(l.id),
      path + ' ID (must be unique)',
    )
    ids.add(l.id)
    check(validName(l.name), path + ' name')
    check(
      typeof l.visible === 'boolean' && typeof l.locked === 'boolean',
      path + ' flags',
    )
    const { geometry: g, transform: t, style: s } = l
    fields(g, 'kind width height rising', path + '.geometry')
    check(
      g.kind === 'rectangle' || g.kind === 'ellipse' || g.kind === 'line',
      path + ' shape',
    )
    check(
      typeof g.rising === 'boolean' &&
        number(g.width, 0) &&
        number(g.height, 0) &&
        (g.kind === 'line' || (g.width > 0 && g.height > 0)),
      path + ' geometry',
    )
    fields(t, 'x y rotation', path + '.transform')
    check(number(t.x) && number(t.y) && number(t.rotation), path + ' transform')
    fields(s, 'fill stroke strokeWidth opacity', path + '.style')
    check(
      (color(s.fill) || s.fill === 'none') &&
        color(s.stroke) &&
        number(s.strokeWidth, 0) &&
        number(s.opacity, 0, 1),
      path + ' style',
    )
  })
}
export async function readProject(file: File) {
  if (file.size > fileLimit) throw new Error('Project exceeds 4 MiB.')
  let project: unknown
  const source = await file.text()
  try {
    project = JSON.parse(source)
  } catch {
    throw new Error('Expected a JSON project file.')
  }
  validate(project)
  return project
}
export function download(project: Project) {
  validate(project)
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = project.name.replace(/[\\/:*?"<>|]/g, '-') + '.otl.json'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
