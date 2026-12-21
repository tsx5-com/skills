// These reports only use GET. Missing observations remain null, including in totals.
const base = '/v1/yongcun/operations/'
const dayMs = 86400000
const dayCN = ms => new Date(ms + 8 * 3600000).toISOString().slice(0, 10)
const validDay = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day
const counter = n => Number.isSafeInteger(n) && n >= 0 ? n : null
const ms = n => counter(n) && n < 8640000000000000 ? (n < 1e12 ? n * 1000 : n) : null
const text = value => typeof value === 'string' ? value.slice(0, 256) : null
const id = value => text(value) || (counter(value) !== null ? String(value) : null)
const identity = row => ({ id: id(row.id), name: text(row.name) })
const values = (row, fields) => Object.fromEntries(fields.map(f => [f, counter(row[f])]))
const tally = list => {
  const known = list.filter(v => v !== null)
  const sum = known.reduce((a, b) => a + b, 0)
  if (!Number.isSafeInteger(sum)) throw Error('合计超出安全整数范围，请缩小筛选范围')
  return { value: known.length ? sum : null, coverage: known.length, missing: list.length - known.length }
}
const totals = (list, fields) => Object.fromEntries(fields.map(f => [f, tally(list.map(row => counter(row[f])))]))

const accountId = { type: 'string', pattern: '^[-a-zA-Z0-9_]{1,128}$', description: '可见公众号 ID' }
const q = { type: 'string', description: '搜索关键词' }
const groupId = { type: 'string', description: '分组 ID，多个用逗号分隔' }
const scope = {
  groupId, tagId: { type: 'string', description: '标签 ID，多个用逗号分隔' }, q,
  quickFilter: { type: 'string', enum: ['all', 'online', 'offline', 'renewedToday', 'notRenewedToday', 'needsAttention', 'withIp', 'direct'] }
}
const page = { type: 'integer', minimum: 1, maximum: 5000, description: '页码，从 1 开始' }
const paging = { page, pageSize: { type: 'integer', minimum: 1, maximum: 100, description: '每页条数，默认 20' } }
const format = { type: 'string', enum: ['json', 'csv'], description: 'csv 附带本页 Excel 可读内容，仅返回文本' }
const date = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: '北京时间 YYYY-MM-DD' }

function tool(name, description, properties, run, required = []) {
  return { name: 'ops_' + name, description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false }, run }
}

const unsupported = error => ['NOT_FOUND', 'ROUTE_NOT_FOUND', 'UNSUPPORTED_FEATURE'].includes(error?.code) ||
  error?.httpStatus === 404 || (!error?.code && error?.message === 'HTTP 404')

// Do not return a combined report after a login switch.
async function oneSession(request, compute) {
  const currentUser = async () => id((await request('/v1/status'))?.user?.id)
  const actor = await currentUser()
  if (!actor) throw Error('无法确认当前用户，请先登录永存')
  const result = await compute()
  if (actor !== await currentUser()) throw Error('查询期间登录账号变化，请重新查询')
  return result
}

// A changed total, duplicate ID, or interrupted page can silently corrupt rankings.
async function collect(request, path, query, fallback) {
  const rows = new Map()
  let total
  for (let p = 1; p <= 500; p++) {
    let data
    try {
      data = await request(path, { query: { ...query, page: p, pageSize: 100 } })
    } catch (error) {
      if (p === 1 && fallback && unsupported(error)) return collect(request, fallback, query)
      throw error
    }
    if (!Array.isArray(data?.items) || counter(data.total) === null || (p > 1 && total !== data.total)) {
      throw Error('列表不完整或总数变化，请重新查询')
    }
    total = data.total
    for (const item of data.items) {
      const key = id(item?.id)
      if (!key || rows.has(key)) throw Error('列表标识缺失或重复，请重新查询')
      rows.set(key, item)
    }
    if (rows.size === total) return { rows: [...rows.values()], source: path }
    if (!data.items.length || rows.size > total) throw Error('列表分页不完整，请重新查询')
  }
  throw Error('分页过多，请缩小查询范围')
}

function paged(rows, { page = 1, pageSize = 20 }) {
  return { total: rows.length, page, pageSize, items: rows.slice((page - 1) * pageSize, page * pageSize) }
}

