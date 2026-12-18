import { request } from '../client.mjs'
import { loadConfig } from '../config.mjs'
import {
  formatCategoriesList,
  printJson,
  printKeyValue,
  printListMeta
} from '../format.mjs'
import { flagBool, flagInt, flagString } from '../parse-args.mjs'

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
export async function runCategories(ctx) {
  const sub = ctx.positional[0]
  if (sub === 'list') {
    await listCategories(ctx)
    return
  }
  if (sub === 'get') {
    await getCategory(ctx)
    return
  }
  throw new Error('用法: yongcun categories list|get <id>')
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function listCategories(ctx) {
  const config = await loadConfig()
  const data = /** @type {{ items: Record<string, unknown>[], total: number, page: number, pageSize: number }} */ (
    await request(config, '/v1/manuscript-categories', {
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

  formatCategoriesList(data.items ?? [])
  printListMeta(data)
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function getCategory(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun categories get <id>')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/manuscript-categories/${encodeURIComponent(id)}`)

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}
