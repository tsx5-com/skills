import { request } from '../client.mjs'
import { loadConfig } from '../config.mjs'
import {
  formatCommentTasksList,
  printJson,
  printKeyValue,
  printListMeta
} from '../format.mjs'
import { flagBool, flagInt, flagString } from '../parse-args.mjs'

const CREATE_USAGE =
  "用法: yongcun comment-tasks create --source publish_tasks|draft_tasks|mp_published --comment-entries '<json>' (--tasks <id1,id2,...> | --account <id> --posts '<json>') [--no-start] [--json]"

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
export async function runCommentTasks(ctx) {
  const sub = ctx.positional[0]
  if (sub === 'list') {
    await listCommentTasks(ctx)
    return
  }
  if (sub === 'get') {
    await getCommentTask(ctx)
    return
  }
  if (sub === 'create') {
    await createCommentTasks(ctx)
    return
  }
  throw new Error('用法: yongcun comment-tasks list|get|create')
}

/** @param {string} raw */
function parseCsvList(raw) {
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
}

/**
 * @param {Record<string, string | boolean>} flags
 */
function buildCommentEntriesFromFlags(flags) {
  const raw = flagString(flags, 'comment-entries')
  if (raw === undefined) {
    throw new Error(CREATE_USAGE)
  }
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

/**
 * 默认开跑；`--no-start` 显式传 start:false。
 * @param {Record<string, string | boolean>} flags
 */
function buildStartFromFlags(flags) {
  if (flagBool(flags, 'no-start')) {
    return false
  }
  return true
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function listCommentTasks(ctx) {
  const config = await loadConfig()
  const data = /** @type {{ items: Record<string, unknown>[], total: number, page: number, pageSize: number }} */ (
    await request(config, '/v1/comment-tasks', {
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

  formatCommentTasksList(data.items ?? [])
  printListMeta(data)
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function getCommentTask(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun comment-tasks get <id> [--json]')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/comment-tasks/${encodeURIComponent(id)}`)

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function createCommentTasks(ctx) {
  const source = flagString(ctx.flags, 'source')
  if (
    source !== 'publish_tasks' &&
    source !== 'draft_tasks' &&
    source !== 'mp_published'
  ) {
    throw new Error(CREATE_USAGE)
  }

  const commentEntries = buildCommentEntriesFromFlags(ctx.flags)

  /** @type {Record<string, unknown>} */
  const body = {
    source,
    commentEntries,
    start: buildStartFromFlags(ctx.flags)
  }

  if (source === 'publish_tasks' || source === 'draft_tasks') {
    const tasksRaw = flagString(ctx.flags, 'tasks')
    if (!tasksRaw) {
      throw new Error(CREATE_USAGE)
    }
    const ids = parseCsvList(tasksRaw)
    if (source === 'publish_tasks') {
      body.publishTaskIds = ids
    } else {
      body.batchDraftTaskIds = ids
    }
  } else {
    const accountId = flagString(ctx.flags, 'account')
    const postsRaw = flagString(ctx.flags, 'posts')
    if (!accountId || !postsRaw) {
      throw new Error(CREATE_USAGE)
    }
    let posts
    try {
      posts = JSON.parse(postsRaw)
    } catch {
      throw new Error("--posts 须为合法 JSON 数组")
    }
    if (!Array.isArray(posts) || posts.length === 0) {
      throw new Error('--posts 须为非空 JSON 数组')
    }
    body.accountId = accountId.trim()
    body.posts = posts
  }

  const config = await loadConfig()
  const data = await request(config, '/v1/comment-tasks', {
    method: 'POST',
    body
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printCommentTasksCreateResult(/** @type {Record<string, unknown>} */ (data))
}

/**
 * @param {{ created?: Record<string, unknown>[], skipped?: number, itemCount?: number }} result
 */
function printCommentTasksCreateResult(result) {
  const created = result.created ?? []
  const itemCount = result.itemCount ?? 0
  const skipSuffix =
    result.skipped !== undefined && result.skipped > 0
      ? `（跳过不符合 ${result.skipped}）`
      : ''
  process.stdout.write(
    `创建 ${created.length} 条留言任务，共 ${itemCount} 篇${skipSuffix}\n`
  )
  if (created.length > 0) {
    formatCommentTasksList(created)
  }
}