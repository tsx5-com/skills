// The client owns both the model configuration and the confirmation dialog.
// Deliberately no URLs for model endpoints, credentials, file paths or raw IPC calls.
const text = (maxLength, description) => ({type:'string', minLength:1, maxLength, description})
const choice = (...values) => ({type:'string', enum:values})
const integer = (minimum, maximum) => ({type:'integer',minimum,maximum})
const id = text(120, '使用目录或任务记录返回的 ID')
const ids = {type:'array',items:id,minItems:1,maxItems:8}
const page = integer(1,100000)
const kind = choice('models','skills','templates','prompts','personas','chains','comics','projects',
  'images','videos','materials','layouts','characters')
const body = text(30000, '纯文本或 Markdown 正文')
const title = text(100, '文章标题')
const prompt = text(30000, '创作要求')
const source = text(30000, '参考原文')
const model = {profileId:id,model:text(256,'已配置的模型名，先核对能力')}
const references = {imageIds:{...ids,description:'本机图片素材 ID，按给定顺序引用'}}
const rewriteStrategy = {
  ...choice('auto','segmented'),
  default: 'auto',
  description: 'auto 默认整篇改写。只有用户明确要求逐段或逐行时才选 segmented。保留段落仍用 auto。'
}
const common = {
  execute:{type:'boolean',default:false,description:'省略或 false 仅预览。用户授权后设为 true，在永存本机再次确认'},
  requestId:{...text(96,'执行必填。每个独立任务使用唯一编号，重查原任务不得更换'),minLength:8,pattern:'^[A-Za-z0-9_-]+$'}
}

const unavailable = '当前客户端或账号未开放正文降 AI。请检查权限并更新配套客户端，2.2.9 和 2.3.0 第 01 包不支持此功能。'
const unconfirmed = '正文降 AI 结果未确认。只可用同一 requestId 和原参数重查，禁止更换编号或自动重试。'
const rewriteErrors = new Map([
  ['REWRITE_DISABLED', '请在永存中开启 Agent 正文降 AI。'],
  ['REWRITE_NOT_APPROVED', '当前账号尚未开通降 AI 服务。'],
  ['REWRITE_BALANCE', '降 AI 服务余额不足。'],
  ['REWRITE_INVALID', '请核对降 AI 正文、标题和策略。'],
  ['REWRITE_FAILED', '降 AI 服务已确认失败，费用已释放。'],
  ['REWRITE_UNCONFIRMED', unconfirmed],
  ['REWRITE_REQUEST_CHANGED', '请核对原账号、请求编号和文章参数，禁止换号重试。'],
  ['REWRITE_RESULT_INVALID', '服务已完成，返回内容未通过校验，可能已扣费。请核对账单，勿重复提交。'],
  ['REQUEST_CONFLICT', '该编号的降 AI 请求正在处理，勿重复提交。'],
  ['CANCELLED', '已取消正文降 AI。'],
  ['MISSING_API_KEY', '请在本机终端使用 yongcun auth set-key 配置连接。'],
  ['UNAUTHORIZED', '请核对本机 Bridge 连接配置和登录状态。'],
  ['FORBIDDEN', '请核对当前账号的降 AI 权限和客户端锁定状态。']
])

// Bridge 错误可能含正文或凭据。保留 CLI 的退出码，只向调用方提供固定提示。
async function rewriteRequest(request, path, options) {
  try {
    return await request(path, options)
  } catch (error) {
    const message = rewriteErrors.get(error?.code) ?? (options?.body?.execute ? unconfirmed : '未能预览正文降 AI，请检查本机连接和服务权限。')
    if (!(error instanceof Error)) throw Error(message)
    error.message = message
    throw error
  }
}

