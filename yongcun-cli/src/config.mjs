import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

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
  const configPath = getConfigPath()
  try {
    const raw = await readFile(configPath, 'utf8')
    const parsed = JSON.parse(raw)
    return {
      baseUrl: localBaseUrl(parsed.baseUrl ?? DEFAULT_BASE_URL),
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : ''
    }
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') {
      return { baseUrl: DEFAULT_BASE_URL, apiKey: '' }
    }
    throw error
  }
}

/** @param {Partial<YongcunConfig>} patch */
export async function saveConfig(patch) {
  const current = await loadConfig()
  const next = {
    baseUrl: localBaseUrl(patch.baseUrl ?? current.baseUrl),
    apiKey: patch.apiKey ?? current.apiKey
  }
  const configPath = getConfigPath()
  await mkdir(dirname(configPath), { recursive: true, mode: 0o700 })
  const tmp = configPath + '.' + process.pid + '.tmp'
  try {
    await writeFile(tmp, JSON.stringify(next, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
    await rename(tmp, configPath)
  } finally {
    await rm(tmp, { force: true })
  }
  return next
}
