import { z } from 'zod'
import { restore } from '../campaign/campaign'
import type { Archive } from '../campaign/campaign'

export interface Slot {
  name: string
  colony: Archive
  best: Record<string, number>
  version: 2
  savedAt: string
  gameVersion: string
}
const firstVersion = z.strictObject({
  version: z.literal(1),
  name: z.string().min(1).max(64),
  colony: z.unknown(),
  best: z.partialRecord(
    z.enum(['0', '1', '2', '3', '4']),
    z.int().min(1).max(3),
  ),
})
const schema = z.discriminatedUnion('version', [
  firstVersion,
  firstVersion.extend({
    version: z.literal(2),
    savedAt: z.iso.datetime(),
    gameVersion: z.literal('phase1'),
  }),
])
export function decode(raw: unknown, imported = false) {
  const slot = schema.parse(raw)
  const game = restore(slot.colony, 1, 0, imported)
  const view = game.snapshot()
  if (view.phase === 'trial')
    throw Error('Active trials use the pre-trial checkpoint')
  for (const key of Object.keys(slot.best))
    if (+key >= view.ledger.length) throw Error('Unknown replay record')
  return { game, best: slot.best as Record<string, number>, name: slot.name }
}
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('kubot-genesis', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('slots')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
export async function slotIO(key: string, value?: Slot): Promise<unknown> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('slots', value ? 'readwrite' : 'readonly')
    const store = tx.objectStore('slots')
    const req = value ? store.put(value, key) : store.get(key)
    tx.oncomplete = () => {
      db.close()
      resolve(req.result)
    }
    tx.onabort = () => {
      db.close()
      reject(tx.error)
    }
  })
}
