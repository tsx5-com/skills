/** @param {unknown} data */
export function printJson(data) {
  process.stdout.write(`${JSON.stringify(data, null, 2)}\n`)
}

/**
 * @param {string[]} headers
 * @param {string[][]} rows
 */
export function printTable(headers, rows) {
  if (rows.length === 0) {
    process.stdout.write('(无数据)\n')
    return
  }

  const widths = headers.map((header, index) =>
    Math.max(header.length, ...rows.map((row) => String(row[index] ?? '').length))
  )

  const line = (cells) => cells.map((cell, i) => String(cell ?? '').padEnd(widths[i])).join('  ')
  process.stdout.write(`${line(headers)}\n`)
  process.stdout.write(`${widths.map((w) => '-'.repeat(w)).join('  ')}\n`)
  for (const row of rows) {
    process.stdout.write(`${line(row)}\n`)
  }
}

/** @param {Record<string, unknown>} item */
export function printKeyValue(item) {
  for (const [key, value] of Object.entries(item)) {
    if (value === undefined) continue
    if (typeof value === 'object' && value !== null) {
      process.stdout.write(`${key}: ${JSON.stringify(value)}\n`)
    } else {
      process.stdout.write(`${key}: ${value}\n`)
    }
  }
}

/** @param {{ items?: unknown[], total?: number, page?: number, pageSize?: number }} result */
export function printListMeta(result) {
  if (result.total !== undefined) {
    process.stdout.write(
      `\n共 ${result.total} 条（第 ${result.page ?? 1} 页，每页 ${result.pageSize ?? result.items?.length ?? 0} 条）\n`
    )
  }
}

/** @param {Array<Record<string, unknown>>} items */
export function formatAccountsList(items) {
  printTable(
    ['ID', '名称', '粉丝', '昨日阅读', '状态', '分组'],
    items.map((item) => [
      item.id,
      item.name,
      item.totalUsers,
      item.yesterdayRead,
      item.status,
      item.groupName ?? '-'
    ])
  )
}

/** @param {Array<Record<string, unknown>>} items */
export function formatManuscriptsList(items) {
  printTable(
    ['ID', '标题', '分类', '字数', '格式', '主题', '更新时间'],
    items.map((item) => [
      item.id,
      item.title,
      item.categoryName ?? '-',
      item.contentWordCount,
      item.contentFormat,
      item.themeId ?? '-',
      item.updatedAt
    ])
  )
}

/** @param {Array<Record<string, unknown>>} items */
export function formatDraftTasksList(items) {
  printTable(
    ['ID', '账号', '状态', '已发表', '创建时间', '完成时间'],
    items.map((item) => [
      item.id,
      item.accountName ?? item.accountId,
      item.status,
      item.isPublished ? '是' : '否',
      item.createdAt,
      item.completedAt ?? '-'
    ])
  )
}

/** @param {Array<Record<string, unknown>>} items */
export function formatPublishTasksList(items) {
  printTable(
    ['ID', '账号', '标题', '模式', '状态', '创建时间'],
    items.map((item) => [
      item.id,
      item.accountName ?? item.accountId,
      item.draftTitle,
      item.publishMode,
      item.status,
      item.createdAt
    ])
  )
}

/** @param {Array<Record<string, unknown>>} items */
export function formatCommentTasksList(items) {
  printTable(
    ['ID', '留言', '篇数', '状态', '精选', '置顶', '创建时间'],
    items.map((item) => {
      const itemList = /** @type {unknown[]} */ (item.items)
      const content = String(item.content ?? '')
      const preview =
        content.length > 24 ? `${content.slice(0, 24)}…` : content
      return [
        item.id,
        preview,
        Array.isArray(itemList) ? itemList.length : 0,
        item.status,
        item.electEnabled ? '是' : '否',
        item.topEnabled ? '是' : '否',
        item.createdAt
      ]
    })
  )
}

/** @param {Array<Record<string, unknown>>} items */
export function formatGroupsList(items) {
  printTable(
    ['ID', '名称', '账号数', '系统', '颜色'],
    items.map((item) => [
      item.id,
      item.name,
      item.accountCount ?? '-',
      item.isSystem ? '是' : '否',
      item.color
    ])
  )
}

/** @param {Array<Record<string, unknown>>} items */
export function formatTagsList(items) {
  printTable(
    ['ID', '名称', '账号数', '颜色'],
    items.map((item) => [item.id, item.name, item.accountCount ?? '-', item.color])
  )
}

/** @param {Array<Record<string, unknown>>} items */
export function formatIpProxiesList(items) {
  printTable(
    ['ID', '标签', '主机', '状态', '延迟', '分组'],
    items.map((item) => [
      item.id,
      item.label,
      `${item.host}:${item.port}`,
      item.status,
      item.latency,
      item.groupName ?? '-'
    ])
  )
}

/** @param {Array<Record<string, unknown>>} items */
export function formatCategoriesList(items) {
  printTable(
    ['ID', '名称', '稿件数', '颜色'],
    items.map((item) => [
      item.id,
      item.name,
      item.manuscriptCount ?? '-',
      item.color
    ])
  )
}

/** @param {number | undefined} time */
function formatUnixTime(time) {
  if (time === undefined || time === null) return '-'
  const date = new Date(Number(time) * 1000)
  if (Number.isNaN(date.getTime())) return String(time)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${month}/${day} ${hours}:${minutes}`
}

/** @param {Array<Record<string, unknown>>} items */
export function formatMpDraftsList(items) {
  printTable(
    ['ID', '标题', '更新时间'],
    items.map((item) => {
      const draftItems = /** @type {Array<{ title?: string }> | undefined} */ (item.items)
      const title = draftItems?.[0]?.title ?? '-'
      return [item.id, title, formatUnixTime(/** @type {number | undefined} */ (item.time))]
    })
  )
}

/** @param {Array<Record<string, unknown>>} items */
export function formatMpPublishedList(items) {
  printTable(
    ['ID', '标题', '阅读', '点赞', '发表时间'],
    items.map((item) => [
      item.id,
      item.title,
      item.readNum ?? '-',
      item.likeNum ?? '-',
      formatUnixTime(/** @type {number | undefined} */ (item.time))
    ])
  )
}

/** @param {Array<Record<string, unknown>>} items */
export function formatMpImagesList(items) {
  printTable(
    ['ID', '名称', '分组', '大小', '上传时间'],
    items.map((item) => [
      item.id,
      item.name,
      item.groupId ?? '-',
      item.size ?? '-',
      formatUnixTime(/** @type {number | undefined} */ (item.time))
    ])
  )
}

/** @param {Array<Record<string, unknown>>} items */
export function formatEmployeesList(items) {
  printTable(
    ['ID', '用户名', '邮箱'],
    items.map((item) => [item.id, item.username, item.email])
  )
}

/** @param {Record<string, unknown>} status */
export function formatAuthStatus(health, status) {
  process.stdout.write(`Bridge: ${health?.status === 'up' ? '可达' : '异常'}\n`)
  process.stdout.write(`地址: ${status.port ? `http://127.0.0.1:${status.port}` : '(未知)'}\n`)
  process.stdout.write(`Bridge 版本: ${status.bridgeVersion ?? '-'}\n`)
  process.stdout.write(`已启用: ${status.enabled ? '是' : '否'}\n`)
  if (status.user) {
    process.stdout.write(`当前用户: ${status.user.username} (${status.user.id})\n`)
  } else {
    process.stdout.write('当前用户: 未登录\n')
  }
}
