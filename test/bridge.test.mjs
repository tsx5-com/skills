import { agentTools } from '../yongcun-cli/src/agent.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as cli from '../yongcun-cli/src/config.mjs'
import * as mcp from '../yongcun-mcp/src/config.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const rpc = (method, id, params = {}) => JSON.stringify({ jsonrpc: '2.0', id, method, params })
const call = (name, args = {}) => rpc('tools/call', 1, { name, arguments: args })

async function sandbox(t) {
  const home = await mkdtemp(join(tmpdir(), 'yongcun-test-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const env = { ...process.env, HOME: home, USERPROFILE: home }
  delete env.YONGCUN_API_KEY
  delete env.YONGCUN_BASE_URL
  function run(bin, args, input = '', extra = {}) {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [join(root, pkg.bin[bin]), ...args], {
        env: { ...env, ...extra }, timeout: 10000
      })
      let out = '', err = ''
      child.stdout.setEncoding('utf8').on('data', s => { out += s })
      child.stderr.setEncoding('utf8').on('data', s => { err += s })
      child.on('error', reject)
      child.on('close', code => resolve({ code, out, err }))
      child.stdin.end(input)
    })
  }
  return {
    env, file: join(home, '.yongcun', 'config.json'),
    cli: (args, input) => run('yongcun', args, input),
    mcp: (input, extra) => run('yongcun-mcp', [], input + '\n', extra)
  }
}

test('CLI 和 MCP 默认地址一致并拒绝外部主机', () => {
  for (const config of [cli, mcp]) {
    assert.equal(config.DEFAULT_BASE_URL, process.platform === 'darwin' ? 'http://127.0.0.1:14322' : 'http://127.0.0.1:14321')
    for (const url of ['https://example.org', 'http://127.0.0.1.example.org', 'http://127.0.0.1:80/path']) {
      assert.throws(() => config.localBaseUrl(url))
    }
  }
})

test('帮助、版本与空密钥', async t => {
  const app = await sandbox(t)
  assert.match((await app.cli(['--help'])).out, /永存 Agent Bridge CLI/)
  assert.equal((await app.cli(['--version'])).out.trim(), pkg.version)
  assert.equal((await app.cli(['auth', 'set-key'], '\n')).code, 1)
  await assert.rejects(stat(app.file), { code: 'ENOENT' })
  assert.equal((await app.cli(['accounts', 'list'])).code, 2)
  const status = await app.cli(['auth','status','--json'])
  assert.equal(status.code, 2)
  assert.match(status.err, /授权本机助手/)
  const missing = await app.mcp(call('yongcun_status'))
  assert.equal(JSON.parse(missing.out).result.isError, true)
})

test('stdio 握手、通知、中文、错误恢复、工具清单及旧格式', async t => {
  const app = await sandbox(t)
  const init = rpc('initialize', 1, { protocolVersion: '2024-11-05', clientInfo: { name: '测试', version: '1' } })
  const input = [init, rpc('notifications/initialized'), '{', rpc('ping', 2), rpc('tools/list', 3)].join('\n')
  const result = await app.mcp(input)
  assert.equal(result.code, 0)
  const messages = result.out.trim().split('\n').map(line => JSON.parse(line))
  assert.equal(messages.length, 4)
  const byId = id => messages.find(msg => msg.id === id)
  assert.deepEqual(byId(1).result.serverInfo, { name: 'yongcun-mcp', version: pkg.version })
  assert.equal(byId(null).error.code, -32700)
  assert.deepEqual(byId(2).result, {})
  const tools = byId(3).result.tools
  assert.equal(new Set(tools.map(tool => tool.name)).size, 85 + agentTools.length)
  assert.ok(tools.every(tool => /^yongcun_[a-z0-9_]+$/.test(tool.name) && tool.inputSchema.type === 'object'))
  const legacy = await app.mcp('Content-Length: ' + Buffer.byteLength(init) + '\r\n\r\n' + init)
  assert.match(legacy.out, /^Content-Length:/)
  assert.deepEqual(JSON.parse(legacy.out.split('\r\n\r\n')[1]), byId(1))
})

