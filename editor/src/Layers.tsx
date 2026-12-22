import { useState, type PointerEvent } from 'react'
import {
  Eye,
  EyeOff,
  LockKeyhole,
  LockKeyholeOpen,
  Layers,
  ChevronDown,
  ChevronRight,
  GripVertical,
  ListChecks,
  Group,
  Ungroup,
  Copy,
  ClipboardPaste,
} from 'lucide-react'
import type { Layer, Project } from './project'
import { icons, color } from './Panels'
import { reorder, type Entry } from './tree'
type Drop = { id: string; position: 'above' | 'below' | 'inside' }
type Props = {
  project: Project
  index: Map<string, Entry>
  ids: string[]
  select: (id: string, toggle?: boolean) => void
  update: (l: Layer) => void
  expanded: Set<string>
  expand: (id: string) => void
  multi: boolean
  toggle: () => void
  groupSelection: () => void
  split: () => void
  copy: () => void
  paste: () => void
  canPaste: boolean
  editable: boolean
  commit: (layers: Layer[]) => void
}
export function LayerList({
  project,
  index,
  ids,
  select,
  update,
  expanded,
  expand,
  multi,
  toggle,
  groupSelection,
  split,
  copy,
  paste,
  canPaste,
  editable,
  commit,
}: Props) {
  const [rename, setRename] = useState('')
  const [drop, setDrop] = useState<Drop>()
  function drag(e: PointerEvent<HTMLButtonElement>, l: Layer, end = false) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const row = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>('[data-row]')
    const id = row?.dataset.row
    const target = id && index.get(id)
    if (
      !target ||
      !row ||
      target.locked ||
      target.layer === l ||
      target.ancestors.includes(l.id)
    ) {
      setDrop(undefined)
      return
    }
    const r = row.getBoundingClientRect(),
      progress = (e.clientY - r.top) / r.height
    const position =
      target.layer.children && progress > 0.25 && progress < 0.75
        ? 'inside'
        : progress < 0.5
          ? 'above'
          : 'below'
    if (end) {
      commit(reorder(project.layers, index.get(l.id)!, target, position))
      if (position === 'inside' && !expanded.has(target.layer.id))
        expand(target.layer.id)
      setDrop(undefined)
    } else {
      const list = row.closest('.list')!,
        rect = list.getBoundingClientRect()
      if (r.top < rect.top + 16) list.scrollTop -= 10
      if (r.bottom > rect.bottom - 16) list.scrollTop += 10
      setDrop({ id: target.layer.id, position })
    }
  }
  function rows(layers: Layer[], depth = 0): React.ReactNode {
    return layers
      .slice()
      .reverse()
      .map((l) => {
        const entry = index.get(l.id)!,
          Icon = icons[l.geometry.kind],
          Visibility = l.visible ? Eye : EyeOff,
          Lock = l.locked ? LockKeyhole : LockKeyholeOpen
        const open = expanded.has(l.id),
          Chevron = open ? ChevronDown : ChevronRight
        return (
          <div key={l.id}>
            <div
              data-row={l.id}
              style={{ paddingLeft: Math.min(depth, 4) * 10 + 3 }}
              className={[
                'row',
                ids.includes(l.id) ? 'chosen' : '',
                entry.visible ? '' : 'hidden',
                drop?.id === l.id ? drop.position : '',
              ].join(' ')}
            >
              <button
                className="grip"
                title={'Reorder ' + l.name}
                disabled={entry.locked}
                onPointerDown={(e) =>
                  e.currentTarget.setPointerCapture(e.pointerId)
                }
                onPointerMove={(e) => drag(e, l)}
                onPointerUp={(e) => drag(e, l, true)}
                onLostPointerCapture={() => setDrop(undefined)}
              >
                <GripVertical />
              </button>
              {l.children && (
                <button
                  title={(open ? 'Collapse ' : 'Expand ') + l.name}
                  onClick={() => expand(l.id)}
                >
                  <Chevron />
                </button>
              )}
              {rename === l.id ? (
                <input
                  autoFocus
                  maxLength={128}
                  defaultValue={l.name}
                  onFocus={(e) => e.target.select()}
                  onBlur={(e) => {
                    update({ ...l, name: e.target.value.trim() || l.name })
                    setRename('')
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur()
                    if (e.key === 'Escape') setRename('')
                  }}
                />
              ) : (
                <button
                  className="name"
                  onClick={(e) =>
                    select(l.id, multi || e.shiftKey || e.ctrlKey || e.metaKey)
                  }
                  onDoubleClick={() => setRename(l.id)}
                  title={l.name}
                >
                  <Icon color={color(l)} />
                  <span>{l.name}</span>
                </button>
              )}
              <button
                title={(l.visible ? 'Hide ' : 'Show ') + l.name}
                onClick={() => update({ ...l, visible: !l.visible })}
              >
                <Visibility />
              </button>
              <button
                title={(l.locked ? 'Unlock ' : 'Lock ') + l.name}
                className={l.locked ? '' : 'dim'}
                onClick={() => update({ ...l, locked: !l.locked })}
              >
                <Lock />
              </button>
            </div>
            {l.children && open && rows(l.children, depth + 1)}
          </div>
        )
      })
  }
  return (
    <aside>
      <h2>
        <Layers />
        Layers<span className="badge">{index.size}</span>
        <button title="Multi-select" aria-pressed={multi} onClick={toggle}>
          <ListChecks />
        </button>
      </h2>
      <div className="list">
        {rows(project.layers)}
        {!index.size && <p>Draw a shape or import an SVG.</p>}
      </div>
      <div className="layerActions">
        <button
          title="Group"
          disabled={!editable || ids.length < 2}
          onClick={groupSelection}
        >
          <Group />
        </button>
        <button
          title="Ungroup"
          disabled={
            !editable || ids.length !== 1 || !index.get(ids[0])?.layer.children
          }
          onClick={split}
        >
          <Ungroup />
        </button>
        <button title="Copy" disabled={!ids.length} onClick={copy}>
          <Copy />
        </button>
        <button title="Paste" disabled={!canPaste} onClick={paste}>
          <ClipboardPaste />
        </button>
      </div>
    </aside>
  )
}