function withAccounts(compute) {
  return (args, request) => oneSession(request, async () => {
    const query = { type: 'official' }
    for (const key of Object.keys(scope)) if (args[key] !== undefined) query[key] = args[key]
    const { rows, source } = await collect(request, base + 'accounts', query, '/v1/accounts')
    const accounts = rows.filter(row => row.type == null || [1, 'official'].includes(row.type))
    const now = Date.now()
    const observations = accounts.map(a => ms(a.statsUpdatedAt)).filter(Boolean).sort((a, b) => a - b)
    return {
      source, asOf: new Date(now).toISOString(), accountCount: accounts.length,
      stats: { oldestMs: observations.at(0) ?? null, newestMs: observations.at(-1) ?? null,
        stale: observations.filter(at => dayCN(at) !== dayCN(now)).length,
        unknown: accounts.length - observations.length },
      ...compute(accounts, args, now)
    }
  })
}

function online(row) {
  if ([1, 'online'].includes(row.status)) return 'online'
  if ([0, 'offline'].includes(row.status)) return 'offline'
  return 'unknown'
}
function accountCounts(rows) {
  const counts = { online: 0, offline: 0, unknown: 0 }
  for (const row of rows) counts[online(row)]++
  return counts
}
const revenueFields = {
  yesterday: 'yesterdayRevenue', week: 'weekRevenue', month: 'monthRevenue',
  total: 'totalRevenue', settled: 'settledRevenue', unsettled: 'unsettledRevenue'
}
const unreadFields = ['unreadNotice', 'unreadDm', 'unreadComment', 'unreadMention', 'unreadMark']
const sourceFields = [0, 1, 2, 4, 5, 6, 7].map(v => 'sourceScene' + v)

function overview(rows) {
  const sources = rows.map(row => {
    const observed = tally(sourceFields.map(f => counter(row[f])))
    return observed.missing ? null : { traffic: observed.value, recommended: row.sourceScene6 }
  })
  const traffic = tally(sources.map(s => s?.traffic ?? null))
  const recommended = tally(sources.map(s => s?.recommended ?? null))
  return {
    status: accountCounts(rows),
    amountsInCents: totals(rows, Object.values(revenueFields)),
    metrics: totals(rows, ['totalUsers', 'yesterdayNewUsers', 'yesterdayRead', 'appMsgSentCount', 'todayRead']),
    yesterdayTraffic: { traffic, recommended, share: traffic.value ? recommended.value / traffic.value : null },
    note: '汇总当前可见公众号的缓存值。先核对采集时间和覆盖数，缺失不计入合计。今日总阅读只使用当日快照。'
  }
}

function csv(rows) {
  const field = v => {
    const s = String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ')
    const prefix = /^[\s\p{Cf}]*[=+@\-＝＋＠－]/u.test(s) ? "'" : ''
    return '"' + prefix + s.replaceAll('"', '""') + '"'
  }
  return '\uFEFF' + rows.map(row => row.map(field).join(',')).join('\r\n') + '\r\n'
}
const yuan = cents => cents === null ? '' : (cents / 100).toFixed(2)
function revenue(accounts, args) {
  const period = args.period ?? 'yesterday'
  const rows = accounts.map(a => ({ ...identity(a), cents: counter(a[revenueFields[period]]), statsUpdatedAtMs: ms(a.statsUpdatedAt) }))
  const income = tally(rows.map(r => r.cents))
  const ranking = rows.filter(r => r.cents !== null).sort((a, b) => b.cents - a.cents)
  const result = { period, incomeCents: income, ...paged(ranking, args) }
  if (args.format === 'csv') result.csv = csv([['公众号 ID', '公众号名称', '统计周期', '收入（元）'],
    ...result.items.map(r => [r.id, r.name, period, yuan(r.cents)])])
  return result
}

function accountReport(rows, args, now) {
  return { status: accountCounts(rows), ...paged(rows.map(row => {
    const renewal = ms(row.lastRenewTime)
    return { ...identity(row), groupId: id(row.groupId), groupName: text(row.groupName), status: online(row),
      lastRenewTimeMs: renewal, renewedToday: renewal ? dayCN(renewal) === dayCN(now) : null,
      autoRenew: typeof row.switchOn === 'boolean' ? row.switchOn : null,
      accountCheck: counter(row.acctStatus) === null ? null : row.acctStatus === 0 ? '正常' : '需核实',
      proxyStatus: proxyStatus(row.ipProxyStatus ?? row.ipProxy?.status),
      ...values(row, ['totalUsers', 'yesterdayNewUsers', 'yesterdayRead', 'todayRead']) }
  }), args) }
}

function unread(rows, args) {
  return { channels: totals(rows, unreadFields), ...paged(rows.map(row => ({
    ...identity(row), ...values(row, unreadFields), unreadUpdatedAtMs: ms(row.unreadUpdatedAt)
  })), args) }
}

