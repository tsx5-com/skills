import { readFile } from 'node:fs/promises'

import { request } from '../client.mjs'
import { loadConfig } from '../config.mjs'
import { mpCookieHeaderToJsonItems } from '../cookie-json.mjs'
import { pollJobUntilDone } from './jobs.mjs'
import {
  formatAccountsList,
  formatMpDraftsList,
  formatMpImagesList,
  formatMpPublishedList,
  printJson,
  printKeyValue,
  printListMeta
} from '../format.mjs'
import { flagBool, flagInt, flagString } from '../parse-args.mjs'

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
export async function runAccounts(ctx) {
  const sub = ctx.positional[0]
  if (sub === 'list') {
    await listAccounts(ctx)
    return
  }
  if (sub === 'get') {
    await getAccount(ctx)
    return
  }
  if (sub === 'cookie') {
    await getAccountCookie(ctx)
    return
  }
  if (sub === 'import-cookie') {
    await importAccountFromCookie(ctx)
    return
  }
  if (sub === 'mp-drafts') {
    await listMpDrafts(ctx)
    return
  }
  if (sub === 'mp-published') {
    await listMpPublished(ctx)
    return
  }
  if (sub === 'mp-drafts-delete') {
    await deleteMpDraft(ctx)
    return
  }
  if (sub === 'mp-drafts-sync') {
    await syncMpDraft(ctx)
    return
  }
  if (sub === 'mp-published-private') {
    await updateMpPublishedPrivate(ctx)
    return
  }
  if (sub === 'mp-images') {
    await listMpImages(ctx)
    return
  }
  if (sub === 'mp-images-upload') {
    await uploadMpImage(ctx)
    return
  }
  if (sub === 'mp-images-delete') {
    await deleteMpImages(ctx)
    return
  }
  if (sub === 'patch') {
    await patchAccount(ctx)
    return
  }
  if (sub === 'move-group') {
    await moveAccountGroup(ctx)
    return
  }
  if (sub === 'set-tags') {
    await setAccountTags(ctx)
    return
  }
  if (sub === 'bind-proxy') {
    await bindAccountProxy(ctx)
    return
  }
  if (sub === 'proxy-detect') {
    await proxyDetectAccount(ctx)
    return
  }
  if (sub === 'proxy-detect-batch') {
    await proxyDetectBatch(ctx)
    return
  }
  if (sub === 'refresh') {
    await refreshAccount(ctx)
    return
  }
  if (sub === 'refresh-metrics') {
    await refreshMetricsAccount(ctx)
    return
  }
  if (sub === 'refresh-metrics-batch') {
    await refreshMetricsBatch(ctx)
    return
  }
  if (sub === 'detect') {
    await detectAccount(ctx)
    return
  }
  if (sub === 'detect-batch') {
    await detectBatch(ctx)
    return
  }
  if (sub === 'mass-send-protect-detect') {
    await massSendProtectDetectAccount(ctx)
    return
  }
  if (sub === 'mass-send-protect-detect-batch') {
    await massSendProtectDetectBatch(ctx)
    return
  }
  if (sub === 'refresh-unread') {
    await refreshUnreadAccount(ctx)
    return
  }
  if (sub === 'refresh-unread-batch') {
    await refreshUnreadBatch(ctx)
    return
  }
  throw new Error(
    '用法: yongcun accounts list|get|cookie|import-cookie|mp-drafts|mp-published|mp-drafts-delete|mp-drafts-sync|mp-published-private|mp-images|mp-images-upload|mp-images-delete|patch|move-group|set-tags|bind-proxy|proxy-detect|proxy-detect-batch|refresh|refresh-metrics|refresh-metrics-batch|detect|detect-batch|mass-send-protect-detect|mass-send-protect-detect-batch|refresh-unread|refresh-unread-batch'
  )
}

/** @param {string} raw */
function parseCsvList(raw) {
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
}

/** @param {string} raw */
function parseNumberCsvList(raw) {
  return parseCsvList(raw).map((value) => {
    const num = Number.parseInt(value, 10)
    if (!Number.isFinite(num)) {
      throw new Error(`无效数字: ${value}`)
    }
    return num
  })
}

/** @param {Record<string, string | boolean>} flags */
function parseForce(flags) {
  return !flagBool(flags, 'no-force')
}

/** @param {Record<string, string | boolean>} flags */
function parseOptionalAccountIds(flags) {
  const accountsRaw = flagString(flags, 'accounts')
  if (!accountsRaw) return undefined
  const accountIds = accountsRaw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
  return accountIds
}

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 * @param {string} subcommandName
 * @param {string} pathSuffix
 */
