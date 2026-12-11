import { SEED_ROWS } from './seed'
import type { EntryRow } from './types'

// 本地持久化：数据放在 localStorage 里，刷新、关掉再打开都还在。
const STORAGE_KEY = 'inject-filter-desk:entries'
const LOCK_KEY = 'inject-filter-desk:storage-lock'

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function readStorage(): Record<string, EntryRow[]> {
  const fallback = clone(SEED_ROWS)
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback
  }
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, EntryRow[]>
    return { ...fallback, ...parsed }
  } catch {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
}

// 每次读取都以 localStorage 为准：多个页面同时登记或补回练习时，
// 不会因为某个页面里的旧缓存而覆盖另一页刚写入的正式记录。
export function allRows(): Record<string, EntryRow[]> {
  return readStorage()
}

export function listRows(key: string): EntryRow[] {
  return allRows()[key] ?? []
}

export function saveRows(key: string, rows: EntryRow[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  const next = readStorage()
  next[key] = rows
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
}

/**
 * 在跨页锁内对某个模块做“读最新数据 → 计算 → 写回”，避免两页并发时互相覆盖。
 * 锁只是 localStorage 里的一个短期标记，操作完成后立即释放。
 */
export function mutateRows<T>(key: string, operation: (rows: EntryRow[]) => { rows: EntryRow[]; result: T }): T {
  if (typeof window === 'undefined' || !window.localStorage) {
    const outcome = operation(clone(SEED_ROWS[key] ?? []))
    return outcome.result
  }
  return withStorageLock(() => {
    const snapshot = readStorage()
    const outcome = operation(snapshot[key] ?? [])
    snapshot[key] = outcome.rows
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
    return outcome.result
  })
}

function spin(milliseconds: number): void {
  const until = Date.now() + milliseconds
  while (Date.now() < until) { /* 同步等待另一个页面的短操作 */ }
}

export function withStorageLock<T>(operation: () => T): T {
  if (typeof window === 'undefined' || !window.localStorage) return operation()
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const deadline = Date.now() + 3000
  for (;;) {
    let occupied = false
    const raw = window.localStorage.getItem(LOCK_KEY)
    if (raw) {
      try {
        const holder = JSON.parse(raw) as { token?: string; at?: number }
        if (typeof holder.at === 'number' && Date.now() - holder.at > 3000) {
          window.localStorage.removeItem(LOCK_KEY)
        } else {
          occupied = true
        }
      } catch {
        window.localStorage.removeItem(LOCK_KEY)
      }
    }
    if (!occupied) {
      window.localStorage.setItem(LOCK_KEY, JSON.stringify({ token, at: Date.now() }))
      const written = window.localStorage.getItem(LOCK_KEY)
      let mine = false
      try { mine = (JSON.parse(written ?? 'null') as { token?: string } | null)?.token === token } catch { mine = false }
      if (mine) {
        try {
          return operation()
        } finally {
          const current = window.localStorage.getItem(LOCK_KEY)
          try {
            if ((JSON.parse(current ?? 'null') as { token?: string } | null)?.token === token) {
              window.localStorage.removeItem(LOCK_KEY)
            }
          } catch { window.localStorage.removeItem(LOCK_KEY) }
        }
      }
    }
    if (Date.now() > deadline) return operation()
    spin(15)
  }
}

export function resetRows(key: string): EntryRow[] {
  return mutateRows(key, (rows) => {
    const seeded = clone(SEED_ROWS[key] ?? [])
    // 重置模块时保留已经登记的正式记录，只把练习示例重新铺回；
    // 这样刚登记的正式白名单不会在补回练习时被清掉。正式记录若占用了
    // 示例条目的编号，就给示例顺延编号，避免出现重复 id。
    const formal = rows.filter((row) => !row.practice)
    const used = new Set(formal.map((row) => Number(row.id)))
    let nextId = Math.max(0, ...used)
    const practices = seeded.map((row) => {
      if (!used.has(Number(row.id))) return row
      const copy = { ...row, id: ++nextId }
      used.add(copy.id)
      return copy
    })
    const next = key === 'whitelist' ? [...formal, ...practices] : seeded
    return { rows: next, result: next }
  })
}

export function storageKey(): string {
  return STORAGE_KEY
}
