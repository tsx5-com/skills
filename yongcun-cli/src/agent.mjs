import { operations } from './operations.mjs'
import { interactions } from './interactions.mjs'
import { creation, rewriteText } from './creation.mjs'

const ids = { type: 'array', uniqueItems: true, minItems: 1, maxItems: 20,
  items: { type: 'string', pattern: '^[-a-zA-Z0-9_]{1,128}$' }, description: '当前可见的公众号 ID 列表' }
const confirm = { type: 'boolean', enum: [true], description: '已经取得用户对这些账号和操作的明确同意' }
const schema = (properties, required = Object.keys(properties)) =>
  ({ type: 'object', properties, required, additionalProperties: false })

const capabilities = {
  name: 'capabilities', description: '检查当前永存的扩展能力和版本。仅查询，不探测写入接口。',
  inputSchema: schema({}),
  async run(args, request) {
    const status = await request('/v1/status')
    const base = { bridgeVersion: status?.bridgeVersion, enabled: status?.enabled === true, loggedIn: !!status?.user?.id }
    if (!base.loggedIn) return { ...base, extensions: false, reason: '请先登录永存' }
    try {
      const available = await request('/v1/yongcun/capabilities')
      if (available?.apiVersion !== 1) throw Error('不支持此扩展版本')
      const { platform, arch, version, operations, interactions, creation, management } = available
      return { ...base, extensions: true, platform, arch, version, operations, interactions, creation, management }
    } catch (error) {
      if (!['NOT_FOUND','ROUTE_NOT_FOUND','UNSUPPORTED_FEATURE'].includes(error.code) && error.httpStatus !== 404) throw error
      return { ...base, extensions: false, reason: '当前桌面端仅支持原有接口，可使用基础运营汇总。' }
    }
  }
}

function accountTool(action, description, inputSchema) {
  return { name: 'ops_' + action, description, inputSchema, async run(args, request) {
    const path = '/v1/yongcun/operations/' + action
    if (action === 'team_check') return request(path, { query: { ids: args.ids.join(',') } })
    if (action === 'reminders') return request(path)
    return request(path, { method: 'POST', body: args })
  } }
}

export const agentTools = [
  capabilities, ...operations,
  accountTool('team_check', '主账号对比所选公众号本地与云端号主、备注，仅返回有差异的字段，不覆盖。', schema({ ids: { ...ids, maxItems: 50 } })),
  accountTool('reminders', '主账号查询企业微信提醒类型、启用状态、发送时间及最近结果。不发送消息，不读取推送地址。', schema({})),
  accountTool('mass_protection', '逐个检查群发保护状态。需要用户同意，会在永存打开对应公众号的安全页。', schema({ ids, confirm })),
  accountTool('refresh', '确认后为选定公众号刷新统计及未读数，分别报告结果。不会清除未读或发送消息。', schema({ ids, confirm })),
  ...interactions, ...creation, rewriteText
]
const toolsByName = new Map(agentTools.map(t => [t.name,t]))

// Enforce the advertised subset of JSON Schema for both stdio and CLI input.
function validate(value, rule, field) {
  const invalid = () => { throw Error('参数不符合要求，请查看 ' + field + ' 的帮助') }
  if (rule.enum && !rule.enum.includes(value)) invalid()
  switch (rule.type) {
    case 'object':
      if (!value || typeof value !== 'object' || Array.isArray(value)) invalid()
      for (const key of rule.required ?? []) if (!Object.hasOwn(value, key)) throw Error('缺少参数 ' + key)
      for (const [key, data] of Object.entries(value)) {
        if (!Object.hasOwn(rule.properties, key)) invalid()
        validate(data, rule.properties[key], field + '.' + key)
      }
      break
    case 'array':
      if (!Array.isArray(value) || value.length < rule.minItems || value.length > rule.maxItems ||
          (rule.uniqueItems && value.length !== new Set(value).size)) invalid()
      for (const item of value) validate(item, rule.items, field)
      break
    case 'integer':
      if (!Number.isSafeInteger(value) || value < rule.minimum || value > rule.maximum) invalid()
      break
    case 'boolean':
      if (typeof value !== 'boolean') invalid()
      break
    case 'string':
      if (typeof value !== 'string' || value.length < rule.minLength || value.length > (rule.maxLength ?? 4096) ||
          rule.pattern && !new RegExp(rule.pattern).test(value)) invalid()
      break
    default: invalid()
  }
}

export function describe(name) {
  const tool = toolsByName.get(name)
  if (!tool) throw Error('找不到该工具，请运行 yongcun agent list')
  const { description, inputSchema } = tool
  return { name, description, inputSchema }
}

export async function runAgent(name, args, request) {
  const { inputSchema } = describe(name)
  validate(args, inputSchema, name)
  try {
    return await toolsByName.get(name).run(args, request)
  } catch (error) {
    if (error?.httpStatus === 404 || error?.code === 'UNSUPPORTED_FEATURE') {
      throw Error('未找到对应功能或记录，请先运行 yongcun agent capabilities，核对 ID 和客户端版本。请勿自动重试写操作。')
    }
    throw error
  }
}
