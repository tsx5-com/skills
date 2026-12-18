import { readFile } from 'node:fs/promises'

import { request } from '../client.mjs'
import { loadConfig } from '../config.mjs'
import {
  formatDraftTasksList,
  printJson,
  printKeyValue,
  printListMeta
} from '../format.mjs'
import { flagBool, flagInt, flagString } from '../parse-args.mjs'

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
export async function runDraftTasks(ctx) {
  const sub = ctx.positional[0]
  if (sub === 'list') {
    await listDraftTasks(ctx)
    return
  }
  if (sub === 'get') {
    await getDraftTask(ctx)
    return
  }
  if (sub === 'create') {
    await createDraftTask(ctx)
    return
  }
  if (sub === 'create-split') {
    await createSplitDraftTasks(ctx)
    return
  }
  if (sub === 'start') {
    await startDraftTask(ctx)
    return
  }
  if (sub === 'cancel') {
    await cancelDraftTask(ctx)
    return
  }
  if (sub === 'delete') {
    await deleteDraftTask(ctx)
    return
  }
  throw new Error(
    '用法: yongcun draft-tasks list|get|create|create-split|start|cancel|delete'
  )
}

/** @param {string} raw */
function parseCsvList(raw) {
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
}

/**
 * --layout-mode 映射 body.layoutMode（存稿成功后后台一键排版的三档样式）。
 * 合法值只有三档，拼错会在 Bridge 被 400，但 CLI 侧先拦可以给更直白的报错。
 * @param {Record<string, string | boolean>} flags
 * @param {Record<string, unknown>} body
 */
function applyLayoutModeFlag(flags, body) {
  const raw = flagString(flags, 'layout-mode')
  if (raw === undefined) return
  if (raw !== 'keep' && raw !== 'standard' && raw !== 'thin') {
    throw new Error(
      '--layout-mode 须为 keep（保持原排版，默认）| standard（官方标准排版）| thin（官方简约排版）'
    )
  }
  body.layoutMode = raw
}

/**
 * --default-cover-image-index 映射 body.defaultCoverImageIndex（稿件未设封面时取正文第 N 张图作封面）。
 * 只接受 >= 1 的整数：0 / 小数 / 拼错在 CLI 侧先拦，而非静默收敛成别的张数。
 * @param {Record<string, string | boolean>} flags
 * @param {Record<string, unknown>} body
 * @returns {void}
 */
