import test from 'node:test'
import assert from 'node:assert/strict'
import {creation} from '../yongcun-cli/src/creation.mjs'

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
  const {runAgent}=await import('../yongcun-cli/src/agent.mjs')
  const doc=await readFile(new URL('../yongcun-agent/references/creation.md',import.meta.url),'utf8')
  const examples=[...doc.matchAll(/^yongcun agent (creation_\w+) --input '([^'\n]+)'$/gm)]
  assert.ok(examples.length>=8)
  for (const [,name,json] of examples) {
    let called=false
    await runAgent(name,JSON.parse(json),(path,{body})=>{
      called=true
      assert.ok(path.startsWith('/v1/yongcun/creation/'))
      assert.notEqual(body.execute,true)
    })
    assert.ok(called)
  }
  for(const t of creation)assert.ok(doc.includes('`'+t.name+'`'))
})