function wecomPreview(rows, args, now) {
  const { metrics, amountsInCents, status } = overview(rows)
  const show = (stat, amount = false) => (stat.value === null ? '数据不足' : amount ? yuan(stat.value) + ' 元' : stat.value) +
    '（' + stat.coverage + '/' + rows.length + '）'
  const lines = ['永存运营日报 · ' + dayCN(now), '公众号 ' + rows.length + ' 个，在线 ' + status.online +
    ' 个，离线 ' + status.offline + ' 个，状态未知 ' + status.unknown + ' 个',
    '今日总阅读 ' + show(metrics.todayRead), '昨日阅读 ' + show(metrics.yesterdayRead),
    '昨日新增用户 ' + show(metrics.yesterdayNewUsers), '昨日收入 ' + show(amountsInCents.yesterdayRevenue, true),
    '括号内为缓存覆盖账号数，统计日期以采集记录为准。']
  return { previewOnly: true, sent: false, text: lines.join('\n') }
}

// Unsupported extensions and invisible accounts must not trigger an alternate data lookup.
function extension(path, run) {
  return async (args, request) => {
    if (!new RegExp(accountId.pattern).test(args.accountId ?? '')) throw Error('请使用有效的公众号 ID')
    const read = query => request(base + path, { query: { accountId: args.accountId, ...query } })
    try {
      return await run(args, read)
    } catch (error) {
      if (!unsupported(error)) throw error
      return { available: false, reason: '当前客户端未提供此查询或账号不可见，请检查客户端版本与授权范围。' }
    }
  }
}

async function articleRevenue({ accountId, startDate, endDate, page = 1, format }, read) {
  if (!validDay(startDate) || !validDay(endDate) || startDate > endDate) throw Error('请检查报表起止日期')
  const data = await read({ startDate, endDate, page, pageSize: 20 })
  if (counter(data?.total) === null || !Array.isArray(data.items) || data.items.length > Math.min(20, data.total)) {
    throw Error('文章报表格式异常')
  }
  const items = data.items.map(r => ({
    title: text(r.title), sendDate: validDay(r.sendDate) ? r.sendDate : null,
    original: typeof r.original === 'boolean' ? r.original : null, cents: counter(r.totalIncomeCents)
  }))
  const pageIncomeCents = tally(items.map(r => r.cents))
  const result = { accountId, startDate, endDate, page, pageSize: 20, total: data.total, items,
    pageIncomeCents, partial: data.partial === true || pageIncomeCents.missing > 0,
    note: '仅合计当前页可读金额，按文章发表后七日内金额统计，不含返佣和互选广告。' }
  if (format === 'csv') result.csv = csv([['公众号 ID', '标题', '发表日期', '原创', '收入（元）'],
    ...items.map(r => [accountId, r.title, r.sendDate, r.original === null ? '' : r.original ? '是' : '否', yuan(r.cents)])])
  return result
}

function week(rows) {
  const reads = tally(rows.map(r => r.read))
  const total = tally(rows.map(r => r.source?.total ?? null))
  const recommend = tally(rows.map(r => r.source?.recommend ?? null))
  return {
    from: rows[0].date, to: rows.at(-1).date,
    read: reads.missing ? null : reads.value, coverageDays: reads.coverage,
    recommendedShare: total.value ? recommend.value / total.value : null, sourceDays: total.coverage
  }
}

async function traffic({ accountId }, read) {
  const now = Date.now()
  const result = await read()
  if (!Array.isArray(result?.days)) throw Error('流量快照格式异常')
  const found = new Map()
  for (const row of result.days) {
    if (!validDay(row?.date)) continue
    // Ambiguous samples are unavailable, not extra observations.
    found.set(row.date, found.has(row.date) ? null : row)
  }
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = dayCN(now - (14 - i) * dayMs)
    const row = found.get(date)
    const total = counter(row?.source?.total), recommend = counter(row?.source?.recommend)
    return { date, read: counter(row?.read),
      source: total && recommend !== null && recommend <= total ? { total, recommend } : null }
  })
  const previous = week(days.slice(0, 7)), recent = week(days.slice(7))
  const change = previous.read && recent.read !== null ? (recent.read - previous.read) / previous.read : null
  let trend = '数据不足'
  if (recent.read === 0) trend = '无阅读'
  else if (recent.read > 0 && days.slice(-3).every(d => d.read === 0)) trend = '阅读停滞'
  else if (previous.read === 0 && recent.read > 0) trend = '恢复阅读'
  else if (change !== null) {
    if (change <= -0.7 && previous.read >= 100) trend = '阅读大幅下降'
    else if (change <= -0.3) trend = '阅读下降'
    else if (change >= 0.3) trend = '阅读回升'
    else trend = recent.read < 50 ? '阅读偏低' : '阅读稳定'
  }
  return { accountId, trend, change, recent, previous, days,
    note: '北京时间最近两个完整七日。阅读缺一天不计算环比，推荐占比按有来源的样本加权。变化不能单独证明账号被限流。' }
}