function applyDefaultCoverImageIndexFlag(flags, body) {
  const raw = flagInt(flags, 'default-cover-image-index')
  if (raw === undefined) return
  if (!Number.isInteger(raw) || raw < 1) {
    throw new Error(
      '--default-cover-image-index 须为 >= 1 的整数（取正文第几张图作缺省封面，默认 1；文中取不到则不设封面）'
    )
  }
  body.defaultCoverImageIndex = raw
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function listDraftTasks(ctx) {
  const config = await loadConfig()
  const data = /** @type {{ items: Record<string, unknown>[], total: number, page: number, pageSize: number }} */ (
    await request(config, '/v1/batch-draft-tasks', {
      query: {
        q: flagString(ctx.flags, 'q'),
        status: flagString(ctx.flags, 'status'),
        contentType: flagString(ctx.flags, 'content-type'),
        completed: flagString(ctx.flags, 'completed'),
        publish: flagString(ctx.flags, 'publish'),
        page: flagInt(ctx.flags, 'page'),
        pageSize: flagInt(ctx.flags, 'page-size') ?? flagInt(ctx.flags, 'pageSize')
      }
    })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  formatDraftTasksList(data.items ?? [])
  printListMeta(data)
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function getDraftTask(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun draft-tasks get <id>')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/batch-draft-tasks/${encodeURIComponent(id)}`)

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function createDraftTask(ctx) {
  const account = flagString(ctx.flags, 'account')
  const manuscriptsRaw = flagString(ctx.flags, 'manuscripts')
  if (!account || !manuscriptsRaw) {
    throw new Error(
      '用法: yongcun draft-tasks create --account <id> --manuscripts <id1,id2,...> [--content-mode article|note] [--layout-mode keep|standard|thin] [--default-cover-image-index <n>] [--payload-file <json>] [--start] [--json]'
    )
  }

  /** @type {Record<string, unknown>} */
  let body = {
    accountId: account,
    manuscriptIds: parseCsvList(manuscriptsRaw)
  }

  const contentModeRaw = flagString(ctx.flags, 'content-mode')
  if (contentModeRaw !== undefined) {
    // sticker 为贴图别名，与 UI「贴图」一致；Bridge 字段为 note
    const normalized =
      contentModeRaw === 'sticker' ? 'note' : contentModeRaw
    if (normalized !== 'article' && normalized !== 'note') {
      throw new Error('--content-mode 须为 article（图文）或 note（贴图；亦接受 sticker）')
    }
    body.contentMode = normalized
  }

  applyLayoutModeFlag(ctx.flags, body)
  applyDefaultCoverImageIndexFlag(ctx.flags, body)

  const payloadFile = flagString(ctx.flags, 'payload-file')
  if (payloadFile) {
    const parsed = JSON.parse(await readFile(payloadFile, 'utf8'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('--payload-file 须为 JSON 对象')
    }
    // payload 覆盖同名 CLI flags（含 contentMode / layoutMode / defaultCoverImageIndex）
    body = { ...body, ...parsed }
  }

  if (flagBool(ctx.flags, 'start')) {
    body.start = true
  }

  const config = await loadConfig()
  const data = await request(config, '/v1/batch-draft-tasks', { method: 'POST', body })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function createSplitDraftTasks(ctx) {
  const account = flagString(ctx.flags, 'account')
  const manuscriptsRaw = flagString(ctx.flags, 'manuscripts')
  if (!account || !manuscriptsRaw) {
    throw new Error(
      '用法: yongcun draft-tasks create-split --account <id> --manuscripts <id1,id2,...> [--manuscripts-per-tweet <n>] [--manuscripts-per-tweet-random <min-max>] [--chunk-sizes <n1,n2,...>] [--content-mode article|note] [--layout-mode keep|standard|thin] [--default-cover-image-index <n>] [--payload-file <json>] [--start] [--json]'
    )
  }

  const perTweetRaw = flagString(ctx.flags, 'manuscripts-per-tweet')
  const randomRaw = flagString(ctx.flags, 'manuscripts-per-tweet-random')
  const chunkSizesRaw = flagString(ctx.flags, 'chunk-sizes')
  const splitOptionCount = [perTweetRaw, randomRaw, chunkSizesRaw].filter(
    (value) => value !== undefined
  ).length
  if (splitOptionCount >= 2) {
    throw new Error(
      '--manuscripts-per-tweet、--manuscripts-per-tweet-random、--chunk-sizes 三选一，不能同时指定'
    )
  }

  /** @type {Record<string, unknown>} */
  let body = {
    accountId: account,
    manuscriptIds: parseCsvList(manuscriptsRaw)
  }

  if (perTweetRaw !== undefined) {
    const perTweet = Number(perTweetRaw)
    if (!Number.isInteger(perTweet)) {
      throw new Error('--manuscripts-per-tweet 须为正整数')
    }
    body.manuscriptsPerTweet = perTweet
  }

  if (randomRaw !== undefined) {
    const match = randomRaw.match(/^(\d+)-(\d+)$/)
    if (!match) {
      throw new Error('--manuscripts-per-tweet-random 须为 <min>-<max>，如 1-8')
    }
    body.randomMin = Number(match[1])
    body.randomMax = Number(match[2])
  }

  if (chunkSizesRaw !== undefined) {
    const sizes = parseCsvList(chunkSizesRaw).map((value) => {
      const n = Number(value)
      if (!Number.isFinite(n) || !Number.isInteger(n)) {
        throw new Error('--chunk-sizes 须为逗号分隔的整数')
      }
      return n
    })
    body.chunkSizes = sizes
  }

  const contentModeRaw = flagString(ctx.flags, 'content-mode')
  if (contentModeRaw !== undefined) {
    // sticker 为贴图别名，与 UI「贴图」一致；Bridge 字段为 note
    const normalized =
      contentModeRaw === 'sticker' ? 'note' : contentModeRaw
    if (normalized !== 'article' && normalized !== 'note') {
      throw new Error('--content-mode 须为 article（图文）或 note（贴图；亦接受 sticker）')
    }
    body.contentMode = normalized
  }

  applyLayoutModeFlag(ctx.flags, body)
  applyDefaultCoverImageIndexFlag(ctx.flags, body)

  const payloadFile = flagString(ctx.flags, 'payload-file')
  if (payloadFile) {
    const parsed = JSON.parse(await readFile(payloadFile, 'utf8'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('--payload-file 须为 JSON 对象')
    }
    // payload 覆盖同名 CLI flags（含 contentMode / layoutMode / defaultCoverImageIndex / 切分字段）
    body = { ...body, ...parsed }
  }

  if (flagBool(ctx.flags, 'start')) {
    body.start = true
  }

  const config = await loadConfig()
  const data = /** @type {{ created?: Array<{ id?: string }>, chunkSizes?: number[] }} */ (
    await request(config, '/v1/batch-draft-tasks/create-split', { method: 'POST', body })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  const created = Array.isArray(data.created) ? data.created : []
  process.stdout.write(`任务数: ${created.length}\n`)
  process.stdout.write(`chunkSizes: ${JSON.stringify(data.chunkSizes ?? [])}\n`)
  for (const item of created) {
    if (item?.id !== undefined) {
      process.stdout.write(`id: ${item.id}\n`)
    }
  }
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function startDraftTask(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun draft-tasks start <id> [--json]')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/batch-draft-tasks/${encodeURIComponent(id)}/start`, {
    method: 'POST',
    body: {}
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function cancelDraftTask(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun draft-tasks cancel <id> [--json]')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/batch-draft-tasks/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body: {}
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function deleteDraftTask(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun draft-tasks delete <id> --confirm [--json]')
  }
  if (!flagBool(ctx.flags, 'confirm')) {
    throw new Error('须 --confirm')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/batch-draft-tasks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    body: { confirm: true }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}
