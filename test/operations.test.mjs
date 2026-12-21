import { test } from 'node:test'
import assert from 'node:assert/strict'
import { operations } from '../yongcun-cli/src/operations.mjs'

const tools = new Map(operations.map(t => [t.name.slice(4), t]))
const base = '/v1/yongcun/operations/'
const status = '/v1/status'
const list = (...items) => ({ items, total: items.length })
const problem = code => Object.assign(Error('Bridge error'), { code })
const day = offset => new Date(Date.now() + 28800000 + offset * 86400000).toISOString().slice(0, 10)
const report = (name, args, routes) => tools.get(name).run(args, async (path, options = {}) => {
  assert.equal(options.method ?? 'GET', 'GET')
  assert.equal(options.body, undefined)
  if (path === status && !routes[status]) return { user: { id: 'demo' } }
  assert.ok(Object.hasOwn(routes, path), '未预期的请求 ' + path)
  return typeof routes[path] === 'function' ? routes[path](options.query) : routes[path]
})
const accounts = (...rows) => ({ [base + 'accounts']: list(...rows) })

test('运营工具的名称、参数与只读接口', () => {
  assert.equal(tools.size, operations.length)
  for (const tool of operations) {
    assert.match(tool.name, /^ops_[a-z_]+$/)
    assert.equal(tool.inputSchema.additionalProperties, false)
    for (const prop of tool.inputSchema.required) assert.ok(tool.inputSchema.properties[prop])
  }
})

test('运营总览翻页，排除小程序，区分缺失和零，今日新文阅读不代替今日总阅读', async () => {
  const routes = { [base + 'accounts']: ({ groupId, type, page, quickFilter }) => {
    assert.equal(groupId, 'g1')
    assert.equal(type, 'official')
    assert.equal(quickFilter, 'online')
    const items = [
      { id: 'a', type: 1, status: 1, totalUsers: 45, yesterdayRead: 12, statsUpdatedAt: Date.now(),
        todayReadNum: 987, yesterdayRevenue: 125, sourceScene0: 2, sourceScene1: 0, sourceScene2: 0,
        sourceScene4: 0, sourceScene5: 0, sourceScene6: 6, sourceScene7: 0 },
      { id: 'b', type: 2, status: 1, totalUsers: 8, todayRead: 99, yesterdayRevenue: 400 },
      { id: 'c', type: 1, status: 1, totalUsers: null, yesterdayRead: 0, todayRead: 0, sourceScene6: 10 }
    ]
    return { items: [items[page - 1]], total: items.length, page, pageSize: 1 }
  } }
  const r = await report('overview', { groupId: 'g1', quickFilter: 'online' }, routes)
  assert.equal(r.accountCount, 2)
  assert.equal(r.stats.unknown, 1)
  assert.equal(r.status.online, 2)
  assert.deepEqual(r.metrics.todayRead, { value: 0, coverage: 1, missing: 1 })
  assert.deepEqual(r.metrics.yesterdayRead, { value: 12, coverage: 2, missing: 0 })
  assert.equal(r.metrics.totalUsers.value, 45)
  assert.equal(r.amountsInCents.weekRevenue.value, null)
  assert.equal(r.amountsInCents.yesterdayRevenue.value, 125)
  assert.equal(r.yesterdayTraffic.share, 0.75)
  assert.equal(r.yesterdayTraffic.traffic.coverage, 1)
})

test('旧客户端仅在接口缺失时降级，权限拒绝或断网立即报错', async () => {
  for (const code of ['NOT_FOUND', 'ROUTE_NOT_FOUND', 'UNSUPPORTED_FEATURE', 'HTTP 404']) {
    const result = await report('accounts', {}, {
      [base + 'accounts']: () => { throw code === 'HTTP 404' ? Error(code) : problem(code) },
      '/v1/accounts': list({ id: 'a', status: 0, token: 'private', lastRenewTime: Math.floor(Date.now() / 1000) })
    })
    assert.equal(result.source, '/v1/accounts')
    assert.equal(result.items[0].status, 'offline')
    assert.equal(result.items[0].renewedToday, true)
    assert.equal(result.items[0].accountCheck, null)
    assert.equal(result.items[0].todayRead, null)
    assert.doesNotMatch(JSON.stringify(result), /private/)
  }
  for (const code of ['FORBIDDEN', 'CONNECTION_FAILED', 'UNAUTHORIZED']) {
    await assert.rejects(report('accounts', {}, { [base + 'accounts']: () => { throw problem(code) } }), { code })
  }
})

