// Read the current session's capabilities before a managed write. A failed
// write must never trigger a second attempt through the other route.
function operation(path, method, body) {
  if (method === 'POST') {
    if (path === '/v1/groups') return ['create_group', body]
    if (path === '/v1/ip-proxies/move-group') return ['move_ip_proxies', body]
    const account = /^\/v1\/accounts\/([^/]+)\/move-group$/.exec(path)
    if (account) return ['move_account_group', { ...body, accountId: decodeURIComponent(account[1]) }]
  }
  if (method !== 'PATCH' && method !== 'DELETE') return
  const match = /^\/v1\/(groups|ip-proxies)\/([^/]+)$/.exec(path)
  if (!match) return
  const id = decodeURIComponent(match[2])
  if (method === 'DELETE') {
    return [match[1] === 'groups' ? 'delete_group' : 'delete_ip_proxy', { ...body, id }]
  }
  if (match[1] === 'groups') return ['update_group', { ...body, id }]
  if (body && Object.hasOwn(body, 'groupId')) {
    return Object.keys(body).length === 1
      ? ['move_ip_proxies', { ids: [id], groupId: body.groupId }]
      : ['update_ip_proxy', { ...body, id }]
  }
}

export async function managementRequest(send, ErrorType, config, path, options) {
  const target = operation(path, options.method, options.body)
  if (!target) return send(config, path, options)
  const [action, args] = target
  let capabilities
  try {
    capabilities = await send(config, '/v1/yongcun/capabilities')
  } catch (error) {
    if (error.httpStatus !== 404) throw error
  }
  // Older clients omit management. Primary accounts advertise an empty
  // list and keep using the native Bridge, with its normal permission checks.
  if (capabilities?.management === undefined) return send(config, path, options)
  const list = capabilities.management
  if (capabilities.apiVersion !== 1 || !Array.isArray(list)) {
    throw new ErrorType('无法核对当前账号的管理权限，未提交操作。', { code: 'INVALID_RESPONSE' })
  }
  if (!list.length) return send(config, path, options)
  if (!list.includes(action)) {
    throw new ErrorType('当前账号没有此项管理权限，未提交操作。', { code: 'FORBIDDEN' })
  }
  if (['create_group','update_group'].includes(action) && Object.hasOwn(args, 'sort')) {
    throw new ErrorType('员工端暂不支持设置分组排序，未提交操作。', { code: 'INVALID_ARGUMENT' })
  }
  return send(config, '/v1/yongcun/management/' + action, { method: 'POST', body: args })
}
