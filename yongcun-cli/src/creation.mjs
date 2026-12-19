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
const common = {
  execute:{type:'boolean',default:false,description:'省略或 false 仅预览。用户授权后设为 true，在永存本机再次确认'},
  requestId:{...text(96,'执行必填。每个独立任务使用唯一编号，重查原任务不得更换'),minLength:8,pattern:'^[A-Za-z0-9_-]+$'}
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
  tool('rewrite','对当前账号完整成稿执行整篇或逐段降 AI，保留原稿和待审核状态。按客户端提示计费',
    {id,strategy:choice('auto','segmented')},['id'],true),
  tool('export','在本机选位置导出。成稿支持 txt、docx、html，素材支持 txt、zip、mp4，图片和视频省略格式',
    {id,kind:choice('article','material','image','video'),format:choice('txt','docx','html','zip','mp4')},
    ['id','kind'],true),
  tool('save','仅新建本机配置或项目。persona 和 prompt 填 text，chain 填 templateIds，project 填 title 和 body',
    {kind:choice('persona','chain','prompt','project'),name:text(60,'新建名称'),text:text(30000,'提示词或最多 2000 字人设'),
      templateIds:ids,title,body,promptKind:choice('文章','图片','视频')},
    ['name','kind'],true)
]
