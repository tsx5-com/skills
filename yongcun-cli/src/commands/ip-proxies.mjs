import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'

import { request } from '../client.mjs'
import { loadConfig } from '../config.mjs'
import {
  formatIpProxiesList,
  printJson,
  printKeyValue,
  printListMeta
} from '../format.mjs'
import { flagBool, flagInt, flagString } from '../parse-args.mjs'

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
export async function runIpProxies(ctx) {
  const sub = ctx.positional[0]
  if (sub === 'list') {
    await listIpProxies(ctx)
    return
  }
  if (sub === 'get') {
    await getIpProxy(ctx)
    return
  }
  if (sub === 'create') {
    await createIpProxy(ctx)
    return
  }
  if (sub === 'update') {
    await updateIpProxy(ctx)
    return
  }
  if (sub === 'delete') {
    await deleteIpProxy(ctx)
    return
  }
  if (sub === 'batch-create') {
    await batchCreateIpProxies(ctx)
    return
  }
  if (sub === 'move-group') {
    await moveIpProxyGroup(ctx)
    return
  }
  if (sub === 'test') {
    await testIpProxy(ctx)
    return
  }
  if (sub === 'import') {
    await importIpProxies(ctx)
    return
  }
  throw new Error(
    '用法: yongcun ip-proxies list|get|create|update|delete|batch-create|move-group|test|import'
  )
}

/** @param {Record<string, string | boolean>} flags */
function buildCreateBody(flags) {
  const host = flagString(flags, 'host')
  const port = flagInt(flags, 'port')
  const type = flagString(flags, 'type')
  if (!host || port === undefined || !type) {
    throw new Error('create 须 --host --port --type')
  }

  /** @type {Record<string, unknown>} */
  const body = { host, port, type }
  const optionalStringKeys = [
    ['label', 'label'],
    ['region', 'region'],
    ['username', 'username'],
    ['password', 'password'],
    ['anonymity', 'anonymity'],
    ['remark', 'remark'],
    ['extract-url', 'extractUrl'],
    ['exit-ip', 'exitIp'],
    ['group', 'groupId']
  ]
  for (const [flag, key] of optionalStringKeys) {
    const value = flagString(flags, flag)
    if (value !== undefined) body[key] = value
  }
  const latency = flagInt(flags, 'latency')
  if (latency !== undefined) body.latency = latency
  return body
}

/** @param {Record<string, string | boolean>} flags */
function buildUpdateBody(flags) {
  /** @type {Record<string, unknown>} */
  const body = {}
  const optionalStringKeys = [
    ['label', 'label'],
    ['host', 'host'],
    ['type', 'type'],
    ['region', 'region'],
    ['username', 'username'],
    ['password', 'password'],
    ['anonymity', 'anonymity'],
    ['remark', 'remark'],
    ['extract-url', 'extractUrl'],
    ['exit-ip', 'exitIp'],
    ['status', 'status'],
    ['group', 'groupId']
  ]
  for (const [flag, key] of optionalStringKeys) {
    const value = flagString(flags, flag)
    if (value !== undefined) body[key] = value
  }
  const port = flagInt(flags, 'port')
  const latency = flagInt(flags, 'latency')
  if (port !== undefined) body.port = port
  if (latency !== undefined) body.latency = latency
  if (Object.keys(body).length === 0) {
    throw new Error('至少提供一个可更新字段')
  }
  return body
}

/** @param {string} raw */
function parseCsvIds(raw) {
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
}

/** @param {string} filePath */
async function readJsonFile(filePath) {
  const text = await readFile(filePath, 'utf8')
  return JSON.parse(text)
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function listIpProxies(ctx) {
  const config = await loadConfig()
  const data = /** @type {{ items: Record<string, unknown>[], total: number, page: number, pageSize: number }} */ (
    await request(config, '/v1/ip-proxies', {
      query: {
        q: flagString(ctx.flags, 'q'),
        status: flagString(ctx.flags, 'status'),
        groupId: flagString(ctx.flags, 'group'),
        page: flagInt(ctx.flags, 'page'),
        pageSize: flagInt(ctx.flags, 'page-size') ?? flagInt(ctx.flags, 'pageSize')
      }
    })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  formatIpProxiesList(data.items ?? [])
  printListMeta(data)
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function getIpProxy(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun ip-proxies get <id>')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/ip-proxies/${encodeURIComponent(id)}`)

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function createIpProxy(ctx) {
  const body = buildCreateBody(ctx.flags)
  const config = await loadConfig()
  const data = await request(config, '/v1/ip-proxies', { method: 'POST', body })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function updateIpProxy(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun ip-proxies update <id> [--host ...] [--port ...] [--type ...] ...')
  }

  const body = buildUpdateBody(ctx.flags)
  const config = await loadConfig()
  const data = await request(config, `/v1/ip-proxies/${encodeURIComponent(id)}`, {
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
async function deleteIpProxy(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun ip-proxies delete <id> --confirm')
  }
  if (!flagBool(ctx.flags, 'confirm')) {
    throw new Error('须 --confirm')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/ip-proxies/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    body: { confirm: true }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function batchCreateIpProxies(ctx) {
  const filePath = flagString(ctx.flags, 'file')
  if (!filePath) {
    throw new Error('用法: yongcun ip-proxies batch-create --file <json> [--json]')
  }

  const parsed = await readJsonFile(filePath)
  const items = Array.isArray(parsed) ? parsed : parsed?.items
  if (!Array.isArray(items)) {
    throw new Error('JSON 须为数组或含 items 数组的对象')
  }

  const config = await loadConfig()
  const data = await request(config, '/v1/ip-proxies/batch', {
    method: 'POST',
    body: { items }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function moveIpProxyGroup(ctx) {
  const idsRaw = flagString(ctx.flags, 'ids')
  const groupId = flagString(ctx.flags, 'group')
  if (!idsRaw || groupId === undefined) {
    throw new Error('用法: yongcun ip-proxies move-group --ids <id1,id2,...> --group <groupId|ungrouped> [--json]')
  }

  const config = await loadConfig()
  const data = await request(config, '/v1/ip-proxies/move-group', {
    method: 'POST',
    body: { ids: parseCsvIds(idsRaw), groupId }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function testIpProxy(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun ip-proxies test <id> [--json]')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/ip-proxies/${encodeURIComponent(id)}/test`, {
    method: 'POST'
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function importIpProxies(ctx) {
  const filePath = flagString(ctx.flags, 'file')
  if (!filePath) {
    throw new Error('用法: yongcun ip-proxies import --file <xlsx> [--group <id>] [--json]')
  }

  const buffer = await readFile(filePath)
  /** @type {Record<string, unknown>} */
  const body = {
    filename: basename(filePath),
    contentBase64: buffer.toString('base64')
  }
  const groupId = flagString(ctx.flags, 'group')
  if (groupId !== undefined) body.groupId = groupId

  const config = await loadConfig()
  const data = await request(config, '/v1/ip-proxies/import', { method: 'POST', body })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}