test('使用临时 Bridge 验证鉴权、分页、权限拒绝、写入确认与重定向', async t => {
  const app = await sandbox(t)
  const key = randomUUID()
  const requests = []
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    requests.push([req.method, url.pathname, url.searchParams.get('q'), url.searchParams.get('pageSize')])
    res.setHeader('Content-Type', 'application/json')
    if (url.pathname !== '/health' && req.headers.authorization !== 'Bearer ' + key) {
      res.writeHead(401)
      return res.end(JSON.stringify({ ok: false, error: { code: 'UNAUTHORIZED', message: '拒绝' } }))
    }
    if (url.pathname === '/v1/groups/redirect') {
      res.writeHead(302, { Location: '/unexpected' })
      return res.end()
    }
    res.end(JSON.stringify({ ok: true, data: { enabled: true, items: [], total: 0 } }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const baseUrl = 'http://127.0.0.1:' + server.address().port
  const saved = await app.cli(['auth', 'set-key', '--base-url', baseUrl], key + '\n')
  assert.equal(saved.code, 0)
  assert.ok(!saved.out.includes(key))
  if (process.platform !== 'win32') assert.equal((await stat(app.file)).mode & 0o777, 0o600)
  const status = await app.cli(['auth', 'status', '--json'])
  assert.ok(!status.out.includes(key))
  assert.equal(JSON.parse(status.out).status.enabled, true)
  assert.equal((await app.cli(['groups', 'list', '--q', '科技', '--page-size', '5', '--json'])).code, 0)
  assert.deepEqual(requests.at(-1), ['GET', '/v1/groups', '科技', '5'])
  const query = await app.mcp(call('yongcun_list_accounts', { q: '运营', pageSize: 2 }))
  assert.equal(JSON.parse(query.out).result.isError, undefined)
  assert.deepEqual(requests.at(-1), ['GET', '/v1/accounts', '运营', '2'])
  const denied = await app.mcp(call('yongcun_status'), { YONGCUN_API_KEY: randomUUID() })
  assert.equal(JSON.parse(denied.out).result.isError, true)
  const count = requests.length
  assert.equal((await app.cli(['groups', 'delete', 'sample'])).code, 1)
  const refused = await app.mcp(call('yongcun_delete_group', { id: 'sample' }))
  assert.equal(JSON.parse(refused.out).result.isError, true)
  assert.equal(requests.length, count)
  assert.equal((await app.cli(['groups', 'delete', 'sample', '--confirm', '--json'])).code, 0)
  assert.deepEqual(requests.at(-1).slice(0, 2), ['DELETE', '/v1/groups/sample'])
  assert.equal((await app.cli(['groups', 'get', 'redirect'])).code, 3)
  assert.ok(requests.every(([, path]) => path !== '/unexpected'))
})

test('shared extension routes, CLI stdin, credentials and confirmation boundaries', async t => {
  const app = await sandbox(t)
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const piece of req) body += piece
    const path = new URL(req.url, 'http://localhost').pathname
    requests.push([req.method, path, body])
    res.setHeader('content-type', 'application/json')
    if (['/v1/yongcun/capabilities','/v1/yongcun/operations/accounts'].includes(path)) {
      res.writeHead(404)
      return res.end(JSON.stringify({ ok: false, error: { code: 'UNKNOWN_ROUTE' } }))
    }
    const data = path === '/v1/status'
      ? { enabled: true, user: { id: 76, username: 'must-be-hidden' } }
      : { items: [{ id: 'a', type: 1, yesterdayRevenue: 1234 }], total: 1 }
    res.end(JSON.stringify({ ok: true, data }))
  })
  const requests = []
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  assert.equal((await app.cli(['auth','set-key','--base-url',url],randomUUID()+'\n')).code,0)
  const callTool = async (name, args) => JSON.parse((await app.mcp(call(name,args))).out).result
  const caps = await callTool('yongcun_capabilities')
  assert.equal(JSON.parse(caps.content[0].text).extensions,false)
  assert.ok(!JSON.stringify(caps).includes('must-be-hidden'))
  const csv = await app.cli(['agent','ops_revenue','--input','-'],'{"format":"csv"}')
  assert.equal(csv.code,0,csv.err)
  assert.match(csv.out,/12\.34/)
  assert.ok(requests.some(item=>item[1] === '/v1/accounts'))
  const payload = {accountIds:['a'], count:2}
  const command = await app.cli(['agent','comments_preview','--input',JSON.stringify(payload)])
  assert.equal(command.code,0)
  const preview = await callTool('yongcun_comments_preview',payload)
  assert.deepEqual(JSON.parse(preview.content[0].text), JSON.parse(command.out))
  assert.deepEqual(requests.at(-1),['POST','/v1/yongcun/interactions/comments_preview',JSON.stringify(payload)])
  // 成稿的旧执行编号绑定了原始参数，重查时不能替省略的字段补值。
  for (const input of [
    {id:'article',execute:true,requestId:'existing_01'},
    {id:'article',strategy:'auto'}, {id:'article',strategy:'segmented'}
  ]) {
    const start = requests.length
    assert.equal((await app.cli(['agent','creation_rewrite','--input','-'], JSON.stringify(input))).code,0)
    assert.equal((await callTool('yongcun_creation_rewrite',input)).isError,undefined)
    const expected = ['POST','/v1/yongcun/creation/rewrite', input]
    assert.deepEqual(requests.slice(start).map(([method,path,body]) => [method,path,JSON.parse(body)]), [expected,expected])
  }
  const before = requests.length
  for (const [name, args] of [
    ['ops_refresh',{ids:['a']}], ['ops_refresh',{ids:['a','a'], confirm:true}],
    ['creation_image',{execute:true,model:'a',profileId:'b',prompt:'smoke'}],
    ['comments_execute',{previewId:'p',confirm:false}],['comments_preview',{accountIds:['a'],count:0}],
    ['comments_preview',{accountIds:['a'],count:1,extra:'forbidden'}],['get_account_cookie',{id:'a'}]
  ]) assert.equal((await callTool('yongcun_' + name,args)).isError,true,name)
  assert.equal(requests.length,before)
  const legacy = JSON.parse((await app.mcp(rpc('tools/list',1),{YONGCUN_MCP_CREDENTIALS:'1'})).out).result.tools
  assert.equal(legacy.length,87+agentTools.length)
  assert.equal((await app.cli(['agent','creation_layout','--help'])).code,0)
})

