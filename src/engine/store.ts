/** Lessons live in this browser's own database and nowhere else. */
const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('jambolearn', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('versions', { keyPath: 'id' })
  r.onsuccess = () => ok(r.result)
  r.onerror = () => no(r.error)
})
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((ok, no) => {
    const tx = db.transaction('versions', mode), r = f(tx.objectStore('versions'))
    tx.oncomplete = () => { db.close(); ok(r.result) }
    tx.onerror = () => { db.close(); no(tx.error) }
  })
}
export const all = <T>() => run<T[]>('readonly', s => s.getAll())
export const put = (v: { id: string }) => run('readwrite', s => s.put(v))
export const del = (id: string) => run('readwrite', s => s.delete(id))
