import { readFile } from 'node:fs/promises'

import { request } from '../client.mjs'
import { loadConfig } from '../config.mjs'
import {
  formatPublishTasksList,
  printJson,
  printKeyValue,
  printListMeta
} from '../format.mjs'
import { flagBool, flagInt, flagString } from '../parse-args.mjs'

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
export async function runPublishTasks(ctx) {
  const sub = ctx.positional[0]
  if (sub === 'list') {
    await listPublishTasks(ctx)
    return
  }
  if (sub === 'get') {
    await getPublishTask(ctx)
    return
  }
  if (sub === 'from-batch-draft') {
    await createFromBatchDraft(ctx)
    return
  }
  if (sub === 'from-drafts') {
    await createFromDrafts(ctx)
    return
  }
  if (sub === 'from-first-drafts') {
    await createFromFirstDrafts(ctx)
    return
  }
  if (sub === 'start') {
    await startPublishTask(ctx)
    return
  }
  if (sub === 'start-batch') {
    await startPublishTasksBatch(ctx)
    return
  }
  if (sub === 'start-all-pending') {
    await startAllPendingPublishTasks(ctx)
    return
  }
  throw new Error(
    '用法: yongcun publish-tasks list|get|from-batch-draft|from-drafts|from-first-drafts|start|start-batch|start-all-pending'
  )
}