test('正文降 AI 共用 CLI stdin 和 MCP，长文默认整篇，保留显式逐段，拒绝泄露原文和凭据', async t => {
  const app = await sandbox(t)
  const key = randomUUID()
  const firstParagraph = '原🌿'.repeat(9999)
  const text = firstParagraph + '\n\n末'
  const output = '第一段\n\n' + '改🌿'.repeat(12000) + '\n文末'
  const args = {text}
  const run = {...args, execute: true, requestId: 'rewrite_01'}
  const routes = []
  const payloads = []
  let denied = false
  const server = createServer(async (req, res) => {
    assert.equal(req.headers.authorization, 'Bearer ' + key)
    routes.push([req.method, req.url])
    res.setHeader('Content-Type', 'application/json')
    if (req.url === '/v1/yongcun/capabilities') {
      return res.end(JSON.stringify({ok: true, data: {apiVersion: 1, creation: ['rewrite_text']}}))
    }
    let body = ''
    req.setEncoding('utf8')
    for await (const piece of req) body += piece
    const payload = JSON.parse(body)
    payloads.push(payload)
    if (denied) {
      res.writeHead(403)
      return res.end(JSON.stringify({ok: false, error: {code: 'FORBIDDEN', message: text + key}}))
    }
    const data = payload.execute
      ? {status: 'succeeded', title: '', text: output, priceCents: 5, strategy: payload.strategy, requestId: payload.requestId}
      : {preview: true, action: 'rewrite_text', characters: text.length, title: '', strategy: payload.strategy,
        priceCents: 5, confirmation: 'auto', requires: ['execute','requestId']}
    res.end(JSON.stringify({ok: true, data}))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  assert.equal((await app.cli(['auth','set-key','--base-url',url], key + '\n')).code, 0)
  const cli = input => app.cli(['agent','rewrite_text','--input','-'], JSON.stringify(input))
  const mcp = input => app.mcp(call('yongcun_rewrite_text',input))
  const list = JSON.parse((await app.mcp(rpc('tools/list',1))).out).result.tools
  for (const name of ['rewrite_text','creation_rewrite']) {
    const help = JSON.parse((await app.cli(['agent',name,'--help'])).out)
    assert.deepEqual(list.find(tool => tool.name === 'yongcun_' + name).inputSchema, help.inputSchema)
    const {strategy} = help.inputSchema.properties
    assert.equal(strategy.default, 'auto')
    assert.match(strategy.description, /整篇/)
  }
  const segmented = {text, strategy: 'segmented'}
  const inputs = [args, run, segmented, {...segmented, execute: true, requestId: 'rewrite_02'}]
  for (const input of inputs) {
    const expected = {strategy: 'auto', ...input}
    const command = await cli(input)
    const rpcResult = await mcp(input)
    assert.deepEqual(payloads.splice(0), [expected,expected])
    assert.equal(command.code, 0)
    assert.equal(command.err + rpcResult.err, '')
    const result = JSON.parse(command.out)
    assert.equal(result.strategy, expected.strategy)
    assert.deepEqual(JSON.parse(JSON.parse(rpcResult.out).result.content[0].text), result)
    if (input.execute) assert.equal(result.text, output)
    else assert.equal(result.characters, 30000)
    for (const value of [firstParagraph, key]) assert.ok(!(command.out + rpcResult.out).includes(value))
  }
  denied = true
  const command = await cli(run)
  const rpcResult = await mcp(run)
  assert.equal(command.code, 2)
  assert.equal(JSON.parse(rpcResult.out).result.isError, true)
  for (const value of [firstParagraph, key]) assert.ok(!(command.out + command.err + rpcResult.out + rpcResult.err).includes(value))
  assert.deepEqual(payloads, Array(2).fill({...run, strategy: 'auto'}))
  assert.deepEqual(routes, Array((inputs.length+1)*2).fill([['GET','/v1/yongcun/capabilities'], ['POST','/v1/yongcun/creation/rewrite_text']]).flat())
})

test('常驻 MCP 能识别新授权、轮换与配置移除，不改投其他端口', { timeout: 15000 }, async t => {
  const app = await sandbox(t)
  const client = spawn(process.execPath, [join(root, pkg.bin['yongcun-mcp'])], { env: app.env })
  t.after(() => client.kill())
  const lines = createInterface({ input: client.stdout })[Symbol.asyncIterator]()
  const status = async () => {
    client.stdin.write(call('yongcun_status') + '\n')
    return JSON.parse((await lines.next()).value).result
  }
  assert.equal((await status()).isError, true)
  let secret = randomUUID(), hits = 0
  const server = createServer((req, res) => {
    hits++
    assert.equal(req.url, '/v1/status')
    assert.equal(req.headers.authorization, 'Bearer ' + secret)
    res.end(JSON.stringify({ ok: true, data: { enabled: true } }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => { server.close(); server.closeAllConnections() })
  const address = 'http://127.0.0.1:' + server.address().port
  for (let i = 0; i < 2; i++) {
    secret = randomUUID()
    const saved = await app.cli(['auth','set-key','--base-url',address], secret + '\n')
    assert.equal(saved.code, 0)
    const response = await status()
    assert.equal(response.isError, undefined)
    assert.ok(!JSON.stringify(response).includes(secret))
  }
  const conflict = await app.mcp(call('yongcun_status'), { YONGCUN_BASE_URL: 'http://127.0.0.1:1' })
  assert.match(conflict.out, /地址与永存授权地址不同/)
  await writeFile(app.file, '{"apiKey":"' + secret + '",bad}')
  const failure = JSON.stringify(await status())
  assert.match(failure, /无法读取本机助手配置/)
  assert.ok(!failure.includes(secret))
  await rm(app.file)
  assert.equal((await status()).isError, true)
  assert.equal(hits, 2)
})
