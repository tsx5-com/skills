import { request } from '../client.mjs'
import { loadConfig } from '../config.mjs'
import {
  formatTagsList,
  printJson,
  printKeyValue,
  printListMeta
} from '../format.mjs'
import { flagBool, flagInt, flagString } from '../parse-args.mjs'

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
export async function runTags(ctx) {
  const sub = ctx.positional[0]
  if (sub === 'list') {
    await listTags(ctx)
    return
  }
  if (sub === 'get') {
    await getTag(ctx)
    return
  }
  if (sub === 'create') {
    await createTag(ctx)
    return
  }
  if (sub === 'update') {
    await updateTag(ctx)
    return
  }
  if (sub === 'delete') {
    await deleteTag(ctx)
    return
  }
  throw new Error('用法: yongcun tags list|get|create|update|delete')
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function listTags(ctx) {
  const config = await loadConfig()
  const data = /** @type {{ items: Record<string, unknown>[], total: number, page: number, pageSize: number }} */ (
    await request(config, '/v1/tags', {
      query: {
        q: flagString(ctx.flags, 'q'),
        page: flagInt(ctx.flags, 'page'),
        pageSize: flagInt(ctx.flags, 'page-size') ?? flagInt(ctx.flags, 'pageSize')
      }
    })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  formatTagsList(data.items ?? [])
  printListMeta(data)
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function getTag(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun tags get <id>')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/tags/${encodeURIComponent(id)}`)

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function createTag(ctx) {
  const name = flagString(ctx.flags, 'name')
  if (!name) {
    throw new Error('用法: yongcun tags create --name <name> [--color <color>] [--sort <n>]')
  }

  /** @type {Record<string, unknown>} */
  const body = { name }
  const color = flagString(ctx.flags, 'color')
  const sort = flagInt(ctx.flags, 'sort')
  if (color !== undefined) body.color = color
  if (sort !== undefined) body.sort = sort

  const config = await loadConfig()
  const data = await request(config, '/v1/tags', { method: 'POST', body })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function updateTag(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun tags update <id> [--name <name>] [--color <color>] [--sort <n>]')
  }

  /** @type {Record<string, unknown>} */
  const body = {}
  const name = flagString(ctx.flags, 'name')
  const color = flagString(ctx.flags, 'color')
  const sort = flagInt(ctx.flags, 'sort')
  if (name !== undefined) body.name = name
  if (color !== undefined) body.color = color
  if (sort !== undefined) body.sort = sort
  if (Object.keys(body).length === 0) {
    throw new Error('至少提供一个可更新字段: --name / --color / --sort')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/tags/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function deleteTag(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun tags delete <id> --confirm')
  }
  if (!flagBool(ctx.flags, 'confirm')) {
    throw new Error('须 --confirm')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/tags/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    body: { confirm: true }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}
