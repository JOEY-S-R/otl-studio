export type Kind = 'rectangle' | 'ellipse' | 'line'
export type Box = [number, number, number, number]
export type Point = { x: number; y: number }
export type Layer = {
  id: string
  name: string
  visible: boolean
  locked: boolean
  geometry: {
    kind: Kind | 'path' | 'group'
    width: number
    height: number
    rising: boolean
    box?: Box
    d?: string
    rx?: number
    ry?: number
  }
  children?: Layer[]
  transform: Point & { rotation: number; matrix?: Box; anchor?: Point }
  style: {
    fill: string
    stroke: string
    strokeWidth: number
    opacity: number
    fillRule?: 'evenodd' | 'nonzero'
    strokeLinecap?: 'round' | 'butt' | 'square'
    strokeLinejoin?: 'round' | 'miter' | 'bevel'
    strokeMiterlimit?: number
    fillOpacity?: number
    strokeOpacity?: number
    strokeDasharray?: string
    strokeDashoffset?: number
  }
}
export type Project = {
  version: 1 | 2
  name: string
  width: number
  height: number
  fps: number
  frames: number
  background: string
  layers: Layer[]
  animation: {
    tracks: {
      targetId: string
      property: string
      keys: { frame: number; value: number | string }[]
    }[]
  }
}
export function empty(): Project {
  return {
    version: 1,
    name: 'Untitled',
    width: 3840,
    height: 2160,
    fps: 30,
    frames: 300,
    background: '#FFF9E6',
    layers: [],
    animation: { tracks: [] },
  }
}
export function evaluate(project: Project, _frame: number) {
  return project.layers.filter((l) => l.visible)
}
export function shape(
  kind: Kind,
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  fill = '#FFB936',
  strokeWidth = 16,
  rotation = 0,
): Layer {
  return {
    id: crypto.randomUUID(),
    name,
    visible: true,
    locked: false,
    geometry: { kind, width, height, rising: false },
    transform: { x, y, rotation },
    style: { fill, stroke: '#222222', strokeWidth, opacity: 1 },
  }
}
export function example(): Project {
  const layers: Layer[] = []
  function circle(
    name: string,
    x: number,
    y: number,
    r: number,
    fill: string,
    w = 18,
  ) {
    layers.push(shape('ellipse', name, x - r, y - r, 2 * r, 2 * r, fill, w))
  }
  function star(x: number, y: number, r: number) {
    layers.push(
      shape('line', 'Starlight', x - r, y, r * 2, 0, 'none', 15),
      shape('line', 'Starlight', x, y - r, 0, r * 2, 'none', 15),
    )
  }
  star(688, 565, 65)
  star(3070, 1500, 82)
  star(2530, 1770, 39)
  star(1400, 320, 40)
  for (const [x, y, r] of [
    [455, 1080, 17],
    [970, 375, 18],
    [3350, 945, 21],
    [1280, 1910, 20],
    [2870, 1310, 13],
    [2320, 235, 14],
    [925, 850, 12],
  ]) {
    circle('Stardust', x, y, r, '#222222', 0)
  }
  layers.push(
    shape('ellipse', 'Outer orbit', 410, 480, 3020, 1200, 'none', 12, -19),
  )
  circle('Sun', 1920, 1080, 569, '#FFB52E', 21)
  circle('Sunlight', 1840, 995, 454, '#FFD356', 0)
  layers.push(
    shape('ellipse', 'Inner orbit', 790, 805, 2260, 550, 'none', 17, -19),
  )
  circle('Moon', 2330, 1230, 76, '#FFF9E6')
  circle('Mars', 908, 1540, 155, '#FF7059')
  circle('Neptune', 2950, 380, 200, '#54C8C1')
  layers.forEach((l, i) => {
    if (l.name.startsWith('Star')) l.name += ' ' + (i + 1)
  })
  return { ...empty(), name: 'Solar System', layers }
}