test('排除切换账号、重复页、截断和无会话的混合结果', async () => {
  let user = 1
  await assert.rejects(report('overview', {}, { ...accounts(), [status]: () => ({ user: { id: user++ } }) }), /变化/)
  await assert.rejects(report('overview', {}, { [status]: {} }), /登录/)
  await assert.rejects(report('overview', {}, { [base + 'accounts']: { total: 2, items: [{ id: 'same' }] } }), /重复/)
  await assert.rejects(report('overview', {}, { [base + 'accounts']: { total: 2, items: [] } }), /分页/)
  await assert.rejects(report('overview', {}, { [base + 'accounts']: ({ page }) => {
    if (page === 2) throw problem('NOT_FOUND')
    return { total: 2, items: [{ id: 'a' }] }
  } }), { code: 'NOT_FOUND' })
})

test('收入榜按分排序再分页，CSV 防公式、换行和双引号注入，缺失不参与排名', async () => {
  const rows = accounts(
    { id: 'a', name: '甲', yesterdayRevenue: 0 },
    { id: 'b', name: '未返回' },
    { id: 'c', name: '\t =1,"x"\n', yesterdayRevenue: 125 },
    { id: 'd', name: '＋1', yesterdayRevenue: 90 }
  )
  const first = await report('revenue', { format: 'csv', pageSize: 2 }, rows)
  assert.deepEqual(first.incomeCents, { value: 215, coverage: 3, missing: 1 })
  assert.deepEqual(first.items.map(r => r.id), ['c', 'd'])
  assert.equal(first.csv.charCodeAt(0), 0xfeff)
  assert.equal(first.csv.trim().split('\n').length, 3)
  assert.ok(first.csv.includes("'  =1,\"\"x\"\" "))
  assert.ok(first.csv.includes("'＋1"))
  assert.ok(first.csv.includes('"1.25"'))
  const second = await report('revenue', { pageSize: 2, page: 2 }, rows)
  assert.equal(second.items[0].cents, 0)
  assert.equal(second.csv, undefined)
})

test('逐篇收入校验日期、查询范围和不完整数据，不输出原始报文', async () => {
  const range = { accountId: 'a', startDate: '2024-02-29', endDate: '2024-03-31' }
  const result = await report('article_revenue', { ...range, format: 'csv', page: 2 }, {
    [base + 'article-revenue']: query => {
      assert.deepEqual(query, { ...range, page: 2, pageSize: 20 })
      return { total: 22, partial: true, items: [
        { title: '@SUM(1)', sendDate: range.startDate, totalIncomeCents: 50, original: true, body: 'private' },
        { title: '另一篇', sendDate: range.endDate, totalIncomeCents: null }
      ] }
    }
  })
  assert.equal(result.partial, true)
  assert.equal(result.pageIncomeCents.value, 50)
  assert.equal(result.pageIncomeCents.missing, 1)
  assert.ok(result.csv.includes("'@SUM(1)"))
  assert.doesNotMatch(JSON.stringify(result), /private/)
  await assert.rejects(report('article_revenue', { ...range, startDate: '2024-02-30' }, {}), /日期/)
  await assert.rejects(report('article_revenue', { ...range, endDate: '2024-01-01' }, {}), /日期/)
  await assert.rejects(report('article_revenue', { ...range, accountId: '../path' }, {}), /公众号/)
  const unavailable = await report('article_revenue', range, { [base + 'article-revenue']: () => { throw problem('NOT_FOUND') } })
  assert.equal(unavailable.available, false)
})

test('两周流量按日期对齐并加权，缺失和重复日期均不冒充完整样本', async () => {
  const traffic = days => report('traffic', { accountId: 'a' }, { [base + 'traffic']: { days } })
  const days = Array.from({ length: 14 }, (_, i) => ({
    date: day(i - 14), read: i < 7 ? 100 : 20, source: i === 7 ? { total: 40, recommend: 40 } : { total: 10, recommend: 0 }
  }))
  const r = await traffic([...days].reverse())
  assert.equal(r.trend, '阅读大幅下降')
  assert.equal(r.change, -0.8)
  assert.equal(r.recent.recommendedShare, 0.4)
  assert.equal(r.recent.sourceDays, 7)
  const incomplete = await traffic([days[0], ...days, { date: day(0), read: 999 }])
  assert.equal(incomplete.change, null)
  assert.equal(incomplete.previous.read, null)
  assert.equal(incomplete.previous.coverageDays, 6)
  const zero = await traffic(days.map((d, i) => ({ ...d, read: i < 7 ? 0 : 5 })))
  assert.equal(zero.trend, '恢复阅读')
  assert.equal(zero.change, null)
})

test('离线时间线仅允许脱敏事件，未开放和拒绝访问分开处理', async () => {
  const args = { accountId: 'a' }
  const row = { timestamp: Date.now(), code: 'network', raw: 'private' }
  const r = await report('offline', args, { [base + 'offline']: {
    latest: row, events: [row, { ...row, code: 'private' }]
  } })
  assert.equal(r.events.length, 1)
  assert.match(r.observation, /网络/)
  assert.doesNotMatch(JSON.stringify(r), /private/)
  await assert.rejects(report('offline', args, { [base + 'offline']: () => { throw problem('FORBIDDEN') } }), { code: 'FORBIDDEN' })
})