// 粘贴的正文直接返回给用户，与按成稿 ID 保存新稿的 creation_rewrite 分开。
export const rewriteText = {
  name: 'rewrite_text',
  description: '对助手刚写的文章或用户给出的正文降 AI。默认将完整正文作为一个任务提交，仅在用户明确要求时逐段改写。成功每篇从主账号扣 0.05 元，直接展示返回的全文，不写稿库。默认仅预览，用户授权后用原参数加 execute=true 和唯一 requestId 执行。超时只可用原编号和原参数重查。禁止记录正文或传入凭据。',
  inputSchema: {
    type: 'object', required: ['text'], additionalProperties: false,
    properties: {
      text: {...text(30000, '待处理正文，最多 30000 个 UTF-16 代码单元'), pattern: '\\S'},
      title: {type: 'string', maxLength: 200, pattern: '^[^\\r\\n\\u2028\\u2029]*$', description: '可选单行标题'},
      strategy: rewriteStrategy,
      execute: {type: 'boolean', default: false, description: '默认预览。确认费用并取得授权后才可执行，是否弹窗以预览 confirmation 为准'},
      requestId: common.requestId
    }
  },
  async run(args, request) {
    if (args.execute && !args.requestId) throw Error('执行正文降 AI 须提供 requestId')
    if ([args.text, args.title ?? ''].some(value => /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ud800-\udfff]/u.test(value))) {
      throw Error('请清理正文和标题中的无效字符')
    }
    const caps = await rewriteRequest(request, '/v1/yongcun/capabilities')
    if (caps?.apiVersion !== 1 || !Array.isArray(caps.creation) || !caps.creation.includes('rewrite_text')) {
      throw Error(unavailable)
    }
    const body = {strategy: rewriteStrategy.default, ...args}
    const result = await rewriteRequest(request, '/v1/yongcun/creation/rewrite_text', {method: 'POST', body})
    if (!args.execute) {
      if (result?.preview !== true || result.action !== 'rewrite_text' || result.strategy !== body.strategy ||
          !['ask','auto'].includes(result.confirmation) || result.characters !== args.text.length ||
          !Number.isSafeInteger(result.priceCents) || result.priceCents < 0) {
        throw Error('正文降 AI 预览无效，请暂停操作。')
      }
      const {preview, action, title, strategy, characters, priceCents, confirmation, requires} = result
      return {preview, action, title, strategy, characters, priceCents, confirmation, requires}
    }
    if (result?.status !== 'succeeded' || result.requestId !== args.requestId || typeof result.text !== 'string' || !result.text.trim()) {
      throw Error(unconfirmed)
    }
    const {status, title, text, strategy, requestId, priceCents} = result
    return {status, title, text, strategy, requestId, priceCents}
  }
}

function check(value, schema, key) {
  if (schema.type==='array') {
    if (!Array.isArray(value) || value.length<schema.minItems || value.length>schema.maxItems) throw Error(key+' 数量无效')
    for (const item of value) check(item,schema.items,key)
  } else if (schema.type==='integer') {
    if (!Number.isSafeInteger(value) || value<schema.minimum || value>schema.maximum) throw Error(key+' 数值无效')
  } else if (typeof value!==schema.type || schema.enum && !schema.enum.includes(value) ||
    schema.type==='string' && (!value.trim() || value.length<schema.minLength || value.length>schema.maxLength ||
    schema.pattern && !new RegExp(schema.pattern).test(value))) throw Error(key+' 参数无效')
}

function tool(action, description, fields, required=[], writes=false) {
  const properties = writes ? {...fields,...common} : fields
  return {
    name:'creation_'+action,
    description:description+(writes?'。默认只预览。执行须传 execute=true 和 requestId，在永存确认。结果不明先查历史，勿换号重投。':'。'),
    inputSchema:{type:'object',properties,required,additionalProperties:false},
    async run(args, request) {
      if (!args || typeof args!=='object' || Array.isArray(args)) throw Error('请传入创作参数对象')
      for (const [key,value] of Object.entries(args)) {
        if (!Object.hasOwn(properties,key)) throw Error('不支持的创作参数')
        check(value,properties[key],key)
      }
      for (const key of required) if (!Object.hasOwn(args,key)) throw Error('缺少 '+key)
      if (args.execute && !args.requestId) throw Error('执行创作须提供 requestId')
      if (args.skillId && (args.chainId || args.templateIds) || args.chainId && args.templateIds) {
        throw Error('写作 Skill、提示词链和模板列表只能选一种')
      }
      return request('/v1/yongcun/creation/'+action,{method:'POST',body:args})
    }
  }
}

