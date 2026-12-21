import test from 'node:test'
import assert from 'node:assert/strict'
import {creation} from '../yongcun-cli/src/creation.mjs'
import {runAgent} from '../yongcun-cli/src/agent.mjs'

const tools = Object.fromEntries(creation.map(tool=>[tool.name.slice('creation_'.length), tool]))
const examples = {
  catalog:{kind:'skills'},history:{},material:{id:'demo'},result:{id:'demo'},review:{body:'示例正文'},
  article:{title:'标题',prompt:'写作'},layout:{body:'排版'},titles:{title:'标题'},
  image:{prompt:'示意图'},video:{prompt:'视频'},video_status:{id:'demo'},
  comic:{step:'outline',projectId:'demo'},rewrite:{id:'demo'},extract:{url:'https://mp.weixin.qq.com/s/example'},
  export:{kind:'article',id:'demo',format:'txt'},save:{kind:'persona',name:'作者',text:'善用细节'}
}
const model = {profileId:'demo',model:'demo'}
test('创作工具各自映射到固定路径，省略 execute 时只预览',async()=>{
  assert.deepEqual(Object.keys(tools).sort(),Object.keys(examples).sort())
  for (const [action,tool] of Object.entries(tools)) {
    assert.equal(tool.inputSchema.additionalProperties,false)
    const args = {...(tool.inputSchema.properties.model && model),...examples[action]}
    const answer = await tool.run(args, async (path,options)=>{
      assert.equal(path,'/v1/yongcun/creation/'+action)
      assert.deepEqual(options,{method:'POST',body:args})
      assert.equal(options.body.execute,undefined)
      return 'fixture'
    })
    assert.equal(answer,'fixture')
  }
})
test('受限输入和缺失执行编号均在发出请求前拒绝',async()=>{
  let calls=0
  for (const args of [{execute:true},{requestId:'?bad-key'},{execute:'true'},{templateIds:[]},
    {templateIds:['a'],skillId:'b'},{templateIds:['a'],chainId:'b'},{owner:'other'},
    {file:'/tmp'},{imageIds:['a',false]},{url:'https://invalid.example'}, {model:''}]) {
    await assert.rejects(tools.article.run({...examples.article,...model,...args},()=>calls++))
  }
  await assert.rejects(tools.history.run({page:0},()=>calls++))
  await assert.rejects(tools.review.run({body:' '},()=>calls++))
  assert.equal(calls,0)
})
test('执行编号完整交给本机认证通道，不重试未知结果',async()=>{
  const args={...examples.article,...model,execute:true,requestId:'intent_001'}
  let calls=0
  await assert.rejects(tools.article.run(args,(_,opts)=>{
    calls++
    assert.deepEqual(opts.body,args)
    throw Error('unknown')
  }),/unknown/)
  assert.equal(calls,1)
})
test('创作指南所有示例都能通过 CLI 与 MCP 的公共参数校验，只示范预览或查询', async()=>{
  const {readFile}=await import('node:fs/promises')
  const doc=await readFile(new URL('../yongcun-agent/references/creation.md',import.meta.url),'utf8')
  const examples=[...doc.matchAll(/^yongcun agent (creation_\w+) --input '([^'\n]+)'$/gm)]
  assert.ok(examples.length>=8)
  for (const [,name,json] of examples) {
    let called=false
    await runAgent(name,JSON.parse(json),(path,{body})=>{
      called=true
      assert.ok(path.startsWith('/v1/yongcun/creation/'))
      assert.notEqual(body.execute,true)
      if (name === 'creation_rewrite') assert.equal(body.strategy ?? 'auto','auto')
    })
    assert.ok(called)
  }
  for(const t of creation)assert.ok(doc.includes('`'+t.name+'`'))
})

const supported = {apiVersion: 1, creation: ['rewrite_text']}
const rewrite = (args, request) => runAgent('rewrite_text', args, request)
test('正文降 AI 在能力探测前拒绝空白、超长、越权及不完整的执行参数', async () => {
  let calls = 0
  for (const fields of [
    {text: null}, {text: ' \n\t'}, {text: '甲'.repeat(29999) + '🌿'}, {title: '题'.repeat(201)},
    {title: '一\n二'}, {title: '一\r二'}, {title: '一\u2028二'}, {strategy: 'fast'},
    {title: '一\u0000二'}, {text: '未配对\ud800'}, {text: '\u0007测试'},
    {execute: true}, {execute: 'true'}, {requestId: 'short'}, {requestId: 'x'.repeat(97)},
    {requestId: 'request:1'}, {id: 'article'}, {apiKey: 'never'}, {owner: 1}, {profileId: 'other'}
  ]) await assert.rejects(rewrite({text: '正文', ...fields}, () => ++calls))
  await assert.rejects(rewrite({}, () => ++calls))
  assert.equal(calls, 0)
})