const renewalCodes = new Map([
  ['start', '延续开始'], ['session', '登录态已失效，请核实后重新登录'],
  ['network', '网络或代理异常，请检查连通性'], ['failed', '延续失败，具体原因待核实'],
  ['success', '最近一次延续成功，不能据此确定当前离线原因']
])
function renewalEvent(event) {
  const timestampMs = ms(event?.timestamp)
  return timestampMs && renewalCodes.has(event?.code) ? { timestampMs, code: event.code } : null
}
async function offline({ accountId }, read) {
  const data = await read()
  if (!Array.isArray(data?.events)) throw Error('延续记录格式异常')
  const latest = renewalEvent(data.latest)
  const events = data.events.map(renewalEvent).filter(Boolean).sort((a, b) => a.timestampMs - b.timestampMs)
  return { accountId, latest, observation: renewalCodes.get(latest?.code) ?? '暂无可用的延续结论', events: events.slice(-120) }
}

function proxyStatus(status) {
  return ['healthy', 'slow', 'failed', 'unavailable'].includes(status) ? status : null
}

async function proxies({ groupId, days = 7, ...args }, request) {
  const { rows } = await collect(request, '/v1/ip-proxies', { groupId })
  const today = dayCN(Date.now())
  const report = rows.map(row => {
    const expiresOn = validDay(row.expiresOn) ? row.expiresOn : null
    const remaining = expiresOn ? (Date.parse(expiresOn) - Date.parse(today)) / dayMs : null
    const status = proxyStatus(row.status)
    const boundCount = counter(row.boundCount)
    const risks = []
    if (['slow', 'failed', 'unavailable'].includes(status)) risks.push('检测异常')
    if (remaining !== null && remaining <= days) risks.push(remaining < 0 ? '已过期' : remaining === 0 ? '今日到期' : '即将到期')
    if (boundCount === 0) risks.push('未绑定')
    return { id: id(row.id), groupId: id(row.groupId), status, boundCount, expiresOn, daysLeft: remaining, risks }
  }).sort((a, b) => b.risks.length - a.risks.length)
  return { today, days, flagged: report.filter(r => r.risks.length).length,
    unknownExpiry: report.filter(r => !r.expiresOn).length, ...paged(report, args) }
}

async function team(args, request) {
  const { rows } = await collect(request, '/v1/groups', {})
  return { ...paged(rows.map(row => ({ ...identity(row), accountCount: counter(row.accountCount) })), args),
    note: '只显示当前用户可见分组，不能据此推断整个团队或其他员工的访问权限。' }
}

const taskPaths = new Map([['draft', '/v1/batch-draft-tasks'], ['publish', '/v1/publish-tasks'], ['comment', '/v1/comment-tasks']])
const taskStates = new Set(['pending', 'running', 'completed', 'partial_completed', 'failed', 'published', 'scheduled',
  'cancelled', 'canceled', 'skipped', 'success', 'partial', 'partial_success', 'paused'])
function stateOf(task) {
  return taskStates.has(task?.status) ? task.status : 'unknown'
}

function taskReview(row, kind) {
  const status = stateOf(row)
  const details = Array.isArray(row.items) ? row.items : []
  const issues = new Set()
  if (['failed', 'partial_completed', 'partial', 'partial_success'].includes(status)) {
    // Never forward arbitrary exception messages, URLs or session information.
    for (const item of [row, ...details]) {
      const s = text(item?.errorMessage) ?? ''
      if (/登录|扫码|权限/.test(s)) issues.add('检查登录状态和权限')
      if (/代理|网络|连接/.test(s)) issues.add('检查网络和代理')
      if (/封面|图片/.test(s)) issues.add('核实图片上传结果')
      if (/超时|未知/.test(s)) issues.add('执行结果待核实')
    }
    issues.add(kind === 'draft' ? '核对草稿箱后再决定是否重试' : kind === 'publish' ? '先核对真实发表记录' : '先核实逐篇留言结果')
  }
  if (status === 'scheduled') issues.add('定时任务需核实实际发表结果')
  if (status === 'unknown') issues.add('任务状态待核实')
  return { id: id(row.id), accountId: id(row.accountId), status, issues: [...issues],
    createdAtMs: ms(row.createdAt), failedItems: details.length ? details.filter(d => stateOf(d) === 'failed').length : null }
}

