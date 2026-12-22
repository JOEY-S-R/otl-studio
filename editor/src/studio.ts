import { useEffect, useRef, useState } from 'react'
import { empty, example, type Project } from './project'
import { validate } from './format'
import { openLibrary, type Saved } from './storage'

type Session = Saved & { past: Project[]; future: Project[]; group?: number }
type Library = Awaited<ReturnType<typeof openLibrary>>
function session(project: Project): Session {
  return {
    id: crypto.randomUUID(),
    project,
    updated: Date.now(),
    past: [],
    future: [],
  }
}
export async function restore() {
  let library: Library | undefined
  let entries: Session[] = []
  let warning = ''
  try {
    library = await openLibrary()
    const data = await library.read()
    for (const record of data.entries) {
      try {
        validate(record.project)
        entries.push({ ...record, past: [], future: [] })
      } catch {
        warning =
          'A damaged local project was skipped. Its stored copy was preserved.'
      }
    }
    entries.sort((a, b) =>
      a.id === data.active
        ? -1
        : b.id === data.active
          ? 1
          : b.updated - a.updated,
    )
  } catch {
    library = undefined
    warning = 'Local storage unavailable. Download your work before leaving.'
  }
  if (!entries.length) entries = [session(example())]
  return { library, entries, warning }
}
export function useStudio(initial: Awaited<ReturnType<typeof restore>>) {
  const [entries, render] = useState(initial.entries)
  const current = useRef(entries)
  const [status, setStatus] = useState('Saving…')
  const [notice, show] = useState('')
  const timer = useRef<number>(undefined)
  const pending = useRef(new Set<string>())
  const generation = useRef(0)
  const dirty = useRef(true)
  const group = useRef(0)
  const serial = useRef(0)
  const [active] = entries

  function notify(message: string) {
    clearTimeout(timer.current)
    show(message)
    timer.current = window.setTimeout(() => show(''), 1600)
  }
  // IndexedDB serializes overlapping write transactions. Retry outstanding
  // records after a failure, and only acknowledge the latest revision.
  function persist() {
    const revision = ++generation.current
    const list = current.current
    dirty.current = true
    setStatus('Saving…')
    function failed() {
      if (revision === generation.current)
        setStatus('Unsaved · download a copy')
    }
    if (!initial.library) {
      failed()
      return
    }
    const changed = list
      .filter((e) => pending.current.has(e.id))
      .map(({ id, updated, project }) => ({ id, updated, project }))
    const removed = [...pending.current].filter(
      (id) => !list.some((e) => e.id === id),
    )
    initial.library.write(list[0].id, changed, removed).then(() => {
      if (revision !== generation.current) return
      pending.current.clear()
      dirty.current = false
      setStatus('Saved locally')
    }, failed)
  }
  function publish(next: Session[], ...ids: string[]) {
    ids.forEach((id) => pending.current.add(id))
    current.current = next
    render(next)
    persist()
  }
  useEffect(() => {
    if (initial.warning) notify(initial.warning)
    pending.current.add(initial.entries[0].id)
    persist()
    function protect(e: BeforeUnloadEvent) {
      if (dirty.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    function flush() {
      if (document.hidden && dirty.current) persist()
    }
    window.addEventListener('beforeunload', protect)
    document.addEventListener('visibilitychange', flush)
    return () => {
      clearTimeout(timer.current)
      window.removeEventListener('beforeunload', protect)
      document.removeEventListener('visibilitychange', flush)
    }
  }, [])
  function edit(change: (p: Project) => Project, id = current.current[0].id) {
    const list = current.current
    const item = list.find((e) => e.id === id)!
    const project = change(item.project)
    if (JSON.stringify(project) === JSON.stringify(item.project)) return
    try {
      validate(project)
    } catch (error) {
      notify((error as Error).message)
      return
    }
    const token = group.current || undefined
    const past =
      token && token === item.group ? item.past : [...item.past, item.project]
    publish(
      list.map((e) =>
        e === item
          ? {
              ...e,
              project,
              past,
              future: [],
              group: token,
              updated: Date.now(),
            }
          : e,
      ),
      id,
    )
  }
  function travel(redo = false) {
    group.current = 0
    const [item, ...rest] = current.current
    const { past, future, project } = item
    const next = (redo ? future : past).at(-1)
    if (!next) {
      notify(redo ? 'Nothing to redo' : 'Nothing to undo')
      return
    }
    publish(
      [
        {
          ...item,
          group: undefined,
          project: next,
          updated: Date.now(),
          past: redo ? [...past, project] : past.slice(0, -1),
          future: redo ? future.slice(0, -1) : [...future, project],
        },
        ...rest,
      ],
      item.id,
    )
    notify(redo ? 'Redo' : 'Undo')
  }
  function open(project: Project, id?: string) {
    const list = current.current
    const next = list.find((e) => e.id === id) ?? session(project)
    publish(
      [{ ...next, updated: Date.now() }, ...list.filter((e) => e !== next)],
      next.id,
    )
  }
  function duplicate(entry: Saved) {
    const copy = session({
      ...entry.project,
      name: entry.project.name.slice(0, 123) + ' copy',
    })
    const [first, ...rest] = current.current
    publish([first, copy, ...rest], copy.id)
  }
  function remove(id: string) {
    const list = current.current.filter((e) => e.id !== id)
    if (!list.length) list.push(session(empty()))
    publish(list, id, list[0].id)
  }
  return {
    latest: () => current.current[0].project,
    entries,
    active,
    status,
    notice,
    notify,
    edit,
    travel,
    open,
    duplicate,
    remove,
    persist,
    group,
    serial,
  }
}
export type Studio = ReturnType<typeof useStudio>
