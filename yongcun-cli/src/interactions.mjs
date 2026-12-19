// The desktop extension is authoritative. Never retry a write on a legacy route.
const id = { type: 'string', minLength: 1, maxLength: 128 }
const ids = maxItems => ({ type: 'array', items: id, uniqueItems: true, minItems: 1, maxItems })
const count = maximum => ({ type: 'integer', minimum: 1, maximum })
const choice = (...values) => ({ type: 'string', enum: values })
const confirmed = { type: 'boolean', enum: [true], description: '用户已明确同意本次操作，永存还会要求本机确认。' }
const paging = { page: count(100000), pageSize: count(100) }
const filters = {
  categoryId: id,
  q: { type: 'string', maxLength: 100, description: '标题关键词' },
  type: { ...choice('all', 'article', 'note'), description: '全部、文章或贴图' },
  saved: { type: 'boolean' },
  assigned: { type: 'boolean' },
  missing: choice('cover', 'sourceUrl', 'summary', 'title', 'any')
}

function tool(name, description, properties, required = []) {
  return {
    name, description,
    inputSchema: { type: 'object', properties, required, additionalProperties: false },
    async run(args, request) {
      if (required.some(key => args[key] === undefined) ||
          Object.keys(args).some(key => !Object.hasOwn(properties, key)) ||
          (properties.confirm && args.confirm !== true)) throw new Error('请检查操作范围、必填参数和确认状态')
      if (name === 'comments_preview') {
        const latest = args.accountIds !== undefined && args.count !== undefined && args.publishTaskIds === undefined
        const tasks = args.publishTaskIds !== undefined && args.accountIds === undefined && args.count === undefined
        if (!latest && !tasks) throw new Error('请选择账号及篇数，或单独指定发表任务')
      }
      return request('/v1/yongcun/interactions/' + name, { method: 'POST', body: args })
    }
  }
}

export const interactions = [
  tool('comments_preview',
    '仅预览。按 accountIds 和 count 取每号最新 N 篇，或按 publishTaskIds 核实已发表结果。未到点、已留言等跳过，不补位。填写 content 才可得到 5 分钟内一次有效的 previewId。先展示全部目标、跳过原因和原文案。',
    { accountIds: ids(20), count: count(50), publishTaskIds: ids(50), content: { type: 'string', minLength: 1, maxLength: 600 } }),
  tool('comments_execute',
    '按刚确认的预览创建并立即执行真实留言任务。客户端再次核验范围、文章、账号和登录状态。超时或结果不明先查任务，禁止自动重试。',
    { previewId: id, confirm: confirmed }, ['previewId', 'confirm']),
  tool('comments_list', '分页列出可见账号的留言任务进度和逐项状态计数。可按账号和任务状态过滤。',
    { ...paging, accountId: id, status: choice('pending', 'running', 'success', 'partial', 'failed', 'cancelled') }),
  tool('comments_details', '按任务 ID 查询可见留言明细。可指定 accountId，返回文章标题、账号、执行状态及成功项 ID。',
    { ...paging, taskId: id, accountId: id }, ['taskId']),
  tool('comments_open', '经用户确认，在永存的公众号标签页打开已成功留言项所属账号的留言管理页。',
    { taskId: id, itemId: id, confirm: confirmed }, ['taskId', 'itemId', 'confirm']),
  tool('manuscripts_inspect',
    '按分类、文章或贴图、分配及存稿状态筛稿，检查标题、摘要、原文链接、封面。类型来源 fallback 是历史稿件缺少记录时的默认分类。',
    { ...filters, ...paging }),
  tool('manuscripts_plan',
    '只生成分配预览。默认取未分配、未存稿的稿件，按列表顺序、随机、分类交错或长短交错。经确认后需按返回的账号和稿件 ID 使用已有存稿工具，不能再次随机。',
    { ...filters, accountIds: ids(50), perAccount: count(20), order: choice('list', 'random', 'category', 'length') },
    ['accountIds', 'perAccount']),
  tool('manuscripts_covers', '确认后仅为无封面的稿件设置正文第 imageIndex 张图片为封面（从 1 起），缺图跳过。',
    { manuscriptIds: ids(30), imageIndex: count(999), confirm: confirmed }, ['manuscriptIds', 'imageIndex', 'confirm']),
  tool('pictures_plan',
    '仅预览配图。确认后，用户在永存按段落顺序选择 1 至 2 个本机图片文件夹。segments 从第 1 段起，每段对应一个目录，按轮用或随机方式选图。返回文件夹序号和图片序号，不传出本机路径或图片。',
    { manuscriptIds: ids(20), segments: { type: 'array', uniqueItems: true, items: count(9999), minItems: 1, maxItems: 2 },
      order: choice('cycle', 'random'), confirm: confirmed }, ['manuscriptIds', 'segments', 'confirm']),
  tool('pictures_apply',
    '确认后使用 5 分钟内的单次配图预览，在指定段落后插入图片。内容或图片预览发生变化时停止。结果不明时先核实，禁止自动重试。',
    { previewId: id, confirm: confirmed }, ['previewId', 'confirm']),
  tool('pictures_undo',
    '确认后撤销当前登录会话中最近一批 Agent 配图。仅恢复与保存后正文仍一致的稿件，跳过已修改项。',
    { batchId: id, confirm: confirmed }, ['batchId', 'confirm']),
  tool('tasks_cleanup_preview',
    '只读检查已结束未发表的存稿任务记录。列出共用草稿、发表关联和未结束等保护原因，不删除稿件、任务或公众号草稿。',
    { ...paging, accountId: id, taskIds: ids(100) }),
  tool('tasks_retry_check',
    '只读检查存稿、发表或留言任务的重试风险和已有重试状态。仅明确发生在提交前的错误列为候选，结果不明先人工核实，禁止自动重试。',
    { ...paging, kind: choice('draft', 'publish', 'comment'), accountId: id, taskIds: ids(100) }, ['kind']),
  tool('themes_list', '列出永存编辑器内置排版主题。ID 仅适用于 themes_apply，与旧版本主题工具分开使用。', {}),
  tool('themes_apply', '确认后对选定 HTML 稿件使用 themes_list 返回的主题 ID，或用 clear 移除永存编辑器主题。跳过贴图和已有原生主题的稿件。',
    { manuscriptIds: ids(30), themeId: id, confirm: confirmed }, ['manuscriptIds', 'themeId', 'confirm'])
]
