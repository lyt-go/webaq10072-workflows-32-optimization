/** 工作台的记录、分页结果与操作回执。 */

export type EntryRow = {
  id: number
  status: string
  pending: boolean
  abnormal: boolean
  /** 练习条目：由补回动作生成，与正式登记记录区分。 */
  practice?: boolean
  /** 练习条目的稳定标识，用于重复补回时去重。 */
  practiceKey?: string
  /** 发起补回的页面标识；练习限发起页时据此筛选。 */
  practiceOwner?: string
  [field: string]: string | number | boolean | undefined
}

export type ModuleMeta = {
  key: string
  name: string
  entity: string
  desc: string
  fields: string[]
  statuses: string[]
  actions: string[]
  actionTargets: Record<string, string>
  hold?: { action: string; source: string; match_field: string; source_status: string; message: string } | null
  metrics: string[]
}

export type PageResult = {
  items: EntryRow[]
  /** 当前筛选条件下命中的条数。 */
  total: number
  /** 未加筛选时当前页面可见的条数，用于区分“台账为空”和“查无匹配”。 */
  allTotal: number
  page: number
  size: number
}

export type ActionResult = {
  ok: boolean
  message: string
}

export type OverviewResult = {
  cards: { label: string; value: number }[]
  modules: { name: string; created: number; pending: number; abnormal: number }[]
}
