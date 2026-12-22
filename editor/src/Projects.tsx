import { useRef, useState } from 'react'
import {
  ChevronDown,
  Copy,
  FilePlus2,
  FolderOpen,
  FileInput,
  Save,
  SaveAll,
  PenLine,
  Trash2,
  Orbit,
  Check,
  CloudOff,
} from 'lucide-react'
import { empty, example, type Project } from './project'
import { download, readProject, validName } from './format'
import type { Studio } from './studio'
import type { Saved } from './storage'

function projectName(name: string) {
  const next = prompt('Project name', name)?.trim()
  if (next === undefined) return
  if (validName(next)) return next
  alert('Use a name between 1 and 128 characters.')
}
export function save(studio: Studio, as = false) {
  let project = studio.latest()
  if (as) {
    const name = projectName(project.name)
    if (!name) return
    project = { ...project, name }
    studio.open(project)
  } else studio.persist()
  download(project)
}
export function Projects({
  studio,
  importSVG,
}: {
  studio: Studio
  importSVG: (file: File) => void
}) {
  const { active, entries, status } = studio
  const [menu, toggle] = useState(false)
  const svg = useRef<HTMLInputElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const failed = status.startsWith('Unsaved')
  function rename(e: Saved) {
    const name = projectName(e.project.name)
    if (name) studio.edit((p) => ({ ...p, name }), e.id)
  }
  function open(project: Project, id?: string) {
    if (
      failed &&
      !confirm(
        'Local saving failed. Your edits are only in this tab. Switch projects anyway?',
      )
    )
      return
    studio.open(project, id)
    toggle(false)
  }
  async function load(f: File) {
    try {
      open(await readProject(f))
    } catch (e) {
      alert('Cannot open project. ' + (e as Error).message)
    }
  }
  return (
    <>
      <input
        hidden
        ref={svg}
        type="file"
        accept=".svg,image/svg+xml"
        aria-label="Import SVG file"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) {
            toggle(false)
            importSVG(f)
          }
        }}
      />
      <input
        hidden
        ref={file}
        type="file"
        accept=".json,application/json"
        aria-label="Open project file"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void load(f)
        }}
      />
      <button
        className="project"
        aria-expanded={menu}
        title={active.project.name + ' · ' + status}
        onClick={() => toggle(!menu)}
      >
        <strong>{active.project.name}</strong>
        {failed && <CloudOff />}
        <ChevronDown />
      </button>
      {menu && (
        <>
          <div className="dismiss" onClick={() => toggle(false)} />
          <div
            className="menu"
            onKeyDown={(e) => {
              if (e.key === 'Escape') toggle(false)
            }}
          >
            <div className="saveStatus">{status}</div>
            <button onClick={() => open(empty())}>
              <FilePlus2 />
              New blank project
            </button>
            <button onClick={() => file.current?.click()}>
              <FolderOpen />
              Open .otl.json
            </button>
            <button onClick={() => svg.current?.click()}>
              <FileInput />
              Import SVG
            </button>
            <button
              onClick={() => {
                toggle(false)
                save(studio)
              }}
            >
              <Save />
              Save<kbd>⌘ S</kbd>
            </button>
            <button
              onClick={() => {
                toggle(false)
                save(studio, true)
              }}
            >
              <SaveAll />
              Save as…<kbd>⇧ ⌘ S</kbd>
            </button>
            <button onClick={() => rename(active)}>
              <PenLine />
              Rename project
            </button>
            <button onClick={() => open(example())}>
              <Orbit />
              Load Solar System
            </button>
            <h3>Recent projects</h3>
            {entries.map((e) => (
              <div key={e.id} className="recent">
                <button
                  title={'Open ' + e.project.name}
                  onClick={() => open(e.project, e.id)}
                >
                  {e.id === active.id && <Check />}
                  <strong>{e.project.name}</strong>
                </button>
                <button
                  title={'Rename ' + e.project.name}
                  onClick={() => rename(e)}
                >
                  <PenLine />
                </button>
                <button
                  title={'Duplicate ' + e.project.name}
                  onClick={() => studio.duplicate(e)}
                >
                  <Copy />
                </button>
                <button
                  title={'Delete ' + e.project.name}
                  onClick={() => {
                    if (
                      confirm(
                        'Delete “' +
                          e.project.name +
                          '” from this browser? This cannot be undone.',
                      )
                    )
                      studio.remove(e.id)
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  )
}
