import { useEffect, useState, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { MousePointer2, Hand, Copy, Trash2, Undo2, Redo2 } from 'lucide-react'
import { type Layer } from './project'
import { Canvas, type Tool } from './Canvas'
import { LayerList } from './Layers'
import {
  align,
  clone,
  group,
  indexTree,
  moveWorld,
  reparent,
  replace,
  rewrite,
  shift,
  ungroup,
} from './tree'
import { fileLimit, validate } from './format'
import { parseSVG } from './svg'
import { Inspector, Timeline, icons } from './Panels'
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
  const [clipboard, setClipboard] = useState<Layer[]>([])
  return (
    <Editor
      key={studio.active.id}
      studio={studio}
      clipboard={clipboard}
      setClipboard={setClipboard}
    />
  )
}
function Editor({
  studio,
  clipboard,
  setClipboard,
}: {
  studio: Studio
  clipboard: Layer[]
  setClipboard: (layers: Layer[]) => void
}) {
  const {
    active: { project, past, future },
    edit: set,
    travel,
  } = studio
  const [selection, pick] = useState<string[]>(
    project.layers.slice(-1).map((l) => l.id),
  )
  const [multi, toggleMulti] = useState(false)
  const [ratio, toggleRatio] = useState(false)
  const [expanded, setExpanded] = useState(new Set<string>())
  const [tool, choose] = useState<Tool>('select')
  const [frame, seek] = useState(0)
  const index = useMemo(() => indexTree(project.layers), [project.layers])
  const entries = [...index.values()].filter(
    (e) =>
      selection.includes(e.layer.id) &&
      !e.ancestors.some((id) => selection.includes(id)),
  )
  const ids = entries.map((e) => e.layer.id)
  const selected = entries.length === 1 ? entries[0].layer : undefined
  const editable = entries.length > 0 && entries.every((e) => !e.locked)
  function select(id?: string, toggle = false) {
    choose('select')
    const target = id && index.get(id)
    if (!id || !target) {
      pick([])
      return
    }
    if (!toggle) pick([id])
    else if (ids.includes(id)) pick(ids.filter((x) => x !== id))
    else
      pick([
        ...ids.filter(
          (x) =>
            !target.ancestors.includes(x) &&
            !index.get(x)!.ancestors.includes(id),
        ),
        id,
      ])
  }
  function expand(id: string) {
    const next = new Set(expanded)
    if (next.has(id)) {
      next.delete(id)
      if (entries.some((e) => e.ancestors.includes(id))) select(id)
    } else next.add(id)
    setExpanded(next)
  }
  function commit(layers: Layer[]) {
    if (layers !== project.layers) set((p) => ({ ...p, version: 2, layers }))
  }
  function updateMany(changes: Layer[]) {
    commit(replace(project.layers, changes))
  }
  function update(layer: Layer) {
    updateMany([layer])
  }
  function add(layer: Layer) {
    commit([...project.layers, layer])
    pick([layer.id])
  }
  async function importSVG(file: File) {
    try {
      if (file.size > fileLimit) throw Error('SVG exceeds 4 MiB.')
      const source = await file.text()
      const current = studio.latest()
      if (current !== project)
        throw Error(
          'The active document changed. Please select the file again.',
        )
      const { layer, warnings } = parseSVG(source, file.name, current)
      const next = {
        ...current,
        version: 2 as const,
        layers: [...current.layers, layer],
      }
      validate(next)
      set(() => next)
      pick([layer.id])
      choose('select')
      toggleMulti(false)
      if (warnings.length)
        alert(
          'Imported with unsupported features skipped: ' +
            warnings.slice(0, 12).join(', '),
        )
      else studio.notify('Imported ' + layer.name)
    } catch (e) {
      alert('Cannot import SVG. ' + (e as Error).message)
    }
  }
  function groupSelection() {
    if (!editable || entries.length < 2) return
    const siblings = entries.every((e) => e.parent === entries[0].parent)
    const combined = group(
      entries.map((e) => (siblings ? e.layer : reparent(e.layer, e.space))),
    )
    const last = ids.at(-1)
    const rest = rewrite(project.layers, (l) =>
      ids.includes(l.id)
        ? siblings && l.id === last
          ? [combined]
          : []
        : undefined,
    )
    commit(siblings ? rest : [...rest, combined])
    pick([combined.id])
    toggleMulti(false)
  }
  function split() {
    if (!editable || !selected?.children) return
    const children = ungroup(selected)
    commit(
      rewrite(project.layers, (l) => (l === selected ? children : undefined)),
    )
    pick(children.map((l) => l.id))
  }
  function copy() {
    if (!entries.length) return
    setClipboard(entries.map((e) => reparent(e.layer, e.space)))
    studio.notify('Copied ' + entries.length)
  }
  function paste() {
    if (!clipboard.length) return
    const copies = clipboard.map((l) => shift(clone(l), 80, 80))
    commit([...project.layers, ...copies])
    pick(copies.map((l) => l.id))
    choose('select')
  }
  function duplicate() {
    if (!editable) return
    const copies = entries.map((e) => ({
      ...clone(moveWorld(e, 80, 80)),
      name: e.layer.name.slice(0, 123) + ' copy',
    }))
    commit(
      rewrite(project.layers, (l) => {
        const i = ids.indexOf(l.id)
        return i < 0 ? undefined : [l, copies[i]]
      }),
    )
    pick(copies.map((l) => l.id))
    choose('select')
  }
  function remove() {
    if (!editable) return
    commit(
      rewrite(project.layers, (l) => (ids.includes(l.id) ? [] : undefined)),
    )
    pick([])
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.target instanceof HTMLTextAreaElement) {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault()
          e.target.blur()
          save(studio, e.shiftKey)
        }
        return
      }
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
      if (cmd && ['c', 'v', 'g'].includes(k)) {
        e.preventDefault()
        if (k === 'c') copy()
        if (k === 'v') paste()
        if (k === 'g') {
          if (e.shiftKey) split()
          else groupSelection()
        }
        return
      }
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
    select,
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
        <Projects importSVG={importSVG} studio={studio} />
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
        <button title="Duplicate" disabled={!editable} onClick={duplicate}>
          <Copy />
          <span>Duplicate</span>
        </button>
        <i />
        <button title="Delete" disabled={!editable} onClick={remove}>
          <Trash2 />
        </button>
      </header>
      <LayerList
        {...props}
        {...{
          index,
          ids,
          expanded,
          expand,
          multi,
          groupSelection,
          split,
          copy,
          paste,
          editable,
          commit,
        }}
        toggle={() => toggleMulti(!multi)}
        canPaste={!!clipboard.length}
      />
      <Canvas
        travel={travel}
        {...{ index, entries, expanded, multi, ratio, updateMany }}
        {...props}
        add={add}
        tool={tool}
        frame={frame}
        done={() => choose('select')}
      />
      <Inspector
        {...props}
        ratio={ratio}
        toggleRatio={() => toggleRatio(!ratio)}
        count={entries.length}
        locked={!editable}
        arrange={(axis, mode) => updateMany(align(entries, axis, mode))}
      />
      <Timeline
        {...props}
        expanded={expanded}
        ids={ids}
        frame={frame}
        seek={seek}
      />
    </>
  )
}
restore().then((initial) =>
  createRoot(document.getElementById('root')!).render(
    <App initial={initial} />,
  ),
)
