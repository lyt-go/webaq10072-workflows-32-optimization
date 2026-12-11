import type { EntryRow } from './types'

/**
 * 练习条目的共享范围。
 * - shared：补回的练习条目对所有页面可见；
 * - origin：练习条目只在发起补回的页面可见，其他页面不能拿它做培训交接。
 */
export type PracticeMode = 'shared' | 'origin'

const MODE_KEY = 'inject-filter-desk:practice-mode'
const PAGE_KEY = 'inject-filter-desk:page-id'

export function practiceMode(): PracticeMode {
  if (typeof window === 'undefined' || !window.localStorage) return 'shared'
  return window.localStorage.getItem(MODE_KEY) === 'origin' ? 'origin' : 'shared'
}

export function setPracticeMode(mode: PracticeMode): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  window.localStorage.setItem(MODE_KEY, mode)
}

/** 当前页面的标识，同一标签页内跳转保持不变，另一个标签页则是另一页。 */
export function currentPageId(): string {
  if (typeof window === 'undefined') return 'server'
  try {
    let id = window.sessionStorage.getItem(PAGE_KEY)
    if (!id) {
      id = `page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      window.sessionStorage.setItem(PAGE_KEY, id)
    }
    return id
  } catch {
    return 'page-local'
  }
}

export function isPracticeRow(row: EntryRow): boolean {
  return row.practice === true
}

export function isPracticeVisible(
  row: EntryRow,
  viewer: string = currentPageId(),
  mode: PracticeMode = practiceMode(),
): boolean {
  if (!isPracticeRow(row)) return true
  if (mode === 'shared') return true
  return row.practiceOwner === viewer
}

export function visibleRows(
  rows: EntryRow[],
  viewer: string = currentPageId(),
  mode: PracticeMode = practiceMode(),
): EntryRow[] {
  return rows.filter((row) => isPracticeVisible(row, viewer, mode))
}

/**
 * 运营概览按模块统计时使用：练习限发起页时，概览只统计正式记录，
 * 因此共享时包含 7 条练习，限发起页时只保留正式台账。
 */
export function overviewRows(key: string, rows: EntryRow[]): EntryRow[] {
  if (key !== 'whitelist') return rows
  return practiceMode() === 'shared' ? rows : rows.filter((row) => !isPracticeRow(row))
}