/** @param {string} raw */
function parseCsvList(raw) {
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function listPublishTasks(ctx) {
  const config = await loadConfig()
  const data = /** @type {{ items: Record<string, unknown>[], total: number, page: number, pageSize: number }} */ (
    await request(config, '/v1/publish-tasks', {
      query: {
        q: flagString(ctx.flags, 'q'),
        status: flagString(ctx.flags, 'status'),
        page: flagInt(ctx.flags, 'page'),
        pageSize: flagInt(ctx.flags, 'page-size') ?? flagInt(ctx.flags, 'pageSize')
      }
    })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  formatPublishTasksList(data.items ?? [])
  printListMeta(data)
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function getPublishTask(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun publish-tasks get <id>')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/publish-tasks/${encodeURIComponent(id)}`)

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/**
 * 服务端只认两位时分，而 `--schedule-hour 8 --schedule-minute 0` 是最自然的写法，
 * 这里统一补零，别把合法时刻交给服务端去拒。
 * @param {string} raw
 * @param {string} flagName
 */
function padScheduleUnit(raw, flagName) {
  const text = raw.trim()
  if (!/^\d{1,2}$/.test(text)) {
    throw new Error(`--${flagName} 须为一或两位数字`)
  }
  return text.padStart(2, '0')
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
export function buildScheduleFromFlags(flags) {
  const dateLabel = flagString(flags, 'schedule-date')
  const hour = flagString(flags, 'schedule-hour')
  const minute = flagString(flags, 'schedule-minute')
  const hasAny = dateLabel !== undefined || hour !== undefined || minute !== undefined
  if (!hasAny) {
    return undefined
  }
  if (!dateLabel || hour === undefined || minute === undefined) {
    throw new Error(
      '定时发表须同时提供 --schedule-date、--schedule-hour、--schedule-minute'
    )
  }
  return {
    dateLabel: dateLabel.trim(),
    hour: padScheduleUnit(hour, 'schedule-hour'),
    minute: padScheduleUnit(minute, 'schedule-minute')
  }
}

/**
 * `--no-mass-send-notify` 出现时返回 false，否则 undefined —— 不传该字段，
 * 由服务端沿用默认开启，避免 CLI 把「未指定」误表达成「显式开启」。
 * @param {Record<string, string | boolean>} flags
 */
function buildMassSendNotifyFromFlags(flags) {
  return flagBool(flags, 'no-mass-send-notify') ? false : undefined
}

/**
 * `--comment-entries '<json>'` 解析为 [{ content, electEnabled?, topEnabled? }]。
 * 多条留言常含换行，逐个 flag 传不现实，故走 JSON；内容合法性由服务端复核。
 * @param {Record<string, string | boolean>} flags
 */
function buildCommentEntriesFromFlags(flags) {
  const raw = flagString(flags, 'comment-entries')
  if (raw === undefined) return undefined
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error("--comment-entries 须为合法 JSON，如 '[{\"content\":\"写得真好\"}]'")
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('--comment-entries 须为非空 JSON 数组')
  }
  return parsed
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function loadDraftsFromFlags(flags) {
  const draftsRaw = flagString(flags, 'drafts')
  const draftsFile = flagString(flags, 'drafts-file')
  if (!draftsRaw && !draftsFile) {
    throw new Error(
      "用法: yongcun publish-tasks from-drafts --drafts '<json>' | --drafts-file <path> [--schedule-date <label> --schedule-hour <h> --schedule-minute <m>] [--no-mass-send-notify] [--comment-entries '<json>'] [--start] [--json]"
    )
  }
  if (draftsRaw && draftsFile) {
    throw new Error('--drafts 与 --drafts-file 互斥')
  }
  const parsed = draftsFile
    ? JSON.parse(await readFile(draftsFile, 'utf8'))
    : JSON.parse(draftsRaw)
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('drafts 须为非空 JSON 数组')
  }
  return parsed
}

/**
 * @param {{ created?: Record<string, unknown>[], skippedDuplicate?: number, skippedIneligible?: number, skippedNoDraft?: number }} result
 */
function printPublishTasksCreateResult(result) {
  const created = result.created ?? []
  const skipParts = []
  if (result.skippedDuplicate !== undefined) {
    skipParts.push(`跳过重复 ${result.skippedDuplicate}`)
  }
  if (result.skippedIneligible !== undefined) {
    skipParts.push(`不符合 ${result.skippedIneligible}`)
  }
  if (result.skippedNoDraft !== undefined) {
    skipParts.push(`无草稿 ${result.skippedNoDraft}`)
  }
  const suffix = skipParts.length > 0 ? `（${skipParts.join('，')}）` : ''
  process.stdout.write(`创建 ${created.length} 条发表任务${suffix}\n`)
  if (created.length > 0) {
    formatPublishTasksList(created)
  }
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function createFromBatchDraft(ctx) {
  const tasksRaw = flagString(ctx.flags, 'tasks')
  if (!tasksRaw) {
    throw new Error(
      "用法: yongcun publish-tasks from-batch-draft --tasks <id1,id2,...> [--schedule-date <label> --schedule-hour <h> --schedule-minute <m>] [--no-mass-send-notify] [--comment-entries '<json>'] [--start] [--json]"
    )
  }

  /** @type {Record<string, unknown>} */
  const body = { batchDraftTaskIds: parseCsvList(tasksRaw) }
  const schedule = buildScheduleFromFlags(ctx.flags)
  if (schedule) {
    body.schedule = schedule
  }
  if (buildMassSendNotifyFromFlags(ctx.flags) === false) {
    body.massSendNotify = false
  }
  const commentEntries = buildCommentEntriesFromFlags(ctx.flags)
  if (commentEntries) {
    if (schedule) {
      throw new Error('定时发表不可同时开启发表后留言')
    }
    body.commentEntries = commentEntries
  }
  if (flagBool(ctx.flags, 'start')) {
    body.start = true
  }

  const config = await loadConfig()
  const data = await request(config, '/v1/publish-tasks/from-batch-draft', {
    method: 'POST',
    body
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printPublishTasksCreateResult(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function createFromDrafts(ctx) {
  const drafts = await loadDraftsFromFlags(ctx.flags)

  /** @type {Record<string, unknown>} */
  const body = { drafts }
  const schedule = buildScheduleFromFlags(ctx.flags)
  if (schedule) {
    body.schedule = schedule
  }
  if (buildMassSendNotifyFromFlags(ctx.flags) === false) {
    body.massSendNotify = false
  }
  const commentEntries = buildCommentEntriesFromFlags(ctx.flags)
  if (commentEntries) {
    if (schedule) {
      throw new Error('定时发表不可同时开启发表后留言')
    }
    body.commentEntries = commentEntries
  }
  if (flagBool(ctx.flags, 'start')) {
    body.start = true
  }

  const config = await loadConfig()
  const data = await request(config, '/v1/publish-tasks/from-drafts', {
    method: 'POST',
    body
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printPublishTasksCreateResult(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function createFromFirstDrafts(ctx) {
  const accountsRaw = flagString(ctx.flags, 'accounts')
  const draftType = flagString(ctx.flags, 'draft-type')
  if (!accountsRaw || !draftType) {
    throw new Error(
      "用法: yongcun publish-tasks from-first-drafts --accounts <id1,id2,...> --draft-type article|sticker [--no-mass-send-notify] [--comment-entries '<json>'] [--json]"
    )
  }
  if (draftType !== 'article' && draftType !== 'sticker') {
    throw new Error('--draft-type 须为 article 或 sticker')
  }

  /** @type {Record<string, unknown>} */
  const body = {
    accountIds: parseCsvList(accountsRaw),
    draftType
  }
  if (buildMassSendNotifyFromFlags(ctx.flags) === false) {
    body.massSendNotify = false
  }
  const commentEntries = buildCommentEntriesFromFlags(ctx.flags)
  if (commentEntries) {
    body.commentEntries = commentEntries
  }

  const config = await loadConfig()
  const data = await request(config, '/v1/publish-tasks/from-first-drafts', {
    method: 'POST',
    body
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printPublishTasksCreateResult(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function startPublishTask(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun publish-tasks start <id> [--json]')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/publish-tasks/${encodeURIComponent(id)}/start`, {
    method: 'POST',
    body: {}
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function startPublishTasksBatch(ctx) {
  const idsRaw = flagString(ctx.flags, 'ids')
  if (!idsRaw) {
    throw new Error('用法: yongcun publish-tasks start-batch --ids <id1,id2,...> [--json]')
  }

  const config = await loadConfig()
  const data = await request(config, '/v1/publish-tasks/start-batch', {
    method: 'POST',
    body: { ids: parseCsvList(idsRaw) }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function startAllPendingPublishTasks(ctx) {
  const config = await loadConfig()
  const data = await request(config, '/v1/publish-tasks/start-all-pending', {
    method: 'POST',
    body: {}
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}
