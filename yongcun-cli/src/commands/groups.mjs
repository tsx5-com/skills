import { request } from '../client.mjs'
import { loadConfig } from '../config.mjs'
import {
  formatGroupsList,
  printJson,
  printKeyValue,
  printListMeta
} from '../format.mjs'
import { flagBool, flagInt, flagString } from '../parse-args.mjs'

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
export async function runGroups(ctx) {
  const sub = ctx.positional[0]
  if (sub === 'list') {
    await listGroups(ctx)
    return
  }
  if (sub === 'get') {
    await getGroup(ctx)
    return
  }
  if (sub === 'create') {
    await createGroup(ctx)
    return
  }
  if (sub === 'update') {
    await updateGroup(ctx)
    return
  }
  if (sub === 'delete') {
    await deleteGroup(ctx)
    return
  }
  throw new Error('用法: yongcun groups list|get|create|update|delete')
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function listGroups(ctx) {
  const config = await loadConfig()
  const data = /** @type {{ items: Record<string, unknown>[], total: number, page: number, pageSize: number }} */ (
    await request(config, '/v1/groups', {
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

  formatGroupsList(data.items ?? [])
  printListMeta(data)
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function getGroup(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun groups get <id>')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/groups/${encodeURIComponent(id)}`)

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function createGroup(ctx) {
  const name = flagString(ctx.flags, 'name')
  if (!name) {
    throw new Error('用法: yongcun groups create --name <name> [--description <text>] [--color <color>] [--sort <n>]')
  }

  /** @type {Record<string, unknown>} */
  const body = { name }
  const description = flagString(ctx.flags, 'description')
  const color = flagString(ctx.flags, 'color')
  const sort = flagInt(ctx.flags, 'sort')
  if (description !== undefined) body.description = description
  if (color !== undefined) body.color = color
  if (sort !== undefined) body.sort = sort

  const config = await loadConfig()
  const data = await request(config, '/v1/groups', { method: 'POST', body })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function updateGroup(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun groups update <id> [--name <name>] [--description <text>] [--color <color>] [--sort <n>]')
  }

  /** @type {Record<string, unknown>} */
  const body = {}
  const name = flagString(ctx.flags, 'name')
  const description = flagString(ctx.flags, 'description')
  const color = flagString(ctx.flags, 'color')
  const sort = flagInt(ctx.flags, 'sort')
  if (name !== undefined) body.name = name
  if (description !== undefined) body.description = description
  if (color !== undefined) body.color = color
  if (sort !== undefined) body.sort = sort
  if (Object.keys(body).length === 0) {
    throw new Error('至少提供一个可更新字段: --name / --description / --color / --sort')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/groups/${encodeURIComponent(id)}`, {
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
async function deleteGroup(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun groups delete <id> --confirm')
  }
  if (!flagBool(ctx.flags, 'confirm')) {
    throw new Error('须 --confirm')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/groups/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    body: { confirm: true }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}
