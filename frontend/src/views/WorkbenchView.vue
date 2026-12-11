<template>
  <section class="page" :data-module="meta.key">
    <header class="page-head">
      <div>
        <h2>{{ meta.name }}</h2>
        <p class="page-desc">{{ meta.desc }}</p>
      </div>
      <div class="page-actions">
        <button class="btn primary" data-testid="open-create" type="button" @click="openCreate">登记{{ meta.entity }}</button>
        <button class="btn" data-testid="export" type="button" @click="exportRows">导出{{ meta.name }}清单</button>
        <button class="btn" type="button" @click="batchConfirm">批量提交确认</button>
        <button v-if="practiceCount" class="btn" data-testid="restore-practice" type="button" :disabled="restoring" @click="restoreExamples">
          {{ restoring ? '补回中…' : '补回练习条目' }}
        </button>
        <button class="btn" type="button" @click="resetCurrentModule">重置本模块</button>
      </div>
    </header>

    <p v-if="practiceCount" class="practice-bar">
      <label>练习示例
        <select data-testid="practice-scope" :value="mode" @change="changePracticeMode">
          <option value="shared">共享（所有页面可见）</option>
          <option value="origin">仅发起补回的页面</option>
        </select>
      </label>
      <span class="practice-hint">练习条目带有「练习」标记，可随时补回；正式登记记录不受影响。</span>
    </p>

    <div class="stat-row">
      <article v-for="item in stats" :key="item.label" class="stat-card">
        <span class="stat-label">{{ item.label }}</span>
        <strong class="stat-value">{{ item.value }}</strong>
      </article>
    </div>

    <p class="status-legend">
      <span v-for="item in statusSummary" :key="item.status" class="legend-item">{{ item.status }}：{{ item.count }}</span>
    </p>

    <form class="filter-bar" @submit.prevent="reload">
      <label v-for="field in filterFields" :key="field" class="filter-item">
        <span>{{ field }}</span>
        <input v-model="filters[field]" :data-testid="`filter-${field}`" :placeholder="`按${field}检索`" />
      </label>
      <button class="btn" data-testid="query" type="submit">查询</button>
      <button class="btn ghost" data-testid="reset" type="button" @click="resetFilters">重置条件</button>
    </form>

    <div class="table-scroll">
      <table class="data-table fixed" :style="{ width: `${tableWidth}px` }" data-testid="entry-table">
        <colgroup>
          <col v-for="(width, index) in columnWidths" :key="index" :style="{ width: `${width}px` }" />
        </colgroup>
        <thead>
          <tr>
            <th v-for="column in meta.fields" :key="column">{{ column }}</th>
            <th>当前状态</th>
            <th>可执行动作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="String(row.id)" :data-testid="`row-${row.id}`" :data-status="String(row.status)">
            <td v-for="(column, index) in meta.fields" :key="column">
              <span v-if="index === 0 && row.practice" class="practice-tag" :data-testid="`practice-${row.id}`">练习</span>
              {{ row[column] ?? '—' }}
            </td>
            <td>{{ row.status }}</td>
            <td class="row-actions">
              <button v-for="action in meta.actions" :key="action" class="link" type="button"
                :data-testid="`action-${row.id}-${action}`" @click="runAction(action, row)">{{ action }}</button>
            </td>
          </tr>
          <tr v-if="!rows.length">
            <td :colspan="meta.fields.length + 2" class="empty-state" :data-testid="filtersActive ? 'empty-filtered' : 'empty-ledger'">
              <template v-if="filtersActive">
                没有符合当前查询条件的{{ meta.name }}<template v-if="allTotal === 0">（台账当前共 0 条）</template>，可调整或清除条件后重试
              </template>
              <template v-else>暂无{{ meta.name }}数据，可先登记{{ meta.entity }}</template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="showCreate" class="modal-backdrop" data-testid="create-modal">
      <form class="modal" @submit.prevent="submitCreate">
        <h3>登记{{ meta.entity }}</h3>
        <label v-for="field in meta.fields" :key="field" class="create-field">
          <span>{{ field }}</span>
          <input v-model="createValues[field]" :data-testid="`create-${field}`"
            :required="meta.fields.slice(0, 3).includes(field)" />
        </label>
        <div class="page-actions">
          <button class="btn" type="button" @click="showCreate = false">取消</button>
          <button class="btn primary" data-testid="submit-create" type="submit" :disabled="creating">
            {{ creating ? '提交中…' : '确认登记' }}
          </button>
        </div>
      </form>
    </div>

    <footer class="page-foot">
      <span data-testid="entry-total">
        共 {{ total }} 条{{ meta.name }}记录
        <template v-if="filtersActive">（未筛选共 {{ allTotal }} 条）</template>
      </span>
      <span v-if="errorMessage" class="error-text">{{ errorMessage }}</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  createEntry, downloadEntries, listEntries, moduleMeta, practiceExampleCount,
  resetModule, restorePractice, runAction as applyAction, batchRunAction,
} from '@/api/local-service'
import { practiceMode, setPracticeMode, type PracticeMode } from '@/data/practice'
import type { EntryRow } from '@/data/types'