test('代理日期边界和风险，只公开 ID 与状态，隐藏节点地址和凭据', async () => {
  const r = await report('proxies', { days: 7 }, { '/v1/ip-proxies': list(
    { id: 'a', status: 'failed', host: 'private', password: 'private', expiresOn: day(-1), boundCount: 2 },
    { id: 'b', status: 'healthy', expiresOn: day(7) },
    { id: 'c', status: 'healthy', expiresOn: day(8) },
    { id: 'd', status: 'healthy', expiresOn: day(0) },
    { id: 'e', boundCount: 0 }
  ) })
  assert.equal(r.flagged, 4)
  assert.equal(r.unknownExpiry, 1)
  assert.deepEqual(r.items[0].risks, ['检测异常', '已过期'])
  assert.equal(r.items.find(row => row.id === 'd').daysLeft, 0)
  assert.doesNotMatch(JSON.stringify(r), /private/)
})

test('未读汇总和企业微信草稿不清状态、不推送', async () => {
  const data = accounts({ id: 'a', unreadNotice: 0, unreadDm: 2, token: 'private', yesterdayRevenue: 5 })
  const r = await report('unread', {}, data)
  assert.equal(r.channels.unreadNotice.value, 0)
  assert.equal(r.channels.unreadDm.value, 2)
  assert.equal(r.channels.unreadComment.value, null)
  const preview = await report('wecom_preview', {}, data)
  assert.equal(preview.sent, false)
  assert.match(preview.text, /0\.05 元/)
  assert.match(preview.text, /数据不足/)
  assert.doesNotMatch(JSON.stringify([preview, r]), /private/)
})

test('只返回可见分组，任务复盘不输出原始错误或触发重试', async () => {
  const group = await report('team', {}, { '/v1/groups': list({ id: 'g', accountCount: 3, password: 'private' }) })
  assert.equal(group.items[0].accountCount, 3)
  const result = await report('tasks', { kind: 'publish' }, { '/v1/publish-tasks': list(
    { id: '1', status: 'failed', errorMessage: '超时 private' },
    { id: '2', status: 'scheduled' },
    { id: '3', status: 'private' }
  ) })
  assert.deepEqual(result.counts, { failed: 1, scheduled: 1, unknown: 1 })
  assert.ok(result.items[0].issues.includes('执行结果待核实'))
  assert.doesNotMatch(JSON.stringify([group, result]), /private/)
  const legacy = await report('tasks', { kind: 'comment' }, { '/v1/comment-tasks': () => { throw problem('ROUTE_NOT_FOUND') } })
  assert.equal(legacy.available, false)
})

test('代理替换、回收站与迁移预检只调用当前账号获准的只读扩展，拒绝访问不降级', async () => {
  for (const action of ['proxy_preview', 'recycle_check', 'transfer_check']) {
    const args = action === 'proxy_preview' ? { sourceId: 'old', targetId: 'new', page: 2 } : { page: 2 }
    const response = await report(action, args, {
      [base + action]: query => { assert.deepEqual(query, args); return { previewOnly: true } }
    })
    assert.equal(response.previewOnly, true)
    await assert.rejects(report(action, args, { [base + action]: () => { throw problem('FORBIDDEN') } }), { code: 'FORBIDDEN' })
  }
  await assert.rejects(report('proxy_preview', { sourceId: 'a', targetId: 'a' }, {}), /不同/)
})

test('运营指南列出所有工具，示例均通过 CLI 和 MCP 共用的参数校验且不会写入', async () => {
  const { agentTools, runAgent } = await import('../yongcun-cli/src/agent.mjs')
  const { readFile } = await import('node:fs/promises')
  const guide = await readFile(new URL('../yongcun-agent/references/operations.md', import.meta.url), 'utf8')
  const names = agentTools.filter(t => t.name.startsWith('ops_')).map(t => t.name)
  for (const name of names) assert.ok(guide.includes('`' + name + '`'), name)
  const examples = new Set()
  for (const [, name, params] of guide.matchAll(/^yongcun agent (ops_\w+)(?: --input '(.+)')?$/gm)) {
    examples.add(name)
    await runAgent(name, JSON.parse(params ?? '{}'), async (path, options = {}) => {
      assert.equal(options.method ?? 'GET', 'GET')
      return { user: { id: 1 }, items: [], total: 0, days: [], events: [] }
    })
  }
  assert.deepEqual(examples, new Set(names.filter(n => !['ops_mass_protection', 'ops_refresh'].includes(n))))
})
