import { request } from '../client.mjs'
import { loadConfig } from '../config.mjs'
import { printJson, printKeyValue } from '../format.mjs'
import { flagBool, flagInt, flagString } from '../parse-args.mjs'

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
export async function runProxy(ctx) {
  const sub = ctx.positional[0]
  if (sub === 'test') {
    await testProxy(ctx)
    return
  }
  throw new Error('用法: yongcun proxy test')
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function testProxy(ctx) {
  const host = flagString(ctx.flags, 'host')
  const port = flagInt(ctx.flags, 'port')
  const type = flagString(ctx.flags, 'type')
  if (!host || port === undefined || !type) {
    throw new Error('用法: yongcun proxy test --host <host> --port <n> --type socks5|https|http [--username <u>] [--password <p>] [--json]')
  }

  /** @type {Record<string, unknown>} */
  const body = { host, port, type }
  const username = flagString(ctx.flags, 'username')
  const password = flagString(ctx.flags, 'password')
  if (username !== undefined) body.username = username
  if (password !== undefined) body.password = password

  const config = await loadConfig()
  const data = await request(config, '/v1/proxy/test', { method: 'POST', body })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}
