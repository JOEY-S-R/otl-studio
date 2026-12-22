import { pathBounds } from './svg'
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
  optional = '',
): asserts item is Record<string, unknown> {
  check(item && typeof item === 'object' && !Array.isArray(item), path)
  const expected = keys.split(' ')
  for (const k of expected)
    check(Object.hasOwn(item as object, k), path + '.' + k)
  check(
    Object.keys(item as object).every(
      (k) =>
        expected.includes(k) || optional.split(' ').filter(Boolean).includes(k),
    ),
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
  if (p.version !== 1 && p.version !== 2)
    throw new Error('Only OTL versions 1 and 2 are supported.')
  const extended = p.version === 2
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
  function visit(list: unknown[], depth: number) {
    check(depth <= 32, 'group depth')
    list.forEach((l, i) => {
      const path = 'layer ' + (i + 1)
      fields(
        l,
        'id name visible locked geometry transform style',
        path,
        extended ? 'children' : '',
      )
      check(
        typeof l.id === 'string' &&
          /^[A-Za-z0-9_-]{1,128}$/.test(l.id) &&
          !ids.has(l.id),
        path + ' ID (must be unique)',
      )
      ids.add(l.id)
      check(ids.size <= layerLimit, 'layer count')
      check(validName(l.name), path + ' name')
      check(
        typeof l.visible === 'boolean' && typeof l.locked === 'boolean',
        path + ' flags',
      )
      const { geometry: g, transform: t, style: s } = l
      fields(
        g,
        'kind width height rising',
        path + '.geometry',
        extended ? 'box d rx ry' : '',
      )
      check(
        g.kind === 'rectangle' ||
          g.kind === 'ellipse' ||
          g.kind === 'line' ||
          (extended && (g.kind === 'group' || g.kind === 'path')),
        path + ' shape',
      )
      check(
        typeof g.rising === 'boolean' &&
          number(g.width, 0) &&
          number(g.height, 0) &&
          (g.kind === 'line' || (g.width > 0 && g.height > 0)),
        path + ' geometry',
      )
      if (g.kind === 'group' || g.kind === 'path') {
        check(
          Array.isArray(g.box) &&
            g.box.length === 4 &&
            g.box.every((v) => number(v)) &&
            g.box[2] > 0 &&
            g.box[3] > 0,
          path + ' box',
        )
      } else check(!('box' in g), path + ' box')
      if (g.kind === 'group') {
        check(Array.isArray(l.children), path + ' children')
        if (l.children.length) visit(l.children, depth + 1)
      } else check(!('children' in l), path + ' children')
      if (g.kind === 'path') {
        check(typeof g.d === 'string', path + ' data')
        if (!checked.has(g)) {
          pathBounds(g.d)
          checked.add(g)
        }
      } else check(!('d' in g), path + ' data')
      for (const k of ['rx', 'ry'])
        if (k in g)
          check(g.kind === 'rectangle' && number(g[k], 0), path + ' radius')
      fields(
        t,
        'x y rotation',
        path + '.transform',
        extended ? 'matrix anchor' : '',
      )
      if ('matrix' in t) {
        const m = t.matrix
        check(
          Array.isArray(m) &&
            m.length === 4 &&
            m.every((v) => number(v)) &&
            Math.abs(m[0] * m[3] - m[1] * m[2]) > 1e-14,
          path + ' matrix',
        )
      }
      if ('anchor' in t) {
        fields(t.anchor, 'x y', path + ' anchor')
        check(number(t.anchor.x) && number(t.anchor.y), path + ' anchor')
      }
      check(
        number(t.x) && number(t.y) && number(t.rotation),
        path + ' transform',
      )
      fields(
        s,
        'fill stroke strokeWidth opacity',
        path + '.style',
        extended
          ? 'fillRule fillOpacity strokeOpacity strokeLinecap strokeLinejoin strokeMiterlimit strokeDasharray strokeDashoffset'
          : '',
      )
      for (const [k, allowed] of Object.entries({
        strokeLinecap: ['round', 'square', 'butt'],
        strokeLinejoin: ['round', 'bevel', 'miter'],
        fillRule: ['evenodd', 'nonzero'],
      })) {
        if (k in s)
          check(
            typeof s[k] === 'string' && allowed.includes(s[k]),
            path + ' ' + k,
          )
      }
      for (const k of ['strokeOpacity', 'fillOpacity'])
        if (k in s) check(number(s[k], 0, 1), path + ' ' + k)
      if ('strokeMiterlimit' in s)
        check(number(s.strokeMiterlimit, 1), path + ' miter')
      if ('strokeDashoffset' in s)
        check(number(s.strokeDashoffset), path + ' offset')
      if ('strokeDasharray' in s)
        check(
          typeof s.strokeDasharray === 'string' &&
            s.strokeDasharray.length <= 1024 &&
            s.strokeDasharray
              .split(' ')
              .every((v) => /^[0-9.e+-]+$/.test(v) && number(Number(v), 0)),
          path + ' dash pattern',
        )
      check(
        (color(s.fill) || s.fill === 'none') &&
          color(s.stroke) &&
          number(s.strokeWidth, 0) &&
          number(s.opacity, 0, 1),
        path + ' style',
      )
    })
  }
  visit(p.layers, 0)
  if (extended && new Blob([JSON.stringify(p, null, 2)]).size > fileLimit)
    throw Error('Project exceeds 4 MiB.')
}
const checked = new WeakSet<object>()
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