async function runAccountSyncWrite(ctx, subcommandName, pathSuffix) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error(`用法: yongcun accounts ${subcommandName} <id> [--force|--no-force] [--json]`)
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/accounts/${encodeURIComponent(id)}/${pathSuffix}`, {
    method: 'POST',
    body: { force: parseForce(ctx.flags) }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/**
 * @param {{ flags: Record<string, string | boolean> }} ctx
 * @param {string} path
 */
async function runStatsBatch(ctx, path) {
  /** @type {Record<string, unknown>} */
  const body = { force: parseForce(ctx.flags) }
  const accountIds = parseOptionalAccountIds(ctx.flags)
  if (accountIds !== undefined) {
    body.accountIds = accountIds
  }

  const config = await loadConfig()
  const start = /** @type {{ jobId?: string }} */ (
    await request(config, path, {
      method: 'POST',
      body
    })
  )

  let data = start
  if (flagBool(ctx.flags, 'poll')) {
    const jobId = start.jobId
    if (!jobId) {
      throw new Error('Bridge 未返回 jobId')
    }
    data = await pollJobUntilDone(config, jobId)
  }

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function listAccounts(ctx) {
  const config = await loadConfig()
  const data = /** @type {{ items: Record<string, unknown>[], total: number, page: number, pageSize: number }} */ (
    await request(config, '/v1/accounts', {
      query: {
        groupId: flagString(ctx.flags, 'group'),
        tagId: flagString(ctx.flags, 'tag'),
        q: flagString(ctx.flags, 'q'),
        type: flagString(ctx.flags, 'type'),
        quickFilter: flagString(ctx.flags, 'quick-filter'),
        remark: flagString(ctx.flags, 'remark'),
        page: flagInt(ctx.flags, 'page'),
        pageSize: flagInt(ctx.flags, 'page-size') ?? flagInt(ctx.flags, 'pageSize')
      }
    })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  formatAccountsList(data.items ?? [])
  printListMeta(data)
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function getAccount(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun accounts get <id>')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/accounts/${encodeURIComponent(id)}`)

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function getAccountCookie(ctx) {
  const usage = '用法: yongcun accounts cookie <id> [--format header|json] [--json]'
  const id = ctx.positional[1]
  if (!id) {
    throw new Error(usage)
  }
  const format = flagString(ctx.flags, 'format') ?? 'header'
  if (format !== 'header' && format !== 'json') {
    throw new Error(`--format 只支持 header 或 json\n${usage}`)
  }

  const config = await loadConfig()
  const data = /** @type {{ cookie?: string }} */ (
    await request(config, `/v1/accounts/${encodeURIComponent(id)}/cookie`)
  )

  // 直接输出裸数组，重定向到文件即可导入比特浏览器，因此不再套 --json 的外壳
  if (format === 'json') {
    printJson(mpCookieHeaderToJsonItems(data.cookie ?? ''))
    return
  }

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

const IMPORT_COOKIE_USAGE =
  '用法: yongcun accounts import-cookie --cookie-file <path> | --cookie \'<raw>\' --confirm-type self|written_auth [--group <groupId|ungrouped>] [--owner <text>] [--mode direct|managed|custom] [--ip-proxy-id <id>] [--payload-file <json>] [--json]'

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function importAccountFromCookie(ctx) {
  const cookieFile = flagString(ctx.flags, 'cookie-file')
  const cookieRaw = flagString(ctx.flags, 'cookie')
  if (!cookieFile && cookieRaw === undefined) {
    throw new Error(IMPORT_COOKIE_USAGE)
  }
  if (cookieFile && cookieRaw !== undefined) {
    throw new Error('--cookie-file 与 --cookie 互斥')
  }

  const confirmType = flagString(ctx.flags, 'confirm-type')
  if (confirmType !== 'self' && confirmType !== 'written_auth') {
    throw new Error('--confirm-type 须为 self 或 written_auth（账号归属确认）')
  }

  const cookie = cookieFile ? await readFile(cookieFile, 'utf8') : cookieRaw
  if (!cookie.trim()) {
    throw new Error('cookie 不可为空')
  }

  /** @type {Record<string, unknown>} */
  const body = { cookie, confirmType, channel: 'cli' }
  const group = flagString(ctx.flags, 'group')
  if (group !== undefined) body.groupId = group
  const owner = flagString(ctx.flags, 'owner')
  if (owner !== undefined) body.owner = owner
  if (flagString(ctx.flags, 'mode') !== undefined) {
    body.proxy = await buildBindPayload(ctx.flags)
  }

  const config = await loadConfig()
  const data = await request(config, '/v1/accounts/import-cookie', {
    method: 'POST',
    body
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function listMpDrafts(ctx) {
  const accountId = ctx.positional[1]
  if (!accountId) {
    throw new Error('用法: yongcun accounts mp-drafts <accountId>')
  }

  const config = await loadConfig()
  const data = /** @type {{ items: Record<string, unknown>[], total: number, page: number, pageSize: number }} */ (
    await request(config, `/v1/accounts/${encodeURIComponent(accountId)}/mp-drafts`, {
      query: {
        q: flagString(ctx.flags, 'q'),
        contentType: flagString(ctx.flags, 'content-type'),
        page: flagInt(ctx.flags, 'page'),
        pageSize: flagInt(ctx.flags, 'page-size') ?? flagInt(ctx.flags, 'pageSize')
      }
    })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  formatMpDraftsList(data.items ?? [])
  printListMeta(data)
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function listMpPublished(ctx) {
  const accountId = ctx.positional[1]
  if (!accountId) {
    throw new Error('用法: yongcun accounts mp-published <accountId>')
  }

  const config = await loadConfig()
  const data = /** @type {{ items: Record<string, unknown>[], total: number, page: number, pageSize: number, scannedPages?: number, scanExhausted?: boolean, range?: { from: string, to: string } }} */ (
    await request(config, `/v1/accounts/${encodeURIComponent(accountId)}/mp-published`, {
      query: {
        q: flagString(ctx.flags, 'q'),
        datePreset: flagString(ctx.flags, 'date-preset'),
        from: flagString(ctx.flags, 'from'),
        to: flagString(ctx.flags, 'to'),
        page: flagInt(ctx.flags, 'page'),
        pageSize: flagInt(ctx.flags, 'page-size') ?? flagInt(ctx.flags, 'pageSize')
      }
    })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  formatMpPublishedList(data.items ?? [])
  printListMeta(data)
  if (data.range) {
    process.stdout.write(`日期范围: ${data.range.from} ~ ${data.range.to}\n`)
  }
  if (data.scannedPages !== undefined) {
    process.stdout.write(`扫描页数: ${data.scannedPages}${data.scanExhausted ? '（未扫完）' : ''}\n`)
  }
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function deleteMpDraft(ctx) {
  const accountId = ctx.positional[1]
  const draftId = ctx.positional[2]
  if (!accountId || !draftId) {
    throw new Error('用法: yongcun accounts mp-drafts-delete <accountId> <draftId> --confirm [--json]')
  }
  if (!flagBool(ctx.flags, 'confirm')) {
    throw new Error('须 --confirm')
  }

  const config = await loadConfig()
  const data = await request(
    config,
    `/v1/accounts/${encodeURIComponent(accountId)}/mp-drafts/${encodeURIComponent(draftId)}`,
    {
      method: 'DELETE',
      body: { confirm: true }
    }
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function syncMpDraft(ctx) {
  const accountId = ctx.positional[1]
  const draftId = ctx.positional[2]
  const targetsRaw = flagString(ctx.flags, 'targets')
  if (!accountId || !draftId || !targetsRaw) {
    throw new Error(
      '用法: yongcun accounts mp-drafts-sync <accountId> <draftId> --targets <id1,id2> [--upload-material] [--json]'
    )
  }

  const targetAccountIds = parseCsvList(targetsRaw)
  if (targetAccountIds.length === 0) {
    throw new Error('targets 不可为空')
  }

  /** @type {Record<string, unknown>} */
  const body = { targetAccountIds }
  if (flagBool(ctx.flags, 'upload-material')) {
    body.uploadToMaterial = true
  }

  const config = await loadConfig()
  const data = await request(
    config,
    `/v1/accounts/${encodeURIComponent(accountId)}/mp-drafts/${encodeURIComponent(draftId)}/sync`,
    {
      method: 'POST',
      body
    }
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function updateMpPublishedPrivate(ctx) {
  const accountId = ctx.positional[1]
  if (!accountId) {
    throw new Error(
      '用法: yongcun accounts mp-published-private <accountId> --items-file <json> | --items \'<json>\' [--json]'
    )
  }

  const itemsFile = flagString(ctx.flags, 'items-file')
  const itemsRaw = flagString(ctx.flags, 'items')
  if (!itemsFile && itemsRaw === undefined) {
    throw new Error('须 --items-file 或 --items')
  }
  if (itemsFile && itemsRaw !== undefined) {
    throw new Error('--items-file 与 --items 互斥')
  }

  const parsed = itemsFile
    ? JSON.parse(await readFile(itemsFile, 'utf8'))
    : JSON.parse(itemsRaw)
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) {
    throw new Error('items JSON 须为 { items: [...] }')
  }

  const config = await loadConfig()
  const data = await request(
    config,
    `/v1/accounts/${encodeURIComponent(accountId)}/mp-published/private`,
    {
      method: 'POST',
      body: { items: parsed.items }
    }
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function listMpImages(ctx) {
  const accountId = ctx.positional[1]
  if (!accountId) {
    throw new Error('用法: yongcun accounts mp-images <accountId> [--page n] [--page-size n] [--group <id>] [--json]')
  }

  const config = await loadConfig()
  const data = /** @type {{ items: Record<string, unknown>[], total: number, page: number, pageSize: number }} */ (
    await request(config, `/v1/accounts/${encodeURIComponent(accountId)}/mp-images`, {
      query: {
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

  formatMpImagesList(data.items ?? [])
  printListMeta(data)
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function uploadMpImage(ctx) {
  const accountId = ctx.positional[1]
  const filePath = flagString(ctx.flags, 'file')
  if (!accountId || !filePath) {
    throw new Error('用法: yongcun accounts mp-images-upload <accountId> --file <abs-path> [--json]')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/accounts/${encodeURIComponent(accountId)}/mp-images`, {
    method: 'POST',
    body: { filePath }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function deleteMpImages(ctx) {
  const accountId = ctx.positional[1]
  const idsRaw = flagString(ctx.flags, 'ids')
  const groupIdsRaw = flagString(ctx.flags, 'group-ids')
  if (!accountId || !idsRaw || groupIdsRaw === undefined) {
    throw new Error(
      '用法: yongcun accounts mp-images-delete <accountId> --ids <n1,n2> --group-ids <g1,g2> --confirm [--json]'
    )
  }
  if (!flagBool(ctx.flags, 'confirm')) {
    throw new Error('须 --confirm')
  }

  const imageIds = parseNumberCsvList(idsRaw)
  const groupIds = parseNumberCsvList(groupIdsRaw)
  if (imageIds.length === 0 || groupIds.length === 0) {
    throw new Error('ids 与 group-ids 不可为空')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/accounts/${encodeURIComponent(accountId)}/mp-images`, {
    method: 'DELETE',
    body: { imageIds, groupIds, confirm: true }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function patchAccount(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun accounts patch <id> [--owner <text>] [--remark1 <text>] [--remark2 <text>]')
  }

  /** @type {Record<string, string>} */
  const body = {}
  const owner = flagString(ctx.flags, 'owner')
  const remark1 = flagString(ctx.flags, 'remark1')
  const remark2 = flagString(ctx.flags, 'remark2')
  if (owner !== undefined) body.owner = owner
  if (remark1 !== undefined) body.remark1 = remark1
  if (remark2 !== undefined) body.remark2 = remark2
  if (Object.keys(body).length === 0) {
    throw new Error('至少提供一个可更新字段: --owner / --remark1 / --remark2')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/accounts/${encodeURIComponent(id)}`, {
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
async function moveAccountGroup(ctx) {
  const id = ctx.positional[1]
  const groupId = flagString(ctx.flags, 'group')
  if (!id || groupId === undefined) {
    throw new Error('用法: yongcun accounts move-group <id> --group <groupId|ungrouped>')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/accounts/${encodeURIComponent(id)}/move-group`, {
    method: 'POST',
    body: { groupId }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function setAccountTags(ctx) {
  const id = ctx.positional[1]
  const tagsRaw = flagString(ctx.flags, 'tags')
  if (!id || tagsRaw === undefined) {
    throw new Error('用法: yongcun accounts set-tags <id> --tags <id1,id2,...>')
  }

  const tagIds = tagsRaw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)

  const config = await loadConfig()
  const data = await request(config, `/v1/accounts/${encodeURIComponent(id)}/tags`, {
    method: 'PUT',
    body: { tagIds }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {Record<string, string | boolean>} flags */
async function buildBindPayload(flags) {
  const mode = flagString(flags, 'mode')
  if (!mode) {
    throw new Error('bind-proxy 须 --mode direct|managed|custom')
  }
  if (mode === 'direct') {
    return { mode: 'direct' }
  }
  if (mode === 'managed') {
    const ipProxyId = flagString(flags, 'ip-proxy-id')
    if (!ipProxyId) {
      throw new Error('managed 模式须 --ip-proxy-id')
    }
    /** @type {Record<string, unknown>} */
    const payload = { mode: 'managed', ipProxyId }
    if (flagBool(flags, 'identity-reuse')) {
      payload.identityReuse = true
    }
    return payload
  }
  if (mode === 'custom') {
    const payloadFile = flagString(flags, 'payload-file')
    if (!payloadFile) {
      throw new Error('custom 模式须 --payload-file <json>')
    }
    const parsed = JSON.parse(await readFile(payloadFile, 'utf8'))
    return { mode: 'custom', ipProxy: parsed }
  }
  throw new Error('mode 须为 direct、managed 或 custom')
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function bindAccountProxy(ctx) {
  const accountsRaw = flagString(ctx.flags, 'accounts')
  if (!accountsRaw) {
    throw new Error(
      '用法: yongcun accounts bind-proxy --accounts <id1,id2,...> --mode direct|managed|custom [--ip-proxy-id <id>] [--identity-reuse] [--payload-file <json>] [--json]'
    )
  }

  const accountIds = accountsRaw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
  if (accountIds.length === 0) {
    throw new Error('accounts 不可为空')
  }

  const payload = await buildBindPayload(ctx.flags)
  const config = await loadConfig()
  const data = await request(config, '/v1/accounts/bind-proxy', {
    method: 'POST',
    body: { accountIds, payload }
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function proxyDetectAccount(ctx) {
  const accountId = ctx.positional[1]
  if (!accountId) {
    throw new Error('用法: yongcun accounts proxy-detect <accountId> [--json]')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/accounts/${encodeURIComponent(accountId)}/proxy/detect`, {
    method: 'POST'
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function proxyDetectBatch(ctx) {
  const accountsRaw = flagString(ctx.flags, 'accounts')
  if (!accountsRaw) {
    throw new Error('用法: yongcun accounts proxy-detect-batch --accounts <id1,id2,...> [--poll] [--json]')
  }

  const accountIds = accountsRaw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
  if (accountIds.length === 0) {
    throw new Error('accounts 不可为空')
  }

  const config = await loadConfig()
  const start = /** @type {{ jobId?: string }} */ (
    await request(config, '/v1/accounts/proxy/detect-batch', {
      method: 'POST',
      body: { accountIds }
    })
  )

  let data = start
  if (flagBool(ctx.flags, 'poll')) {
    const jobId = start.jobId
    if (!jobId) {
      throw new Error('Bridge 未返回 jobId')
    }
    data = await pollJobUntilDone(config, jobId)
  }

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function refreshAccount(ctx) {
  await runAccountSyncWrite(ctx, 'refresh', 'refresh')
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function refreshMetricsAccount(ctx) {
  await runAccountSyncWrite(ctx, 'refresh-metrics', 'refresh-metrics')
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function refreshMetricsBatch(ctx) {
  await runStatsBatch(ctx, '/v1/accounts/refresh-metrics-batch')
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function detectAccount(ctx) {
  await runAccountSyncWrite(ctx, 'detect', 'detect')
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function detectBatch(ctx) {
  await runStatsBatch(ctx, '/v1/accounts/detect-batch')
}

/**
 * 群发保护检测：安全中心只读接口，触发检测；状态读 accounts list|get 的
 * protectStatus / lockMasssend / massSendProtectStatus 字段。
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
async function massSendProtectDetectAccount(ctx) {
  const accountId = ctx.positional[1]
  if (!accountId) {
    throw new Error('用法: yongcun accounts mass-send-protect-detect <accountId> [--json]')
  }

  const config = await loadConfig()
  const data = await request(
    config,
    `/v1/accounts/${encodeURIComponent(accountId)}/mass-send-protect/detect`,
    { method: 'POST' }
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function massSendProtectDetectBatch(ctx) {
  const accountsRaw = flagString(ctx.flags, 'accounts')
  if (!accountsRaw) {
    throw new Error(
      '用法: yongcun accounts mass-send-protect-detect-batch --accounts <id1,id2,...> [--poll] [--json]'
    )
  }

  const accountIds = parseCsvList(accountsRaw)
  if (accountIds.length === 0) {
    throw new Error('accounts 不可为空')
  }

  const config = await loadConfig()
  const start = /** @type {{ jobId?: string }} */ (
    await request(config, '/v1/accounts/mass-send-protect/detect-batch', {
      method: 'POST',
      body: { accountIds }
    })
  )

  let data = start
  if (flagBool(ctx.flags, 'poll')) {
    const jobId = start.jobId
    if (!jobId) {
      throw new Error('Bridge 未返回 jobId')
    }
    data = await pollJobUntilDone(config, jobId)
  }

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function refreshUnreadAccount(ctx) {
  await runAccountSyncWrite(ctx, 'refresh-unread', 'refresh-unread')
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function refreshUnreadBatch(ctx) {
  await runStatsBatch(ctx, '/v1/accounts/refresh-unread-batch')
}
