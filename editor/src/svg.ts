import { SVGPathData } from 'svg-pathdata'
import { shape, type Project, type Layer, type Box } from './project'
import { group, identity, reparent } from './tree'
import { clamp } from './geometry'

export function pathBounds(d: string): Box {
  if (!/^\s*[Mm]/.test(d) || !/^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+$/.test(d))
    throw Error('Invalid SVG path.')
  const path = new SVGPathData(d)
  if (
    path.commands.some((c) =>
      Object.values(c).some(
        (n) => typeof n === 'number' && !Number.isFinite(n),
      ),
    )
  )
    throw Error('Non-finite path coordinate.')
  const { minX: x, minY: y, maxX, maxY } = path.getBounds()
  if (![x, y, maxX, maxY].every(Number.isFinite))
    throw Error('Empty or invalid SVG path.')
  return [x, y, maxX - x || 1, maxY - y || 1]
}
const ns = 'http://www.w3.org/2000/svg'
const properties = [
  'fill',
  'stroke',
  'stroke-width',
  'fill-rule',
  'fill-opacity',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'opacity',
  'visibility',
  'display',
  'stroke-dasharray',
  'stroke-dashoffset',
  'color',
]
const ignored = new Set(['title', 'desc', 'metadata', 'defs'])
const supported = new Set([
  'g',
  'svg',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polygon',
  'polyline',
  'path',
])
function nameOf(el: Element, fallback: string) {
  return (
    (
      el.getAttribute('inkscape:label') ||
      el.getAttribute('serif:id') ||
      el.getAttribute('data-name') ||
      el.getAttribute('aria-label') ||
      el.querySelector(':scope > title')?.textContent ||
      el.id ||
      fallback
    )
      .replace(/[\x00-\x1f]/g, ' ')
      .trim()
      .slice(0, 128) || 'SVG'
  )
}
function matrix(value: string) {
  const g = document.createElementNS(ns, 'g')
  g.setAttribute('transform', value)
  const m = g.transform.baseVal.consolidate()?.matrix
  if (!m || !Number.isFinite(m.inverse().a))
    throw Error('Invalid or singular SVG transform.')
  return DOMMatrix.fromMatrix(m)
}
const lengths: Record<string, number> = {
  px: 1,
  pt: 96 / 72,
  pc: 16,
  in: 96,
  mm: 96 / 25.4,
  cm: 96 / 2.54,
  '': 1,
}
function length(v: string | null, base = 1) {
  if (!v) return 0
  const match = /^([+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?)([a-z%]*)$/i.exec(v.trim())
  if (!match || !(match[2] === '%' || Object.hasOwn(lengths, match[2])))
    throw Error('Unsupported length: ' + v.slice(0, 32))
  return Number(match[1]) * (match[2] === '%' ? base / 100 : lengths[match[2]])
}
export function parseSVG(source: string, filename: string, project: Project) {
  if (/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(source))
    throw Error('SVG entity declarations are not allowed.')
  const doc = new DOMParser().parseFromString(
    source.replace(/<!DOCTYPE[^>]*>/i, ''),
    'image/svg+xml',
  )
  const root = doc.documentElement
  if (root.localName !== 'svg' || doc.querySelector('parsererror'))
    throw Error('Invalid SVG document.')
  if (doc.getElementsByTagName('*').length > 10000)
    throw Error('Too many SVG elements.')
  const warnings = new Set<string>()
  const warn = (s: string) => warnings.add(s.slice(0, 70))
  const vb = root
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number)
  const [vx, vy, vw, vh] = vb ?? [
    0,
    0,
    length(root.getAttribute('width'), project.width),
    length(root.getAttribute('height'), project.height),
  ]
  if (
    vb &&
    (vb.length !== 4 || !vb.every(Number.isFinite) || vw <= 0 || vh <= 0)
  )
    throw Error('Invalid viewBox.')
  const ctx = document.createElement('canvas').getContext('2d')!
  function paint(value: string): [string, number] {
    if (value === 'none') return ['none', 1]
    if (
      !CSS.supports('color', value) ||
      /var\(|url\(|inherit|initial|unset/i.test(value)
    ) {
      warn('Unsupported paint ' + value)
      return ['none', 1]
    }
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = value
    if (/^#[a-f0-9]{6}$/i.test(ctx.fillStyle)) return [ctx.fillStyle, 1]
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    return [
      '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join(''),
      a / 255,
    ]
  }
  type Styles = Record<string, string>
  function declarations(text: string) {
    const out: Styles = {}
    for (const entry of text.split(';')) {
      const i = entry.indexOf(':')
      if (i < 0) continue
      const key = entry.slice(0, i).trim().toLowerCase(),
        value = entry.slice(i + 1).trim()
      if (properties.includes(key)) out[key] = value
      else if (
        !['fill-rendering', 'clip-rule', 'font-family', 'font-size'].includes(
          key,
        )
      )
        warn(key)
    }
    return out
  }
  const rules: { selector: string; values: Styles }[] = []
  for (const style of doc.querySelectorAll('style')) {
    const text = (style.textContent ?? '').replace(/\/\*[\s\S]*?\*\//g, '')
    if (text.includes('@')) warn('CSS at-rules')
    for (const match of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      for (const selector of match[1].split(',').map((s) => s.trim())) {
        if (/^[.#]?[\w-]+$/.test(selector) && rules.length < 256)
          rules.push({ selector, values: declarations(match[2]) })
        else warn('Complex CSS')
      }
    }
  }
  let count = 0
  function read(el: Element, parent: Styles, depth: number): Layer | undefined {
    const k = el.localName
    if (ignored.has(k) || k === 'style') return
    if (!supported.has(k) || (el.namespaceURI && el.namespaceURI !== ns)) {
      warn('<' + k + '>')
      return
    }
    if (depth > 32 || ++count > 1000)
      throw Error('SVG exceeds the group depth or layer limit.')
    if (k === 'svg' && depth) warn('Nested SVG viewport')
    const s: Styles = { ...parent, opacity: '1', display: 'inline' }
    for (const attr of el.attributes) {
      const key = attr.name
      if (properties.includes(key)) s[key] = attr.value.trim()
      else if (
        /^on|^(clip-path|mask|filter|marker.*|vector-effect|href|xlink:href|transform-origin|mix-blend-mode)$/.test(
          key,
        )
      )
        warn(key)
    }
    for (const { selector, values } of rules) {
      if (
        selector.startsWith('.')
          ? el.classList.contains(selector.slice(1))
          : selector.startsWith('#')
            ? el.id === selector.slice(1)
            : k === selector
      )
        Object.assign(s, values)
    }
    Object.assign(s, declarations(el.getAttribute('style') ?? ''))
    for (const key in s) if (s[key] === 'inherit') s[key] = parent[key]
    const num = (key: string) =>
      length(
        el.getAttribute(key),
        ['width', 'x', 'x1', 'x2', 'rx', 'cx'].includes(key) ? vw : vh,
      )
    const name = nameOf(el, k)
    let l: Layer
    if (k === 'g' || k === 'svg') {
      const children = Array.from(el.children)
        .map((c) => read(c, s, depth + 1))
        .filter((v): v is Layer => !!v)
      if (!children.length) return
      l = group(children, name)
    } else if (k === 'rect') {
      const w = num('width'),
        h = num('height')
      if (!w || !h) return
      l = shape('rectangle', name, num('x'), num('y'), w, h)
      if (el.hasAttribute('rx') || el.hasAttribute('ry')) {
        l.geometry.rx = num(el.hasAttribute('rx') ? 'rx' : 'ry')
        l.geometry.ry = num(el.hasAttribute('ry') ? 'ry' : 'rx')
      }
    } else if (k === 'ellipse' || k === 'circle') {
      const rx = num(k === 'circle' ? 'r' : 'rx'),
        ry = num(k === 'circle' ? 'r' : 'ry')
      if (!rx || !ry) return
      l = shape('ellipse', name, num('cx') - rx, num('cy') - ry, rx * 2, ry * 2)
    } else if (k === 'line') {
      const x = num('x1'),
        y = num('y1'),
        u = num('x2'),
        v = num('y2')
      l = shape(
        'line',
        name,
        Math.min(x, u),
        Math.min(y, v),
        Math.abs(u - x),
        Math.abs(v - y),
      )
      l.geometry.rising = (x - u) * (y - v) < 0
    } else {
      const data = el.getAttribute(k === 'path' ? 'd' : 'points')?.trim()
      if (!data) return
      const d = k === 'path' ? data : 'M' + data + (k === 'polygon' ? 'Z' : '')
      const box = pathBounds(d)
      l = shape('rectangle', name, ...box)
      l.geometry = { ...l.geometry, kind: 'path', d, box }
    }
    const opacity = (key: string) => clamp(length(s[key] ?? '1'), 0, 1)
    l.visible =
      s.display !== 'none' &&
      s.visibility !== 'hidden' &&
      s.visibility !== 'collapse'
    l.style.opacity = opacity('opacity')
    if (!l.children) {
      const resolve = (v: string) =>
        paint(v.toLowerCase() === 'currentcolor' ? s.color || 'black' : v)
      const [fill, fa] = resolve(s.fill ?? 'black'),
        [stroke, sa] = resolve(s.stroke ?? 'none')
      l.style = {
        fill,
        stroke: stroke === 'none' ? '#222222' : stroke,
        strokeWidth:
          stroke === 'none'
            ? 0
            : length(s['stroke-width'] ?? '1', Math.hypot(vw, vh) / Math.SQRT2),
        opacity: l.style.opacity,
        fillOpacity: fa * opacity('fill-opacity'),
        strokeOpacity: sa * opacity('stroke-opacity'),
        fillRule: s['fill-rule'] === 'evenodd' ? 'evenodd' : 'nonzero',
        strokeLinecap:
          s['stroke-linecap'] === 'round'
            ? 'round'
            : s['stroke-linecap'] === 'square'
              ? 'square'
              : 'butt',
        strokeLinejoin:
          s['stroke-linejoin'] === 'round'
            ? 'round'
            : s['stroke-linejoin'] === 'bevel'
              ? 'bevel'
              : 'miter',
        strokeMiterlimit: Number(s['stroke-miterlimit'] ?? 4),
      }
      if (s['stroke-dasharray'] && s['stroke-dasharray'] !== 'none') {
        l.style.strokeDasharray = s['stroke-dasharray']
          .split(/[,\s]+/)
          .map((n) => length(n))
          .join(' ')
        l.style.strokeDashoffset = length(s['stroke-dashoffset'])
      }
    }
    const transform = el.getAttribute('transform')
    return transform && transform !== 'none'
      ? reparent(l, matrix(transform))
      : l
  }
  if (
    root.hasAttribute('preserveAspectRatio') &&
    root.getAttribute('preserveAspectRatio') !== 'xMidYMid meet'
  )
    warn('Custom viewport alignment')
  const result = read(root, {}, 0)
  if (!result)
    throw Error(
      'No editable vector shapes found. ' +
        [...warnings].slice(0, 8).join(', '),
    )
  result.name = nameOf(root, filename.replace(/\.svg$/i, '') || 'SVG')
  const w = vw || result.geometry.width,
    h = vh || result.geometry.height
  const scale = Math.min(project.width / w, project.height / h) * 0.85
  const fit = identity()
    .translate(project.width / 2, project.height / 2)
    .scale(scale)
    .translate(
      -((vw ? vx : result.transform.x) + w / 2),
      -((vh ? vy : result.transform.y) + h / 2),
    )
  // Bake only the viewport scale into the wrapper dimensions, so its inspector
  // reports project pixels while descendant coordinates remain in SVG units.
  const origin = fit.transformPoint(result.transform)
  result.transform.x = origin.x
  result.transform.y = origin.y
  result.geometry.width *= scale
  result.geometry.height *= scale
  return { layer: result, warnings: [...warnings] }
}
