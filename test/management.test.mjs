import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { request as cli } from '../yongcun-cli/src/client.mjs'
import { request as mcp } from '../yongcun-mcp/src/client.mjs'

const routes = [
  ['POST', '/v1/accounts/a/move-group', { groupId: 'g' }, 'move_account_group', { accountId: 'a', groupId: 'g' }],
  ['POST', '/v1/groups', { name: '新建' }, 'create_group', { name: '新建' }],
  ['PATCH', '/v1/groups/g', { name: '编辑' }, 'update_group', { id: 'g', name: '编辑' }],
  ['DELETE', '/v1/groups/g', { confirm: true }, 'delete_group', { id: 'g', confirm: true }],
  ['DELETE', '/v1/ip-proxies/p', { confirm: true }, 'delete_ip_proxy', { id: 'p', confirm: true }],
  ['POST', '/v1/ip-proxies/move-group', { ids: ['p','q'], groupId: null }, 'move_ip_proxies', { ids: ['p','q'], groupId: null }],
  ['PATCH', '/v1/ip-proxies/p', { groupId: 'g' }, 'move_ip_proxies', { ids: ['p'], groupId: 'g' }],
  ['PATCH', '/v1/ip-proxies/p', { groupId: 'g', remark: '备注' }, 'update_ip_proxy', { id: 'p', groupId: 'g', remark: '备注' }]
]
const caps = '/v1/yongcun/capabilities'
const extension = '/v1/yongcun/management/'
const management = [...new Set(routes.map(row => row[3]))]
async function bridge(t) {
  const apiKey = randomUUID()
  const app = { capabilities: { apiVersion: 1, management }, requests: [] }
  const server = createServer(async (req, res) => {
    assert.equal(req.headers.authorization, 'Bearer ' + apiKey)
    let payload = ''
    for await (const chunk of req) payload += chunk
    app.requests.push([req.method, req.url, payload ? JSON.parse(payload) : null])
    const read = req.url === caps
    const status = (read ? app.readError : app.writeError) || 200
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(status === 200
      ? { ok: true, data: read ? app.capabilities : { saved: true } }
      : { ok: false, error: { code: 'TEST_ERROR', message: '拒绝' } }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  app.config = { apiKey, baseUrl: 'http://127.0.0.1:' + server.address().port }
  return app
}

for (const [label,request] of [['CLI',cli], ['MCP',mcp]]) {
  test(label + ' 根据当前账号的能力选择团队或原生接口，不缓存权限', async t => {
    const app = await bridge(t)
    for (const [method,path,body,action,args] of routes) {
      app.capabilities = { apiVersion: 1, management }
      await request(app.config, path, { method, body })
      assert.deepEqual(app.requests.splice(0), [['GET',caps,null],['POST',extension+action,args]])
      app.capabilities = { apiVersion: 1, management: [] }
      await request(app.config, path, { method, body })
      assert.deepEqual(app.requests.splice(0), [['GET',caps,null],[method,path,body]])
    }
    await request(app.config, '/v1/ip-proxies/p', { method: 'PATCH', body: { remark: '保留原生' } })
    await request(app.config, '/v1/groups')
    assert.deepEqual(app.requests, [['PATCH','/v1/ip-proxies/p',{ remark: '保留原生' }],['GET','/v1/groups',null]])
  })

  test(label + ' 兼容旧版，权限撤销、能力查询失败和写入结果不明不尝试其他接口', async t => {
    const app = await bridge(t)
    const run = () => request(app.config, '/v1/groups/g', { method: 'DELETE', body: { confirm: true } })
    for (const readError of [404,0]) {
      app.capabilities = { apiVersion: 1 }
      app.readError = readError
      await run()
      assert.deepEqual(app.requests.splice(0), [['GET',caps,null],['DELETE','/v1/groups/g',{ confirm: true }]])
    }
    for (const readError of [403,503,0]) {
      app.readError = readError
      app.capabilities = { apiVersion: 1, management: ['move_ip_proxies'] }
      await assert.rejects(run)
      assert.deepEqual(app.requests.splice(0), [['GET',caps,null]])
    }
    app.capabilities = { apiVersion: 1, management }
    for (const status of [403,404,409,500]) {
      app.writeError = status
      await assert.rejects(run, { httpStatus: status })
      assert.deepEqual(app.requests.splice(0), [['GET',caps,null],['POST',extension+'delete_group',{ id: 'g', confirm: true }]])
    }
  })
}

test('真实 CLI 参数和 MCP stdio 工具通过同一分派，使用独立的测试配置', async t => {
  const app = await bridge(t)
  const home = await mkdtemp(join(tmpdir(), 'yc-management-'))
  t.after(() => rm(home, { force: true, recursive: true }))
  await mkdir(join(home,'.yongcun'))
  await writeFile(join(home,'.yongcun/config.json'),JSON.stringify(app.config))
  const run = (kind,args,stdin='') => new Promise((resolve,reject) => {
    const script = fileURLToPath(new URL('../yongcun-'+kind+'/src/index.mjs',import.meta.url))
    const env = { ...process.env, HOME: home, USERPROFILE: home }
    delete env.YONGCUN_BASE_URL
    delete env.YONGCUN_API_KEY
    const child = spawn(process.execPath, [script,...args], { env,timeout: 10000 })
    let output = ''
    child.stdout.setEncoding('utf8').on('data', data => { output += data })
    child.on('error',reject)
    child.on('close',code => code === 0 ? resolve(output) : reject(Error(kind+' failed')))
    child.stdin.end(stdin)
  })
  await run('cli',['accounts','move-group','a','--group','g','--json'])
  const input = { jsonrpc:'2.0', id:1, method:'tools/call',
    params:{ name:'yongcun_update_ip_proxy', arguments:{ id:'p',groupId:'g',remark:'备注' } } }
  assert.equal(JSON.parse(await run('mcp',[],JSON.stringify(input)+'\n')).result.isError,undefined)
  assert.deepEqual(app.requests,[
    ['GET',caps,null],['POST',extension+'move_account_group',{ accountId:'a', groupId:'g' }],
    ['GET',caps,null],['POST',extension+'update_ip_proxy',{ id:'p',groupId:'g',remark:'备注' }]
  ])
})
