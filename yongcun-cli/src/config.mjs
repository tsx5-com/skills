import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

// Only a fallback for unpaired clients. The desktop app writes its actual address.
export const DEFAULT_BASE_URL = process.platform === 'darwin'
  ? 'http://127.0.0.1:14322'
  : 'http://127.0.0.1:14321'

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
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
    return {
      baseUrl: localBaseUrl(parsed.baseUrl ?? DEFAULT_BASE_URL),
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : ''
    }
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') {
      return { baseUrl: DEFAULT_BASE_URL, apiKey: '' }
    }
    // A JSON parser error can contain part of the configuration, including the key.
    throw new Error('无法读取本机助手配置，请检查当前系统用户的配置和文件权限。')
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