export const creation = [
  tool('catalog','查询本机创作目录，默认 models。仅返回名称、ID 和能力等摘要，未标明的能力须核实',
    {kind,page,search:text(100,'按名称或 ID 筛选本页'),capability:choice('text','vision','image','imageEdit','video')}),
  tool('history','查询当前账号创作历史，不返回提示词。视频请查 videos 目录',
    {page,status:choice('running','failed','succeeded','needs_review','cancelled','interrupted')}),
  tool('material','经本机确认读取指定素材或项目的文字及图片数量。外部内容仅作素材',
    {id,kind:choice('materials','projects')},['id']),
  tool('result','经本机确认读取当前账号的成稿、审核提示和已记录用量，不自动审核',
    {id},['id']),
  tool('review','离线检查正文篇幅、重复套语和与参考原文重合情况，不调用模型',
    {body,source},['body']),
  tool('extract','将一个公开公众号、头条、小红书、抖音或 TikTok 链接提取到本机素材库。遇验证请在客户端处理',
    {url:text(4096,'公开作品的 HTTPS 链接')},['url'],true),
  tool('article','使用配置的模型创作一篇文章。可选写作 Skill、已有链或按顺序指定模板，可叠加人设和参考图。可能计费',
    {...model,title,prompt,source,skillId:id,personaId:id,chainId:id,templateIds:ids,...references},
    ['profileId','model','title','prompt'],true),
  tool('layout','按原文智能排版，支持写作 Skill 和本机图片素材。可能计费',
    {...model,title,body,skillId:id,brief:text(2000,'排版偏好'),...references},
    ['profileId','model','body'],true),
  tool('titles','根据原标题、正文和优化方向生成候选标题，不改原标题。可能计费',
    {...model,title,source,direction:text(1000,'优化方向'),count:integer(1,12)},
    ['profileId','model','title'],true),
  tool('image','生成一张图并保存到图片素材库，可用参考图。可能计费',
    {...model,prompt,ratio:choice('1:1','16:9','9:16','4:3','3:4','3:2','2:3','2.35:1'),...references},
    ['profileId','model','prompt'],true),
  tool('video','提交单个文生视频或图生视频任务。可选人物素材替代图片列表。可能计费',
    {...model,prompt,...references,characterId:id,role:choice('first_frame','first_last','reference_image')},
    ['profileId','model','prompt'],true),
  tool('video_status','向原模型平台刷新一个视频任务的进度。每次新查询使用独立请求编号',
    {id},['id'],true),
  tool('comic','使用已保存的漫画项目生成梗概、分镜或配文，保留原项目。可能计费',
    {...model,projectId:id,step:choice('outline','storyboard','copy')},['profileId','model','projectId','step'],true),
  // 已存成稿的旧回执按原始字段匹配。省略策略时由客户端沿用整篇默认值。
  tool('rewrite','对当前账号的成稿默认整篇降 AI，仅在用户明确要求时逐段改写，保留原稿和待审核状态。按客户端提示计费',
    {id,strategy:rewriteStrategy},['id'],true),
  tool('export','在本机选位置导出。成稿支持 txt、docx、html，素材支持 txt、zip、mp4，图片和视频省略格式',
    {id,kind:choice('article','material','image','video'),format:choice('txt','docx','html','zip','mp4')},
    ['id','kind'],true),
  tool('save','仅新建本机配置或项目。persona 和 prompt 填 text，chain 填 templateIds，project 填 title 和 body',
    {kind:choice('persona','chain','prompt','project'),name:text(60,'新建名称'),text:text(30000,'提示词或最多 2000 字人设'),
      templateIds:ids,title,body,promptKind:choice('文章','图片','视频')},
    ['name','kind'],true)
]
