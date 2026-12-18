import { readFile } from 'node:fs/promises'
import { request } from '../client.mjs'
import { loadConfig } from '../config.mjs'
import {
  formatManuscriptsList,
  printJson,
  printKeyValue,
  printListMeta,
  printTable
} from '../format.mjs'
import { flagBool, flagInt, flagString } from '../parse-args.mjs'

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
export async function runManuscripts(ctx) {
  const sub = ctx.positional[0]
  if (sub === 'list') {
    await listManuscripts(ctx)
    return
  }
  if (sub === 'get') {
    await getManuscript(ctx)
    return
  }
  if (sub === 'import-paths') {
    await importManuscriptPaths(ctx)
    return
  }
  if (sub === 'import-links') {
    await importManuscriptLinks(ctx)
    return
  }
  if (sub === 'body-images') {
    await listManuscriptBodyImagesCmd(ctx)
    return
  }
  if (sub === 'set-cover') {
    await setManuscriptCover(ctx)
    return
  }
  if (sub === 'set-source-url') {
    await setManuscriptSourceUrlCmd(ctx)
    return
  }
  if (sub === 'set-summary') {
    await setManuscriptSummaryCmd(ctx)
    return
  }
  if (sub === 'insert-images') {
    await insertManuscriptImagesCmd(ctx)
    return
  }
  if (sub === 'typography') {
    await getManuscriptTypographyCmd(ctx)
    return
  }
  if (sub === 'set-typography') {
    await setManuscriptTypographyCmd(ctx)
    return
  }
  if (sub === 'themes') {
    await listManuscriptThemesCmd(ctx)
    return
  }
  if (sub === 'set-theme') {
    await setManuscriptThemeCmd(ctx)
    return
  }
  if (sub === 'delete') {
    await deleteManuscriptsCmd(ctx)
    return
  }
  throw new Error(
    '用法: yongcun manuscripts list|get|import-paths|import-links|body-images|set-cover|set-source-url|set-summary|insert-images|typography|set-typography|themes|set-theme|delete'
  )
}

/** @param {string} raw */
function parseCsvList(raw) {
  return raw
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
}

