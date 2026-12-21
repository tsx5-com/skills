import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { stdin as input, stdout as output } from 'node:process'

import { getHealth, getStatus } from '../client.mjs'
import { DEFAULT_BASE_URL, loadConfig, localBaseUrl, saveConfig } from '../config.mjs'
import { formatAuthStatus, printJson } from '../format.mjs'
import { flagBool } from '../parse-args.mjs'

/**
 * @param {{ flags: Record<string, string | boolean> }} ctx
 */
export async function runAuthSetKey(ctx) {
  const current = await loadConfig()
  const baseUrl =
    typeof ctx.flags['base-url'] === 'string'
      ? ctx.flags['base-url']
      : typeof ctx.flags.baseUrl === 'string'
        ? ctx.flags.baseUrl
        : current.baseUrl || DEFAULT_BASE_URL

  localBaseUrl(baseUrl)
  // 不在终端回显密钥，保留重定向标准输入的用法。
  const silent = new Writable({ write(_chunk, _encoding, done) { done() } })
  const rl = createInterface({ input, output: silent, terminal: Boolean(input.isTTY) })
  output.write('请粘贴 API Key（输入不显示）: ')
  let apiKey = ''
  try {
    apiKey = (await rl.question('')).trim()
  } finally {
    rl.close()
    output.write('\n')
  }

  if (!apiKey) {
    throw new Error('API Key 不能为空')
  }

  await saveConfig({ baseUrl, apiKey })
  process.stdout.write(`已保存配置: ${baseUrl}\n`)
}

/**
 * @param {{ flags: Record<string, string | boolean> }} ctx
 */
export async function runAuthStatus(ctx) {
  const config = await loadConfig()
  // If unpaired, report that first instead of probing a guessed port.
  if (!config.apiKey) await getStatus(config)
  const health = await getHealth(config)
  const status = await getStatus(config)

  if (flagBool(ctx.flags, 'json')) {
    printJson({ health, status, config: { baseUrl: config.baseUrl, hasApiKey: Boolean(config.apiKey) } })
    return
  }

  formatAuthStatus(health, status)
  process.stdout.write(`配置地址: ${config.baseUrl}\n`)
  process.stdout.write(`API Key: ${config.apiKey ? '已配置' : '未配置'}\n`)
}
