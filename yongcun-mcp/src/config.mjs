import { loadConfig as readLocalConfig, localBaseUrl } from '../../yongcun-cli/src/config.mjs'
export { DEFAULT_BASE_URL, localBaseUrl, getConfigPath } from '../../yongcun-cli/src/config.mjs'

/** @returns {Promise<{baseUrl:string, apiKey:string}>} */
export async function loadConfig() {
  const { YONGCUN_BASE_URL: address, YONGCUN_API_KEY: key } = process.env
  if (address && key) return { baseUrl: localBaseUrl(address), apiKey: key }
  const local = await readLocalConfig()
  const baseUrl = address ? localBaseUrl(address) : local.baseUrl
  // An old MCP address override must not redirect a newly paired key.
  if (baseUrl !== local.baseUrl && local.apiKey) {
    throw new Error('MCP 地址与永存授权地址不同，请移除旧的 YONGCUN_BASE_URL 或单独设置对应密钥。')
  }
  return { baseUrl, apiKey: key || local.apiKey }
}
