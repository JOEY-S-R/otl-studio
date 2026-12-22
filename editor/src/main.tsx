import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MousePointer2, Hand, Copy, Trash2, Undo2, Redo2 } from 'lucide-react'
import { type Layer } from './project'
import { Canvas, type Tool } from './Canvas'
import { LayerList, Inspector, Timeline, icons } from './Panels'
import './style.css'
import { Projects, save } from './Projects'
import { restore, useStudio, type Studio } from './studio'

const tools = {
  select: MousePointer2,
  hand: Hand,
  rectangle: icons.rectangle,
  ellipse: icons.ellipse,
  line: icons.line,
}
function App({ initial }: { initial: Awaited<ReturnType<typeof restore>> }) {
  const studio = useStudio(initial)
  return <Editor key={studio.active.id} studio={studio} />
}
function Editor({ studio }: { studio: Studio }) {
  const {
    active: { project, past, future },
    edit: set,
    travel,
  } = studio
  const [id, select] = useState<string | undefined>(project.layers.at(-1)?.id)
  const [tool, choose] = useState<Tool>('select')
  const [frame, seek] = useState(0)
  const selected = project.layers.find((l) => l.id === id)
  function update(layer: Layer) {
    set((p) => ({
      ...p,
      layers: p.layers.map((l) => (l.id === layer.id ? layer : l)),
    }))
  }
  function add(layer: Layer) {
    set((p) => ({ ...p, layers: [...p.layers, layer] }))
    select(layer.id)
  }
  function duplicate() {
    if (!selected || selected.locked) return
    const t = selected.transform
    add({
      ...selected,
      id: crypto.randomUUID(),
      name: selected.name.slice(0, 123) + ' copy',
      transform: { ...t, x: t.x + 80, y: t.y + 80 },
    })
    choose('select')
  }
  function remove() {
    if (!selected || selected.locked) return
    set((p) => ({ ...p, layers: p.layers.filter((l) => l.id !== id) }))
    select(undefined)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const cmd = e.metaKey || e.ctrlKey
      const k = e.key.toLowerCase()
      if (cmd && k === 's') {
        e.preventDefault()
        if (e.target instanceof HTMLInputElement) e.target.blur()
        save(studio, e.shiftKey)
        return
      }
      if (cmd && (k === 'z' || k === 'y')) {
        e.preventDefault()
        if (e.target instanceof HTMLInputElement) e.target.blur()
        travel(k === 'y' || e.shiftKey)
        return
      }
      if (e.target instanceof HTMLInputElement) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        duplicate()
      }
      if (e.key === 'Delete' || e.key === 'Backspace') remove()
      if (e.key === 'Escape') {
        choose('select')
        select(undefined)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => {
    function focus(e: FocusEvent) {
      if (
        e.target instanceof HTMLInputElement &&
        !['checkbox', 'file'].includes(e.target.type)
      )
        studio.group.current = ++studio.serial.current
    }
    function blur() {
      studio.group.current = 0
    }
    document.addEventListener('focusin', focus, true)
    document.addEventListener('focusout', blur)
    return () => {
      studio.group.current = 0
      document.removeEventListener('focusin', focus, true)
      document.removeEventListener('focusout', blur)
    }
  }, [])
  const props = {
    project,
    selected,
    select: (id?: string) => {
      select(id)
      choose('select')
    },
    update,
  }
  return (
    <>
      {studio.notice && (
        <div role="status" className="toast">
          {studio.notice}
        </div>
      )}
      <header>
        <div className="brand">
          <svg
            width="26"
            height="26"
            viewBox="0 0 26 26"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
          >
            <rect x="2" y="7" width="17" height="17" rx="5" />
            <path d="M8 3H19Q23 3 23 7V18" />
          </svg>
          OTL Studio
        </div>
        <i />
        <Projects studio={studio} />
        <div className="tools">
          {(Object.keys(tools) as Tool[]).map((k) => {
            const Icon = tools[k]
            return (
              <button
                key={k}
                title={k[0].toUpperCase() + k.slice(1)}
                aria-pressed={tool === k}
                onClick={() => choose(k)}
              >
                <Icon />
              </button>
            )
          })}
        </div>
        <div className="spacer" />
        <button disabled={!past.length} title="Undo" onClick={() => travel()}>
          <Undo2 />
        </button>
        <button
          disabled={!future.length}
          title="Redo"
          onClick={() => travel(true)}
        >
          <Redo2 />
        </button>
        <i />
        <button
          title="Duplicate"
          disabled={!selected || selected.locked}
          onClick={duplicate}
        >
          <Copy />
          <span>Duplicate</span>
        </button>
        <i />
        <button
          title="Delete"
          disabled={!selected || selected.locked}
          onClick={remove}
        >
          <Trash2 />
        </button>
      </header>
      <LayerList {...props} />
      <Canvas
        travel={travel}
        {...props}
        add={add}
        tool={tool}
        frame={frame}
        done={() => choose('select')}
      />
      <Inspector {...props} />
      <Timeline {...props} frame={frame} seek={seek} />
    </>
  )
}
restore().then((initial) =>
  createRoot(document.getElementById('root')!).render(
    <App initial={initial} />,
  ),
)
