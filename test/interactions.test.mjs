import { test } from 'node:test'
import assert from 'node:assert/strict'
import { interactions } from '../yongcun-cli/src/interactions.mjs'

const byName = new Map(interactions.map(tool => [tool.name, tool]))
const samples = {
  comments_preview: { accountIds: ['a', 'b'], count: 2, content: '测试文案' },
  comments_execute: { previewId: 'once', confirm: true },
  comments_list: { accountId: 'a', status: 'partial' },
  comments_details: { taskId: 't', accountId: 'a' },
  comments_open: { taskId: 't', itemId: 'i', confirm: true },
  manuscripts_inspect: { type: 'note', saved: false, missing: 'cover' },
  manuscripts_plan: { accountIds: ['a', 'b'], perAccount: 3, order: 'length' },
  manuscripts_covers: { manuscriptIds: ['m1', 'm2'], imageIndex: 2, confirm: true },
  pictures_plan: { manuscriptIds: ['m1', 'm2'], segments: [4, 20], order: 'cycle', confirm: true },
  pictures_apply: { previewId: 'once', confirm: true },
  pictures_undo: { batchId: 'batch', confirm: true },
  tasks_cleanup_preview: { accountId: 'a', taskIds: ['d1'] },
  tasks_retry_check: { kind: 'publish', taskIds: ['p1'] },
  themes_list: {},
  themes_apply: { manuscriptIds: ['m1', 'm2'], themeId: 'clear', confirm: true }
}

test('每个互动工具都有唯一固定路径和明确参数', async () => {
  assert.equal(byName.size, interactions.length)
  assert.deepEqual([...byName.keys()].sort(), Object.keys(samples).sort())
  for (const [name, args] of Object.entries(samples)) {
    const tool = byName.get(name)
    assert.equal(tool.inputSchema.additionalProperties, false)
    const result = await tool.run(args, async (path, options) => {
      assert.equal(path, '/v1/yongcun/interactions/' + name)
      assert.deepEqual(options, { method: 'POST', body: args })
      return { mocked: true }
    })
    assert.equal(result.mocked, true)
  }
})

test('留言的两种预览范围互斥，预览不会创建留言任务', async () => {
  let calls = 0
  const preview = args => byName.get('comments_preview').run(args, async path => {
    calls++
    assert.equal(path, '/v1/yongcun/interactions/comments_preview')
  })
  for (const invalid of [{}, { count: 1 }, { accountIds: ['a'] },
    { publishTaskIds: ['p'], count: 1 }, { ...samples.comments_preview, publishTaskIds: ['p'] }]) {
    await assert.rejects(preview(invalid))
  }
  await preview(samples.comments_preview)
  await preview({ publishTaskIds: ['published'] })
  assert.equal(calls, 2)
})

test('未确认、额外字段及失败回退都不能触发写入或打开页面', async () => {
  let calls = 0
  for (const [name, args] of Object.entries(samples)) {
    const request = async () => { calls++; throw Error('结果不明') }
    const run = params => byName.get(name).run(params, request)
    await assert.rejects(run({ ...args, owner: 'unexpected' }))
    if (!args.confirm) continue
    for (const confirm of [false, 'true', 1, null, undefined]) await assert.rejects(run({ ...args, confirm }))
    await assert.rejects(run(args), /结果不明/)
  }
  assert.equal(calls, 7)
})
