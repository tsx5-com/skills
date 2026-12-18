/**
 * 与桌面端「导出 CK(JSON)」同一规则（Desktop/src/shared/mp-cookie-to-json.ts）：
 * Bridge 只返回 `k=v; k=v` 头，没有原始 domain / path，统一挂在公众平台域名下，
 * 产出比特浏览器等指纹浏览器可直接导入的 `[{ name, value, domain, path }]`。
 * 在客户端转换而不是让 Bridge 加参数，是为了新 CLI 配旧版桌面端也能用。
 */
export const MP_COOKIE_JSON_DOMAIN = 'mp.weixin.qq.com'

/**
 * @param {string} header
 * @returns {{ name: string, value: string, domain: string, path: string }[]}
 */
export function mpCookieHeaderToJsonItems(header) {
  /** @type {Map<string, string>} */
  const map = new Map()
  for (const part of header.split(';')) {
    const eq = part.indexOf('=')
    if (eq < 0) continue
    const name = part.slice(0, eq).trim()
    if (!name) continue
    map.set(name, part.slice(eq + 1).trim())
  }
  return [...map.entries()].map(([name, value]) => ({
    name,
    value,
    domain: MP_COOKIE_JSON_DOMAIN,
    path: '/'
  }))
}
