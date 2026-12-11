export type ReceiptDocument = { materialTitle: string; body: string; revision: number; receivedAt: string; usage?: '正式' | '培训'; source?: { module: string; row: number; title: string; state: string; practice?: boolean } }

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export async function readReceipt(file: File): Promise<ReceiptDocument> {
  if (file.size > 1024 * 1024) throw new Error('回执文件不能超过 1 MiB')
  let value: unknown
  try { value = JSON.parse(await file.text()) }
  catch { throw new Error('回执文件内容无法读取为 JSON') }
  if (!record(value) || value.version !== 1 || !record(value.receipt)) throw new Error('未识别的回执格式')
  const { materialTitle, body, revision, receivedAt } = value.receipt
  if (typeof materialTitle !== 'string' || !materialTitle.trim() || materialTitle.length > 80
      || typeof body !== 'string' || !body.trim() || body.length > 60000
      || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1
      || typeof receivedAt !== 'string' || !Number.isFinite(Date.parse(receivedAt))) {
    throw new Error('回执缺少有效标题、正文、版本或领取时间')
  }
  const usage = value.receipt.usage === '培训' ? '培训' as const : value.receipt.usage === '正式' ? '正式' as const : undefined
  const rawSource = value.receipt.source
  const source = record(rawSource)
    && typeof rawSource.module === 'string'
    && typeof rawSource.row === 'number'
    && typeof rawSource.title === 'string'
    && typeof rawSource.state === 'string'
    ? { module: rawSource.module, row: rawSource.row, title: rawSource.title, state: rawSource.state, practice: rawSource.practice === true }
    : undefined
  return { materialTitle, body, revision, receivedAt, usage, source }
}