test('只有当前账号能力列表明确包含 rewrite_text 才发送正文，不回退到已有成稿改写', async () => {
  for (const data of [{}, {apiVersion: 1, creation: ['rewrite']}, {apiVersion: 1, creation: 'rewrite_text'},
    {...supported, apiVersion: 2}]) {
    const calls = []
    await assert.rejects(rewrite({text: '正文'}, (path, options) => {
      calls.push([path, options?.body])
      return data
    }), /2\.3\.0 第 01 包/)
    assert.deepEqual(calls, [['/v1/yongcun/capabilities', undefined]])
  }
})

test('正文降 AI 忽略未声明的返回字段，预览不回显原文，确认方式由桌面端返回', async () => {
  for (const confirmation of ['ask','auto']) {
    const args = {text: '甲'.repeat(29998) + '🌿', title: '题'.repeat(200), strategy: 'segmented'}
    const expected = {preview: true, action: 'rewrite_text', title: args.title, strategy: args.strategy,
      confirmation, characters: 30000, priceCents: 5, requires: confirmation === 'ask'
        ? ['execute','requestId','localConfirmation'] : ['execute','requestId']}
    const result = await rewrite(args, (path, options) => {
      if (!options) return supported
      assert.equal(path, '/v1/yongcun/creation/rewrite_text')
      assert.deepEqual(options, {method: 'POST', body: args})
      return {...expected, text: args.text, apiKey: 'never'}
    })
    assert.deepEqual(result, expected)
  }
})

test('正文降 AI 结果不明不自动重试，只能使用同号原参数重查，拒收错误编号', async () => {
  const args = {text: '未公开内容', strategy: 'auto', execute: true, requestId: 'r'.repeat(96)}
  const success = {status: 'succeeded', strategy: 'auto', title: '', text: '已完成', requestId: args.requestId, priceCents: 5}
  const bodies = []
  const request = async (_, options) => {
    if (!options) return supported
    bodies.push({...options.body})
    if (bodies.length === 1) throw Error('timeout ' + args.text)
    return {...success, replayed: true, apiKey: 'never'}
  }
  await assert.rejects(rewrite(args, request), /同一 requestId 和原参数/)
  assert.deepEqual(bodies, [args])
  assert.deepEqual(await rewrite({...args}, request), success)
  assert.deepEqual(bodies, [args, args])
  for (const result of [null, {...success, text: ' '}, {...success, requestId: 'different'}]) {
    await assert.rejects(rewrite(args, (_, opts) => opts ? result : supported), /未确认/)
  }
})

test('正文降 AI 预览缺少费用、确认信息或策略不符即停止，服务拒绝、失败和结果未明分别提示', async () => {
  const args = {text: '未公开内容'}
  for (const preview of [{strategy: 'auto', confirmation: 'ask'}, {strategy: 'auto', priceCents: 5},
    {strategy: 'segmented', confirmation: 'ask', priceCents: 5}]) {
    await assert.rejects(rewrite(args, (_, opts) => opts
      ? {preview: true, action: 'rewrite_text', characters: args.text.length, ...preview} : supported), /预览无效/)
  }
  for (const [code, expected] of Object.entries({
    REWRITE_DISABLED: /开启/, REWRITE_NOT_APPROVED: /未开通/, REWRITE_BALANCE: /余额不足/,
    REWRITE_INVALID: /核对/, REWRITE_FAILED: /已释放/, REWRITE_UNCONFIRMED: /同一 requestId/,
    REWRITE_REQUEST_CHANGED: /原账号/, REWRITE_RESULT_INVALID: /可能已扣费/, REQUEST_CONFLICT: /正在处理/,
    CANCELLED: /已取消/
  })) {
    await assert.rejects(rewrite({...args, execute: true, requestId: 'intent_1'}, (_, opts) => {
      if (!opts) return supported
      throw Object.assign(Error(args.text), {code})
    }), error => expected.test(error.message) && !error.message.includes(args.text))
  }
})

test('CLI、MCP 和综合 Skill 的正文示例均可直接整篇预览', async () => {
  const {readFile} = await import('node:fs/promises')
  for (const doc of ['yongcun-cli/README.md','yongcun-mcp/README.md','yongcun-agent/references/creation.md']) {
    const source = await readFile(new URL('../' + doc, import.meta.url), 'utf8')
    const example = source.split('## 正文降 AI')[1].split('```json')[1].split('```')[0]
    const args = JSON.parse(example)
    assert.equal(args.execute, undefined)
    const preview = await rewrite(args, (_, opts) => {
      if (!opts) return supported
      return {preview: true, action: 'rewrite_text', characters: opts.body.text.length, strategy: opts.body.strategy,
        confirmation: 'ask', priceCents: 5}
    })
    assert.equal(preview.strategy, 'auto', doc)
    assert.equal(preview.characters, args.text.length)
  }
})