/** @param {{ imported?: Record<string, unknown>[], errors?: { path?: string, url?: string, message: string }[] }} data */
function printImportResult(data) {
  const imported = data.imported ?? []
  const errors = data.errors ?? []
  process.stdout.write(`导入成功 ${imported.length} 篇，失败 ${errors.length} 项\n`)
  if (imported.length > 0) {
    formatManuscriptsList(imported)
  }
  for (const err of errors) {
    const target = err.path ?? err.url ?? '?'
    process.stdout.write(`  ✗ ${target}: ${err.message}\n`)
  }
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function importManuscriptPaths(ctx) {
  const pathsRaw = flagString(ctx.flags, 'paths')
  if (!pathsRaw) {
    throw new Error(
      '用法: yongcun manuscripts import-paths --paths <p1,p2,...> [--category <id>] [--theme <themeId>] [--strip-duplicate-title] [--strip-image-metadata] [--html-title-source fileName|titleOrH1] [--json]'
    )
  }

  /** @type {Record<string, unknown>} */
  const body = { paths: parseCsvList(pathsRaw) }
  const categoryId = flagString(ctx.flags, 'category')
  if (categoryId !== undefined) body.categoryId = categoryId
  const themeId = flagString(ctx.flags, 'theme')
  if (themeId !== undefined) body.themeId = themeId
  if (flagBool(ctx.flags, 'strip-duplicate-title')) {
    body.stripDuplicateTitleEnabled = true
  }
  if (flagBool(ctx.flags, 'strip-image-metadata')) {
    body.stripImageMetadataEnabled = true
  }
  const htmlTitleSource = flagString(ctx.flags, 'html-title-source')
  if (htmlTitleSource !== undefined) {
    body.htmlTitleSource = htmlTitleSource
  }

  const config = await loadConfig()
  const data = /** @type {{ imported: Record<string, unknown>[], errors: { path: string, message: string }[] }} */ (
    await request(config, '/v1/manuscripts/import-paths', { method: 'POST', body })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printImportResult(data)
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function importManuscriptLinks(ctx) {
  const urlsRaw = flagString(ctx.flags, 'urls')
  if (!urlsRaw) {
    throw new Error(
      '用法: yongcun manuscripts import-links --urls <u1,u2,...> [--category <id>] [--theme <themeId>] [--json]'
    )
  }

  /** @type {Record<string, unknown>} */
  const body = { urls: parseCsvList(urlsRaw) }
  const categoryId = flagString(ctx.flags, 'category')
  if (categoryId !== undefined) body.categoryId = categoryId
  const themeId = flagString(ctx.flags, 'theme')
  if (themeId !== undefined) body.themeId = themeId

  const config = await loadConfig()
  const data = /** @type {{ imported: Record<string, unknown>[], errors: { url: string, message: string }[] }} */ (
    await request(config, '/v1/manuscripts/import-links', { method: 'POST', body })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printImportResult(data)
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function listManuscripts(ctx) {
  const config = await loadConfig()
  const data = /** @type {{ items: Record<string, unknown>[], total: number, page: number, pageSize: number }} */ (
    await request(config, '/v1/manuscripts', {
      query: {
        categoryId: flagString(ctx.flags, 'category'),
        q: flagString(ctx.flags, 'q'),
        assigned: flagString(ctx.flags, 'assigned'),
        saved: flagString(ctx.flags, 'saved'),
        cover: flagString(ctx.flags, 'cover'),
        sourceUrl: flagString(ctx.flags, 'source-url') ?? flagString(ctx.flags, 'sourceUrl'),
        summary: flagString(ctx.flags, 'summary'),
        page: flagInt(ctx.flags, 'page'),
        pageSize: flagInt(ctx.flags, 'page-size') ?? flagInt(ctx.flags, 'pageSize')
      }
    })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  formatManuscriptsList(data.items ?? [])
  printListMeta(data)
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function getManuscript(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun manuscripts get <id> [--include content]')
  }

  const config = await loadConfig()
  const include = flagString(ctx.flags, 'include')
  const data = await request(config, `/v1/manuscripts/${encodeURIComponent(id)}`, {
    query: include ? { include } : undefined
  })

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}

const SET_COVER_USAGE =
  '用法: yongcun manuscripts set-cover <id> (--file <abs-path>|--url <http(s)-url>|--body-image <n>|--clear) [--strip-image-metadata] [--json]；--file / --url / --body-image / --clear 互斥且须指定其一；--body-image 为正文第 n 张图片（1 起，见 body-images）'

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function listManuscriptBodyImagesCmd(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun manuscripts body-images <id> [--json]')
  }

  const config = await loadConfig()
  const data = /** @type {{ images: { index: number, kind: string, src: string }[] }} */ (
    await request(config, `/v1/manuscripts/${encodeURIComponent(id)}/body-images`)
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  if (data.images.length === 0) {
    process.stdout.write('正文中没有可作封面的图片\n')
    return
  }
  process.stdout.write(`正文图片 ${data.images.length} 张\n`)
  for (const image of data.images) {
    process.stdout.write(`  ${image.index}. [${image.kind === 'url' ? '网络' : '本地'}] ${image.src}\n`)
  }
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function setManuscriptCover(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error(SET_COVER_USAGE)
  }

  const filePath = flagString(ctx.flags, 'file')
  const url = flagString(ctx.flags, 'url')
  const bodyImageRaw = ctx.flags['body-image']
  const clear = flagBool(ctx.flags, 'clear')
  const modeCount =
    Number(filePath !== undefined) +
    Number(url !== undefined) +
    Number(bodyImageRaw !== undefined) +
    Number(clear)
  const stripImageMetadataEnabled = flagBool(ctx.flags, 'strip-image-metadata')

  if (modeCount !== 1) {
    throw new Error(SET_COVER_USAGE)
  }

  /** @type {Record<string, unknown>} */
  let body
  if (clear) {
    body = { source: 'clear' }
  } else if (bodyImageRaw !== undefined) {
    const bodyImageIndex = flagInt(ctx.flags, 'body-image')
    if (bodyImageIndex === undefined || !Number.isInteger(bodyImageIndex) || bodyImageIndex < 1) {
      throw new Error('--body-image 须为 ≥1 的整数（正文第几张图片）')
    }
    body = { source: 'body', bodyImageIndex, stripImageMetadataEnabled }
  } else if (url !== undefined) {
    if (!url.trim()) {
      throw new Error('url 不能为空')
    }
    body = { source: 'url', url: url.trim() }
  } else {
    if (!filePath?.trim()) {
      throw new Error('file 路径不能为空')
    }
    body = { source: 'local', filePath: filePath.trim(), stripImageMetadataEnabled }
  }

  const config = await loadConfig()
  const data = /** @type {{ coverUrl: string | null }} */ (
    await request(config, `/v1/manuscripts/${encodeURIComponent(id)}/cover`, {
      method: 'PUT',
      body
    })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  if (data.coverUrl === null) {
    process.stdout.write('封面已清除\n')
  } else {
    process.stdout.write(`封面已设置: ${data.coverUrl}\n`)
  }
}

const SET_SOURCE_URL_USAGE =
  '用法: yongcun manuscripts set-source-url <id> (--url <http(s)-url>|--clear) [--json]；--url / --clear 互斥且须指定其一'

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function setManuscriptSourceUrlCmd(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error(SET_SOURCE_URL_USAGE)
  }

  const url = flagString(ctx.flags, 'url')
  const clear = flagBool(ctx.flags, 'clear')
  const modeCount = Number(url !== undefined) + Number(clear)

  if (modeCount !== 1) {
    throw new Error(SET_SOURCE_URL_USAGE)
  }

  /** @type {Record<string, unknown>} */
  let body
  if (clear) {
    body = { source: 'clear' }
  } else {
    if (!url?.trim()) {
      throw new Error('url 不能为空')
    }
    body = { source: 'url', url: url.trim() }
  }

  const config = await loadConfig()
  const data = /** @type {{ sourceUrl: string | null }} */ (
    await request(config, `/v1/manuscripts/${encodeURIComponent(id)}/source-url`, {
      method: 'PUT',
      body
    })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  if (data.sourceUrl === null) {
    process.stdout.write('原文链接已清除\n')
  } else {
    process.stdout.write(`原文链接已设置: ${data.sourceUrl}\n`)
  }
}

const SET_SUMMARY_USAGE =
  '用法: yongcun manuscripts set-summary <id> (--text <摘要>|--clear) [--json]；--text / --clear 互斥且须指定其一'

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function setManuscriptSummaryCmd(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error(SET_SUMMARY_USAGE)
  }

  const text = flagString(ctx.flags, 'text')
  const clear = flagBool(ctx.flags, 'clear')
  const modeCount = Number(text !== undefined) + Number(clear)

  if (modeCount !== 1) {
    throw new Error(SET_SUMMARY_USAGE)
  }

  /** @type {Record<string, unknown>} */
  let body
  if (clear) {
    body = { source: 'clear' }
  } else {
    if (!text?.trim()) {
      throw new Error('text 不能为空')
    }
    body = { source: 'text', text: text.trim() }
  }

  const config = await loadConfig()
  const data = /** @type {{ summary: string | null }} */ (
    await request(config, `/v1/manuscripts/${encodeURIComponent(id)}/summary`, {
      method: 'PUT',
      body
    })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  if (data.summary === null) {
    process.stdout.write('摘要已清除\n')
  } else {
    process.stdout.write(`摘要已设置: ${data.summary}\n`)
  }
}

const INSERT_IMAGES_POSITIONS = new Set([
  'article_start',
  'article_end',
  'before_paragraph',
  'after_paragraph',
  'custom_after_paragraph'
])

const INSERT_IMAGES_POSITIONS_HINT =
  'position 须为 article_start、article_end、before_paragraph、after_paragraph 或 custom_after_paragraph'

const INSERT_IMAGES_USAGE =
  '用法: yongcun manuscripts insert-images <id> [--position article_start|article_end|before_paragraph|after_paragraph|custom_after_paragraph] [--paragraph-index <n>] [--paragraph-sequential] (--files <p1,p2,...>|--urls <u1,u2,...>|--payload-file <json>) [--json]；custom_after_paragraph 时 --paragraph-index 必填（插在第 N 段后，超出段落数落到文末），--paragraph-sequential 表示多张图依次插到第 N、N+1…段后；--files / --urls / --payload-file 三选一'

/** @param {unknown} raw */
function parseParagraphIndex(raw) {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1) {
    throw new Error('paragraphIndex 须为不小于 1 的整数（插在第 N 段之后）')
  }
  return raw
}

/** @param {unknown} raw */
function parseInsertImagesPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('--payload-file 须为 JSON 对象')
  }
  const payload = /** @type {Record<string, unknown>} */ (raw)
  const position = typeof payload.position === 'string' ? payload.position : 'article_start'
  if (!INSERT_IMAGES_POSITIONS.has(position)) {
    throw new Error(INSERT_IMAGES_POSITIONS_HINT)
  }
  let paragraphIndex
  let paragraphSequential
  if (position === 'custom_after_paragraph') {
    paragraphIndex = parseParagraphIndex(payload.paragraphIndex)
    if (payload.paragraphSequential !== undefined && typeof payload.paragraphSequential !== 'boolean') {
      throw new Error('paragraphSequential 须为 boolean（true 表示多张图依次插到第 N、N+1…段后）')
    }
    paragraphSequential = payload.paragraphSequential === true ? true : undefined
  }
  if (!Array.isArray(payload.images) || payload.images.length === 0) {
    throw new Error('images 须为非空数组')
  }
  /** @type {Array<{ source: 'local', filePath: string } | { source: 'url', url: string }>} */
  const images = []
  for (const item of payload.images) {
    if (!item || typeof item !== 'object') {
      throw new Error('images 元素格式无效')
    }
    const row = /** @type {Record<string, unknown>} */ (item)
    if (row.source === 'local') {
      if (typeof row.filePath !== 'string' || !row.filePath.trim()) {
        throw new Error('images[].filePath 必填')
      }
      images.push({ source: 'local', filePath: row.filePath.trim() })
      continue
    }
    if (row.source === 'url') {
      if (typeof row.url !== 'string' || !row.url.trim()) {
        throw new Error('images[].url 必填')
      }
      images.push({ source: 'url', url: row.url.trim() })
      continue
    }
    throw new Error('images[].source 须为 local 或 url')
  }
  return { position, images, paragraphIndex, paragraphSequential }
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function insertManuscriptImagesCmd(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error(INSERT_IMAGES_USAGE)
  }

  const payloadFile = flagString(ctx.flags, 'payload-file')
  const filesRaw = flagString(ctx.flags, 'files')
  const urlsRaw = flagString(ctx.flags, 'urls')
  const modeCount =
    Number(payloadFile !== undefined) + Number(filesRaw !== undefined) + Number(urlsRaw !== undefined)

  if (modeCount !== 1) {
    throw new Error(INSERT_IMAGES_USAGE)
  }

  /** @type {{ position: string, paragraphIndex?: number, paragraphSequential?: boolean, images: Array<{ source: 'local', filePath: string } | { source: 'url', url: string }> }} */
  let body
  if (payloadFile) {
    body = parseInsertImagesPayload(JSON.parse(await readFile(payloadFile, 'utf8')))
  } else {
    const position = flagString(ctx.flags, 'position') ?? 'article_start'
    if (!INSERT_IMAGES_POSITIONS.has(position)) {
      throw new Error(INSERT_IMAGES_POSITIONS_HINT)
    }
    let paragraphIndex
    let paragraphSequential
    if (position === 'custom_after_paragraph') {
      paragraphIndex = parseParagraphIndex(flagInt(ctx.flags, 'paragraph-index'))
      paragraphSequential = flagBool(ctx.flags, 'paragraph-sequential') ? true : undefined
    }
    if (filesRaw) {
      const paths = parseCsvList(filesRaw)
      if (paths.length === 0) throw new Error('files 不能为空')
      body = {
        position,
        paragraphIndex,
        paragraphSequential,
        images: paths.map((filePath) => ({ source: 'local', filePath }))
      }
    } else {
      const urls = parseCsvList(urlsRaw ?? '')
      if (urls.length === 0) throw new Error('urls 不能为空')
      body = {
        position,
        paragraphIndex,
        paragraphSequential,
        images: urls.map((url) => ({ source: 'url', url }))
      }
    }
  }

  const config = await loadConfig()
  const data = /** @type {{ contentWordCount: number }} */ (
    await request(config, `/v1/manuscripts/${encodeURIComponent(id)}/insert-images`, {
      method: 'PUT',
      body
    })
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  process.stdout.write(`配图已插入，正文字数: ${data.contentWordCount}\n`)
}

const TYPOGRAPHY_USAGE =
  '用法: yongcun manuscripts set-typography (<id>|--ids <id1,id2,...>) [--font-size 12|14|15|16|17|18|20|24] [--line-height 1|1.5|1.6|1.75|2|3|4|5] [--letter-spacing 0|0.5|1|2] [--align left|center|right|justify] [--indent <px>] [--margin-top <px>] [--margin-bottom <px>] [--payload-file <json>] [--json]；至少指定一项样式'

/** 与桌面端下拉档位一致：档位外的值写进正文后会在下次读取时被吸附掉 */
const TYPOGRAPHY_NUMBER_OPTIONS = {
  fontSizePx: [12, 14, 15, 16, 17, 18, 20, 24],
  lineHeight: [1, 1.5, 1.6, 1.75, 2, 3, 4, 5],
  letterSpacingPx: [0, 0.5, 1, 2],
  indentPx: [0, 8, 16, 24, 32, 40, 48],
  marginTopPx: [0, 8, 16, 24, 32, 40, 48],
  marginBottomPx: [0, 8, 16, 24, 32, 40, 48]
}

const TYPOGRAPHY_NUMBER_FIELDS = [
  ['font-size', 'fontSizePx'],
  ['line-height', 'lineHeight'],
  ['letter-spacing', 'letterSpacingPx'],
  ['indent', 'indentPx'],
  ['margin-top', 'marginTopPx'],
  ['margin-bottom', 'marginBottomPx']
]

const TYPOGRAPHY_ALIGNS = ['left', 'center', 'right', 'justify']

/** @param {Record<string, string | boolean>} flags */
function typographyFromFlags(flags) {
  /** @type {Record<string, unknown>} */
  const typography = {}

  for (const [flag, field] of TYPOGRAPHY_NUMBER_FIELDS) {
    const raw = flagString(flags, flag)
    if (raw === undefined) continue
    const options = TYPOGRAPHY_NUMBER_OPTIONS[field]
    const value = Number(raw)
    if (!Number.isFinite(value) || !options.includes(value)) {
      throw new Error(`--${flag} 须为 ${options.join(' / ')} 之一`)
    }
    typography[field] = value
  }

  const align = flagString(flags, 'align')
  if (align !== undefined) {
    if (!TYPOGRAPHY_ALIGNS.includes(align)) {
      throw new Error(`--align 须为 ${TYPOGRAPHY_ALIGNS.join(' / ')} 之一`)
    }
    typography.textAlign = align
  }

  return typography
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function getManuscriptTypographyCmd(ctx) {
  const id = ctx.positional[1]
  if (!id) {
    throw new Error('用法: yongcun manuscripts typography <id> [--json]')
  }

  const config = await loadConfig()
  const data = /** @type {{ typography: Record<string, unknown> }} */ (
    await request(config, `/v1/manuscripts/${encodeURIComponent(id)}/typography`)
  )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(data.typography)
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function setManuscriptTypographyCmd(ctx) {
  const idsRaw = flagString(ctx.flags, 'ids')
  const ids = idsRaw !== undefined ? parseCsvList(idsRaw) : ctx.positional.slice(1)
  if (ids.length === 0) {
    throw new Error(TYPOGRAPHY_USAGE)
  }

  const payloadFile = flagString(ctx.flags, 'payload-file')
  const typography = payloadFile
    ? JSON.parse(await readFile(payloadFile, 'utf8'))
    : typographyFromFlags(ctx.flags)

  if (!typography || typeof typography !== 'object' || Object.keys(typography).length === 0) {
    throw new Error(TYPOGRAPHY_USAGE)
  }

  const config = await loadConfig()
  const data =
    /** @type {{ updated: { id: string, contentWordCount: number }[], errors: { id: string, message: string }[] }} */ (
      await request(config, '/v1/manuscripts/typography', {
        method: 'PUT',
        body: { manuscriptIds: ids, typography }
      })
    )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  const updated = data.updated ?? []
  const errors = data.errors ?? []
  process.stdout.write(`已设置 ${updated.length} 篇稿件样式，失败 ${errors.length} 项\n`)
  for (const err of errors) {
    process.stdout.write(`  ✗ ${err.id}: ${err.message}\n`)
  }
}

/** @param {{ flags: Record<string, string | boolean> }} ctx */
async function listManuscriptThemesCmd(ctx) {
  const config = await loadConfig()
  const data =
    /** @type {{ items: { id: string, title: string, themeColor: string }[], total: number }} */ (
      await request(config, '/v1/manuscript-themes')
    )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printTable(
    ['ID', '名称'],
    (data.items ?? []).map((item) => [item.id, item.title])
  )
  process.stdout.write(`共 ${data.total ?? data.items?.length ?? 0} 个排版主题\n`)
}

const SET_THEME_USAGE =
  '用法: yongcun manuscripts set-theme (<id>|--ids <id1,id2,...>) (--theme <themeId>|--clear) [--json]；--theme / --clear 互斥且须指定其一'

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function setManuscriptThemeCmd(ctx) {
  const id = ctx.positional[1]
  const idsRaw = flagString(ctx.flags, 'ids')
  if (Boolean(id) === Boolean(idsRaw)) {
    throw new Error(SET_THEME_USAGE)
  }

  const themeRaw = flagString(ctx.flags, 'theme')
  const clear = flagBool(ctx.flags, 'clear')
  const modeCount = Number(themeRaw !== undefined) + Number(clear)
  if (modeCount !== 1) {
    throw new Error(SET_THEME_USAGE)
  }
  if (themeRaw !== undefined && !themeRaw.trim()) {
    throw new Error('theme 不能为空')
  }
  const themeId = themeRaw?.trim()

  const config = await loadConfig()

  if (id) {
    /** @type {Record<string, unknown>} */
    const body = clear ? { source: 'clear' } : { source: 'theme', themeId }
    const data = /** @type {{ themeId: string | null }} */ (
      await request(config, `/v1/manuscripts/${encodeURIComponent(id)}/theme`, {
        method: 'PUT',
        body
      })
    )

    if (flagBool(ctx.flags, 'json')) {
      printJson(data)
      return
    }

    if (data.themeId === null) {
      process.stdout.write('排版主题已清除\n')
    } else {
      process.stdout.write(`排版主题已设置: ${data.themeId}\n`)
    }
    return
  }

  const ids = parseCsvList(idsRaw ?? '')
  if (ids.length === 0) {
    throw new Error(SET_THEME_USAGE)
  }

  const data =
    /** @type {{ updated: { id: string, themeId: string | null }[], errors: { id: string, message: string }[] }} */ (
      await request(config, '/v1/manuscripts/theme', {
        method: 'PUT',
        body: { manuscriptIds: ids, themeId: clear ? null : themeId }
      })
    )

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  const updated = data.updated ?? []
  const errors = data.errors ?? []
  const action = clear ? '清除' : '设置'
  process.stdout.write(`已为 ${updated.length} 篇稿件${action}排版主题，失败 ${errors.length} 项\n`)
  for (const err of errors) {
    process.stdout.write(`  ✗ ${err.id}: ${err.message}\n`)
  }
}

const DELETE_USAGE =
  '用法: yongcun manuscripts delete (<id>|--ids <id1,id2,...>) --confirm [--json]'

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function deleteManuscriptsCmd(ctx) {
  const id = ctx.positional[1]
  const idsRaw = flagString(ctx.flags, 'ids')
  if (Boolean(id) === Boolean(idsRaw)) {
    throw new Error(DELETE_USAGE)
  }
  if (!flagBool(ctx.flags, 'confirm')) {
    throw new Error('须 --confirm')
  }

  const config = await loadConfig()
  if (id) {
    const data = await request(config, `/v1/manuscripts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: { confirm: true }
    })
    if (flagBool(ctx.flags, 'json')) {
      printJson(data)
      return
    }
    printKeyValue(/** @type {Record<string, unknown>} */ (data))
    return
  }

  const ids = parseCsvList(idsRaw ?? '')
  if (ids.length === 0) {
    throw new Error(DELETE_USAGE)
  }
  const data = /** @type {{ deleted: string[], missing: string[] }} */ (
    await request(config, '/v1/manuscripts/delete', {
      method: 'POST',
      body: { ids, confirm: true }
    })
  )
  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }
  const missing = data.missing ?? []
  process.stdout.write(`已删除 ${data.deleted?.length ?? 0} 篇稿件`)
  if (missing.length > 0) {
    process.stdout.write(`，未找到 ${missing.length} 篇（${missing.join(', ')}）`)
  }
  process.stdout.write('\n')
}
