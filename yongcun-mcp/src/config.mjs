import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const DEFAULT_BASE_URL = 'http://127.0.0.1:14321'

// Bridge 仅监听 IPv4 回环地址，避免把凭据交给远程主机。
export function localBaseUrl(value) {
  const url = new URL(value)
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Bridge 地址必须是 http://127.0.0.1:端口')
  }
  return url.origin
}

/** @returns {string} */
export function getConfigPath() {
  return join(homedir(), '.yongcun', 'config.json')
}

/**
 * @typedef {object} YongcunConfig
 * @property {string} baseUrl
 * @property {string} apiKey
 */

/** @returns {Promise<YongcunConfig>} */
export async function loadConfig() {
  let baseUrl = DEFAULT_BASE_URL
  let apiKey = ''

  try {
    const raw = await readFile(getConfigPath(), 'utf8')
    const parsed = JSON.parse(raw)
    if (typeof parsed.baseUrl === 'string') {
      baseUrl = parsed.baseUrl
    }
    if (typeof parsed.apiKey === 'string') {
      apiKey = parsed.apiKey
    }
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code !== 'ENOENT') {
      throw error
    }
  }

  if (typeof process.env.YONGCUN_BASE_URL === 'string' && process.env.YONGCUN_BASE_URL) {
    baseUrl = process.env.YONGCUN_BASE_URL
  }
  if (typeof process.env.YONGCUN_API_KEY === 'string' && process.env.YONGCUN_API_KEY) {
    apiKey = process.env.YONGCUN_API_KEY
  }

  return { baseUrl: localBaseUrl(baseUrl), apiKey }
}