const props = defineProps<{ moduleKey: string }>()
const meta = moduleMeta(props.moduleKey)
const rows = ref<EntryRow[]>([])
const total = ref(0)
const allTotal = ref(0)
const errorMessage = ref('')
const filters = ref<Record<string, string>>({})
const filterFields = meta.fields.slice(0, 3)
const showCreate = ref(false)
const creating = ref(false)
const restoring = ref(false)
const createValues = ref<Record<string, string>>({})
const practiceCount = practiceExampleCount(meta.key)
const mode = ref<PracticeMode>(practiceMode())

const filtersActive = computed(() => Object.values(filters.value).some((value) => value.trim() !== ''))
const tableWidth = computed(() => columnWidths.value.reduce((sum, width) => sum + width, 0))
// 固定列宽：表头不再随结果条数伸缩，横滚起点三个表头的左缘保持稳定；
// 备注等长字段仍占足够宽度，可在表格内横滚查看。
const columnWidths = computed(() => [
  ...meta.fields.map((field) => {
    if (field === '备注') return 320
    if (field === '稿件标识') return 144
    if (field === '经手编辑') return 120
    if (field === '登记日期') return 116
    return 132
  }),
  96,
  188,
])

const stats = computed(() => [
  { label: meta.metrics[0], value: allTotal.value },
  { label: meta.metrics[1], value: rows.value.filter((row) => row.status === meta.statuses[1]).length },
  { label: meta.metrics[2], value: rows.value.filter((row) => row.status === (meta.statuses.includes('已确认') ? '已确认' : meta.statuses[meta.statuses.length - 1])).length },
])

const statusSummary = computed(() =>
  meta.statuses.map((status) => ({ status, count: rows.value.filter((row) => String(row.status) === status).length })),
)

function resetFilters() { filters.value = {}; void reload() }

async function exportRows() {
  errorMessage.value = ''
  try { await downloadEntries(meta.key, filters.value) } catch (error) { errorMessage.value = error instanceof Error ? error.message : '导出失败' }
}

function openCreate() { createValues.value = Object.fromEntries(meta.fields.map((field) => [field, ''])); errorMessage.value = ''; showCreate.value = true }

async function submitCreate() {
  creating.value = true; errorMessage.value = ''
  try { const result = await createEntry(meta.key, createValues.value); if (!result.ok) throw new Error(result.message); showCreate.value = false; await reload() }
  catch (error) { errorMessage.value = error instanceof Error ? error.message : '登记失败' }
  finally { creating.value = false }
}

async function runAction(action: string, row: EntryRow) {
  errorMessage.value = ''
  try { const result = await applyAction(meta.key, Number(row.id), action); if (!result.ok) throw new Error(result.message); await reload() }
  catch (error) { errorMessage.value = error instanceof Error ? error.message : '操作失败' }
}

async function batchConfirm() {
  errorMessage.value = ''
  try { const result = await batchRunAction(meta.key, '提交确认'); errorMessage.value = result.message; await reload() }
  catch (error) { errorMessage.value = error instanceof Error ? error.message : '批量确认失败' }
}

async function restoreExamples() {
  restoring.value = true; errorMessage.value = ''
  try { const result = await restorePractice(meta.key); if (!result.ok) throw new Error(result.message); await reload() }
  catch (error) { errorMessage.value = error instanceof Error ? error.message : '补回练习失败' }
  finally { restoring.value = false }
}

function changePracticeMode(event: Event) {
  mode.value = (event.target as HTMLSelectElement).value as PracticeMode
  setPracticeMode(mode.value)
  void reload()
}

async function resetCurrentModule() {
  if (confirm(`确定要重置${meta.name}模块为初始示例数据吗？`)) {
    // 重置同时清掉查询条件，否则重置后的示例数据仍会被原条件筛掉。
    filters.value = {}
    errorMessage.value = ''
    resetModule(meta.key)
    await reload()
  }
}

let requestNumber = 0
async function reload() {
  const current = ++requestNumber; errorMessage.value = ''
  try {
    const payload = await listEntries(meta.key, filters.value)
    if (current !== requestNumber) return
    rows.value = payload.items
    total.value = payload.total
    allTotal.value = payload.allTotal
  }
  catch (error) { if (current === requestNumber) errorMessage.value = error instanceof Error ? error.message : '业务列表读取失败' }
}

// 另一页登记或补回练习后，本页切回来时重新读取最新台账。
function syncFromOtherPage() { void reload() }
function onVisibility() { if (document.visibilityState === 'visible') syncFromOtherPage() }

onMounted(() => {
  void reload()
  window.addEventListener('storage', syncFromOtherPage)
  window.addEventListener('focus', syncFromOtherPage)
  document.addEventListener('visibilitychange', onVisibility)
})
onUnmounted(() => {
  window.removeEventListener('storage', syncFromOtherPage)
  window.removeEventListener('focus', syncFromOtherPage)
  document.removeEventListener('visibilitychange', onVisibility)
})
</script>
