import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  MousePointer2,
  Hand,
  Copy,
  Trash2,
  FilePlus2,
  ChevronDown,
} from 'lucide-react'
import { empty, example, type Layer } from './project'
import { Canvas, type Tool } from './Canvas'
import { LayerList, Inspector, Timeline, icons } from './Panels'
import './style.css'

const tools = {
  select: MousePointer2,
  hand: Hand,
  rectangle: icons.rectangle,
  ellipse: icons.ellipse,
  line: icons.line,
}
function App() {
  const [project, set] = useState(example)
  const [id, select] = useState<string | undefined>(project.layers.at(-1)?.id)
  const [tool, choose] = useState<Tool>('select')
  const [frame, seek] = useState(0)
  const [menu, toggle] = useState(false)
  const [revision, reset] = useState(0)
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
      name: selected.name + ' copy',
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
      if (e.target instanceof HTMLInputElement) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        duplicate()
      }
      if (e.key === 'Delete' || e.key === 'Backspace') remove()
      if (e.key === 'Escape') {
        choose('select')
        select(undefined)
        toggle(false)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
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
      {menu && <div className="backdrop" onClick={() => toggle(false)} />}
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
        <button className="project" onClick={() => toggle(!menu)}>
          {project.name}
          <ChevronDown />
        </button>
        {menu && (
          <div className="menu">
            {[empty, example].map((create) => (
              <button
                key={create.name}
                onClick={() => {
                  toggle(false)
                  if (
                    !confirm('Replace the current scene? Edits will be lost.')
                  )
                    return
                  const next = create()
                  set(next)
                  select(next.layers.at(-1)?.id)
                  seek(0)
                  choose('select')
                  reset(revision + 1)
                }}
              >
                <FilePlus2 />
                {create === empty ? 'New blank project' : 'Load Solar System'}
              </button>
            ))}
          </div>
        )}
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
        key={revision}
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
createRoot(document.getElementById('root')!).render(<App />)