async function tasks({ kind = 'draft', q, ...args }, request) {
  const path = taskPaths.get(kind)
  if (!path) throw Error('请选择有效的任务类型')
  let data
  try { data = await collect(request, path, { q }) }
  catch (error) {
    if (kind === 'comment' && unsupported(error)) return { available: false, reason: '旧版接口未提供留言任务查询。支持扩展的客户端可用 comments_list。' }
    throw error
  }
  const counts = {}
  const rows = data.rows.map(row => {
    const item = taskReview(row, kind)
    counts[item.status] = (counts[item.status] ?? 0) + 1
    return item
  }).sort((a, b) => b.issues.length - a.issues.length)
  return { kind, counts, ...paged(rows, args) }
}

function teamPreview(action) {
  return async (args, request) => {
    if (action === 'proxy_preview' && args.sourceId === args.targetId) throw Error('请选择不同的源节点和目标节点')
    try {
      return await request(base + action, { query: args })
    } catch (error) {
      if (!unsupported(error)) throw error
      return { available: false, reason: '客户端未提供此预检或记录不可见。请在永存中核对当前账号的权限与记录。' }
    }
  }
}

const session = run => (args, request) => oneSession(request, () => run(args, request))
export const operations = [
  tool('overview', '汇总可见公众号的工作台统计及覆盖数。收入单位为分，使用本机缓存，不刷新账号。', scope, withAccounts(overview)),
  tool('revenue', '公众号收入榜，按金额从高到低排列。合计为筛选范围内已知金额，缺失不参与排名。', {
    ...scope, ...paging, format, period: { type: 'string', enum: Object.keys(revenueFields), description: '默认昨日' }
  }, withAccounts(revenue)),
  tool('article_revenue', '按起止日期查询单号逐篇文章收入，每页 20 条。需支持文章报表的客户端。', {
    accountId, startDate: date, endDate: date, page, format
  }, extension('article-revenue', articleRevenue), ['accountId', 'startDate', 'endDate']),
  tool('traffic', '比较一个公众号截至昨日的两个完整七日阅读量与推荐占比，列出缺失天数。需客户端历史快照。',
    { accountId }, extension('traffic', traffic), ['accountId']),
  tool('accounts', '公众号巡检，查看在线状态、延续、账号检测、代理状态、粉丝和阅读缓存。', { ...scope, ...paging }, withAccounts(accountReport)),
  tool('offline', '查询一个公众号的脱敏延续记录，辅助判断离线原因。需客户端支持。', { accountId }, extension('offline', offline), ['accountId']),
  tool('proxies', '按检测异常、即将到期和未绑定情况排查代理风险。仅查询缓存，不改变绑定。', {
    ...paging, groupId, days: { type: 'integer', minimum: 0, maximum: 365, description: '临期天数，默认 7 天' }
  }, session(proxies)),
  tool('unread', '按公众号汇总通知、私信、留言、提及和划线未读数，不读取消息正文或清除未读。', { ...scope, ...paging }, withAccounts(unread)),
  tool('wecom_preview', '根据可见公众号缓存生成企业微信日报文本预览。不会推送或修改规则。', scope, withAccounts(wecomPreview)),
  tool('team', '查询当前用户可见的团队分组及账号数，不修改权限。', paging, session(team)),
  tool('proxy_preview', '只读预览两个现有代理节点的替换风险和源节点可见绑定，不检测网络或改绑。限主账号及授权范围内的员工管理员。', {
    ...paging, sourceId: { ...accountId, description: '源代理节点 ID' }, targetId: { ...accountId, description: '目标代理节点 ID' }
  }, teamPreview('proxy_preview'), ['sourceId', 'targetId']),
  tool('recycle_check', '主账号或员工管理员预检当前可见回收站重号，按原顺序返回序号和冲突状态，不恢复或删除。', paging, teamPreview('recycle_check')),
  tool('transfer_check', '预检主账号最近 100 条迁移记录，汇总接收重号、源账号变更和待处理数量，不发起或确认迁移。', paging, teamPreview('transfer_check')),
  tool('tasks', '复盘存稿、发表或留言任务，汇总状态和需核实的问题。仅查询，不重试或删除。', {
    ...paging, q, kind: { type: 'string', enum: [...taskPaths.keys()], description: '默认存稿任务 draft' }
  }, session(tasks))
]
