import type { Project } from './project'
export type Saved = { id: string; project: Project; updated: number }
export async function openLibrary() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('otl-studio', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('projects', { keyPath: 'id' })
      request.result.createObjectStore('settings')
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  db.onversionchange = () => db.close()
  return {
    read() {
      return new Promise<{ active: string; entries: Saved[] }>(
        (resolve, reject) => {
          const tx = db.transaction(['projects', 'settings'])
          const projects = tx.objectStore('projects').getAll()
          const active = tx.objectStore('settings').get('active')
          tx.oncomplete = () =>
            resolve({ active: active.result, entries: projects.result })
          tx.onabort = () => reject(tx.error)
        },
      )
    },
    write(active: string, entries: Saved[], removed: string[]) {
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['projects', 'settings'], 'readwrite')
        const store = tx.objectStore('projects')
        for (const entry of entries) store.put(entry)
        for (const id of removed) store.delete(id)
        tx.objectStore('settings').put(active, 'active')
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
      })
    },
  }
}
