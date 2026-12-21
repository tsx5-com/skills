import { managementRequest } from '../../yongcun-cli/src/management.mjs'
export class YongcunMcpError extends Error {
  /**
   * @param {string} message
   * @param {{ httpStatus?: number, code?: string, cause?: unknown }} [options]
   */
  constructor(message, options = {}) {
    super(message)
    this.name = 'YongcunMcpError'
    this.httpStatus = options.httpStatus
    this.code = options.code
    if (options.cause !== undefined) {
      this.cause = options.cause
    }
  }
}

/**
 * @typedef {object} YongcunConfig
 * @property {string} baseUrl
 * @property {string} apiKey
 */

/**
 * @param {string} baseUrl
 * @param {string} path
 * @param {Record<string, string | number | undefined>} [query]
 */
function buildUrl(baseUrl, path, query) {
  const url = new URL(path, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') {
        url.searchParams.set(key, String(value))
      }
    }
  }
  return url
}

/**
 * @param {YongcunConfig} config
 * @param {string} path
 * @param {{ query?: Record<string, string | number | undefined>, auth?: boolean, method?: string, body?: Record<string, unknown> }} [options]
 */
export async function request(config, path, options = {}) {
  return managementRequest(send, YongcunMcpError, config, path, options)
}

async function send(config, path, options = {}) {
  const auth = options.auth !== false
  const method = options.method ?? 'GET'
  const url = buildUrl(config.baseUrl, path, options.query)
  const headers = { Accept: 'application/json' }

  if (auth) {
    if (!config.apiKey) {
      throw new YongcunMcpError('尚未授权。请在永存「系统设置 → Agent Bridge」启用服务，点击「授权本机助手」。没有该按钮时请按旧版指引配置一次。', {
        code: 'MISSING_API_KEY'
      })
    }
    headers.Authorization = `Bearer ${config.apiKey}`
  }

  /** @type {RequestInit} */
  const init = { method, headers, redirect: 'error' }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(options.body)
  }

  let response
  try {
    response = await fetch(url, init)
  } catch (error) {
    throw new YongcunMcpError(
      `无法连接 Agent Bridge（${config.baseUrl}）。请先打开永存，在「系统设置 → Agent Bridge」确认服务运行中并核对地址。无需重复输入密钥。`,
      { code: 'CONNECTION_FAILED', cause: error }
    )
  }

  let body
  try {
    body = await response.json()
  } catch (error) {
    throw new YongcunMcpError(`Bridge 返回非 JSON 响应（HTTP ${response.status}）`, {
      httpStatus: response.status, code: 'INVALID_RESPONSE',
      cause: error
    })
  }

  if (body && typeof body === 'object' && body.ok === true) {
    return body.data
  }

  if (response.status === 401 && body?.error?.code !== 'REMOTE_UNAUTHORIZED') {
    throw new YongcunMcpError('本机授权无效，请在永存「系统设置 → Agent Bridge」检查本机助手授权。', {
      code: 'UNAUTHORIZED', httpStatus: 401
    })
  }
  const bridgeMessage =
    body && typeof body === 'object' && body.error && typeof body.error.message === 'string'
      ? body.error.message
      : `HTTP ${response.status}`
  const bridgeCode =
    body && typeof body === 'object' && body.error && typeof body.error.code === 'string'
      ? body.error.code
      : undefined

  throw new YongcunMcpError(bridgeMessage, { httpStatus: response.status, code: bridgeCode })
}
