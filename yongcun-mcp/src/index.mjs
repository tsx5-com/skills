#!/usr/bin/env node

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { agentTools, runAgent } from '../../yongcun-cli/src/agent.mjs'
import { loadConfig } from './config.mjs'
import { YongcunMcpError, request } from './client.mjs'
import { mpCookieHeaderToJsonItems } from './cookie-json.mjs'

const PROTOCOL_VERSION = '2024-11-05'
const SERVER_NAME = 'yongcun-mcp'
// 版本只在 package.json 里维护一份：这里曾是硬编码字面量，bump 时漏改过，
// 冒烟测试红了四个版本没人发现。同步读，别拖慢 stdio 启动。
const SERVER_VERSION = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../package.json'), 'utf8')
).version

/** @type {import('./config.mjs').YongcunConfig | null} */
let cachedConfig = null

/** @returns {Promise<import('./config.mjs').YongcunConfig>} */
async function getConfig() {
  if (!cachedConfig) {
    cachedConfig = await loadConfig()
  }
  return cachedConfig
}

// 三个「创建发表任务」工具共用的留言条目 schema；抽出来免得改一处漏两处。
const COMMENT_ENTRIES_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      content: { type: 'string', description: '留言内容（非空，各条不可重复）' },
      electEnabled: { type: 'boolean', description: '留言成功后自动精选，缺省 false' },
      topEnabled: { type: 'boolean', description: '留言成功后自动置顶，缺省 false' }
    },
    required: ['content'],
    additionalProperties: false
  },
  description:
    '发表成功后自动留言：每条各创建一个留言任务，最多 10 条；不可与 schedule 同传（定时发表不支持发表后留言）'
}

// 已发表补留言 create 专用；与发表创建时的 COMMENT_ENTRIES_SCHEMA 文案区分。
const AFTER_PUBLISH_COMMENT_ENTRIES_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      content: { type: 'string', description: '留言内容（非空，各条不可重复）' },
      electEnabled: { type: 'boolean', description: '留言成功后自动精选，缺省 false' },
      topEnabled: { type: 'boolean', description: '留言成功后自动置顶，缺省 false' }
    },
    required: ['content'],
    additionalProperties: false
  },
  description:
    '对已发表篇目补留言：每条 commentEntry 各创建一个留言任务，共享同一批篇目；最多 10 条、内容非空且不重复'
}

// Credentials require a separate, explicitly enabled local MCP configuration.
const credentialTools = new Set(['yongcun_get_account_cookie', 'yongcun_import_account_from_cookie'])
const visible = name => !credentialTools.has(name) || process.env.YONGCUN_MCP_CREDENTIALS === '1'
const workflows = new Map(agentTools.map(tool => ['yongcun_' + tool.name, tool]))
const TOOLS = [
  ...agentTools.map(({ name, description, inputSchema }) => ({ name: 'yongcun_' + name, description, inputSchema })),
  {
    name: 'yongcun_status',
    description: '查询 Agent Bridge 与登录状态',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }
  },
  {
    name: 'yongcun_list_accounts',
    description: '列出公众号账号（含统计）',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string', description: '分组 ID 筛选' },
        tagId: { type: 'string', description: '标签 ID 筛选' },
        q: { type: 'string', description: '搜索关键词' },
        type: { type: 'string', description: '账号类型筛选' },
        quickFilter: { type: 'string', description: '快捷筛选，如 all、online、needsAttention' },
        remark: { type: 'string', description: '备注筛选' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_account',
    description: '获取单个公众号账号详情',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '账号 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_account_cookie',
    description:
      '获取单个账号的 Cookie（敏感数据；须当前登录用户有 cookieExport 权限，员工看主账号权限；无权限返回 403 FORBIDDEN）。format=json 时返回 { cookies: [{ name, value, domain, path }] }，可直接导入比特浏览器等指纹浏览器',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '账号 ID' },
        format: {
          type: 'string',
          enum: ['header', 'json'],
          description: 'header（默认）返回 { cookie: "k=v; k=v" }；json 返回比特浏览器可导入的 cookies 数组'
        }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_import_account_from_cookie',
    description:
      'Cookie 导入添加公众号账号（与桌面端「添加账号 → Cookie 导入」同一条链路）。须传 confirmType（self=本人所有 / written_auth=已获书面授权）。永存须已启动并登录；账号数超限返回 403 FORBIDDEN；永存内正在添加账号（添加账号窗口开着 / 扫码未结束）或已有导入在跑返回 409 CONFLICT；Cookie 失效返回 401 REMOTE_UNAUTHORIZED。wxid / 名称 / 类型由平台侧拉取，无须传入。',
    inputSchema: {
      type: 'object',
      properties: {
        cookie: {
          type: 'string',
          description: '公众平台 Cookie，支持标准 Cookie 头、JSON、Netscape 等格式，自动识别'
        },
        confirmType: {
          type: 'string',
          enum: ['self', 'written_auth'],
          description:
            '账号归属确认（必填）：self=该公众号为本人所有；written_auth=已获账号所有人书面授权，用于代运营/管理'
        },
        groupId: {
          type: 'string',
          description: '分组 ID；省略或传 ungrouped 表示未分组。员工账号通常必须指定'
        },
        owner: { type: 'string', description: '号主，可选' },
        proxy: {
          type: 'object',
          description:
            '网络环境，省略即本地直连。direct: {mode:"direct"}；managed: {mode:"managed",ipProxyId}（代理库节点）；custom: {mode:"custom",ipProxy:{host,port,type,label?,username?,password?}}（直接嵌到账号上，不入代理库）'
        }
      },
      required: ['cookie', 'confirmType'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_mp_drafts',
    description: '列出公众号远端草稿箱',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        q: { type: 'string', description: '搜索关键词' },
        contentType: { type: 'string', description: '内容类型：article 或 note' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      required: ['accountId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_mp_published',
    description: '列出公众号远端发表记录',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        q: { type: 'string', description: '搜索关键词' },
        datePreset: { type: 'string', description: '日期预设：today、yesterday、last_7_days' },
        from: { type: 'string', description: '起始日期 YYYY-MM-DD' },
        to: { type: 'string', description: '结束日期 YYYY-MM-DD' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      required: ['accountId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_delete_mp_draft',
    description: '删除公众号远端草稿（须 confirm=true）',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        draftId: { type: 'string', description: '草稿 ID' },
        confirm: { type: 'boolean', description: '须为 true 才执行删除' }
      },
      required: ['accountId', 'draftId', 'confirm'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_sync_mp_draft',
    description: '将公众号草稿另存到其他账号（全同步，可能较久）',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '源账号 ID' },
        draftId: { type: 'string', description: '草稿 ID' },
        targetAccountIds: {
          type: 'array',
          items: { type: 'string' },
          description: '目标账号 ID 列表'
        },
        uploadToMaterial: { type: 'boolean', description: '是否同步上传正文图片到素材库，默认 false' }
      },
      required: ['accountId', 'draftId', 'targetAccountIds'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_update_mp_published_private',
    description: '设置或取消公众号已发表文章仅自己可见',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              appmsgid: { type: 'number' },
              itemidx: { type: 'number' },
              privateType: { type: 'integer', description: '1=仅自己可见，0=取消' }
            },
            required: ['appmsgid', 'itemidx', 'privateType'],
            additionalProperties: false
          },
          description: '待更新项列表'
        }
      },
      required: ['accountId', 'items'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_mp_images',
    description: '列出公众号素材库图片',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        groupId: { type: 'integer', description: '分组 ID 筛选' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      required: ['accountId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_upload_mp_image',
    description: '上传图片到公众号素材库（filePath 须本机绝对路径、永存与 Agent 同机可读）',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        filePath: { type: 'string', description: '本机绝对路径' }
      },
      required: ['accountId', 'filePath'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_delete_mp_images',
    description: '删除公众号素材库图片（须 confirm=true）',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        imageIds: {
          type: 'array',
          items: { type: 'integer' },
          description: '图片 ID 列表'
        },
        groupIds: {
          type: 'array',
          items: { type: 'integer' },
          description: '分组 ID 列表（与 UI 一致必填）'
        },
        confirm: { type: 'boolean', description: '须为 true 才执行删除' }
      },
      required: ['accountId', 'imageIds', 'groupIds', 'confirm'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_manuscripts',
    description: '列出稿件；返回项含 themeId（null = 未启用）',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '搜索关键词' },
        categoryId: { type: 'string', description: '分类 ID 筛选' },
        assigned: { type: 'string', description: '是否已分配筛选' },
        saved: { type: 'string', description: '是否已存稿筛选' },
        cover: { type: 'string', description: '封面筛选' },
        sourceUrl: { type: 'string', description: '原文链接筛选：all|set|unset' },
        summary: { type: 'string', description: '摘要筛选：all|set|unset' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_manuscript',
    description: '获取单个稿件详情；返回项含 themeId（null = 未启用）',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '稿件 ID' },
        include: { type: 'string', description: '附加字段，如 content' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_draft_tasks',
    description: '列出存稿任务',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '搜索关键词' },
        status: { type: 'string', description: '任务状态筛选' },
        contentType: { type: 'string', description: '内容类型筛选' },
        completed: { type: 'string', description: '是否已完成筛选' },
        publish: { type: 'string', description: '是否发表筛选' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_draft_task',
    description: '获取单个存稿任务详情',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '存稿任务 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_publish_tasks',
    description: '列出发表任务',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '搜索关键词' },
        status: { type: 'string', description: '任务状态筛选' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_publish_task',
    description: '获取单个发表任务详情',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '发表任务 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_comment_tasks',
    description: '列出留言任务（已发表补留言等）',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '搜索关键词' },
        status: { type: 'string', description: '任务状态筛选' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_comment_task',
    description: '获取单个留言任务详情（创建后轮询进度）',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '留言任务 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_create_comment_tasks',
    description:
      '对已发表内容创建留言任务（source：publish_tasks=已发表发表任务、draft_tasks=已发表存稿任务、mp_published=远端已发表篇目；不可留言篇目跳过，全跳过返回校验错误）',
    inputSchema: {
      type: 'object',
      properties: {
        source: {
          type: 'string',
          enum: ['publish_tasks', 'draft_tasks', 'mp_published'],
          description:
            'publish_tasks 须传 publishTaskIds；draft_tasks 须传 batchDraftTaskIds；mp_published 须传 accountId 与 posts（先 yongcun_list_mp_published 再传选中行）'
        },
        commentEntries: AFTER_PUBLISH_COMMENT_ENTRIES_SCHEMA,
        publishTaskIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'source=publish_tasks 时必填：已发表（非定时）的发表任务 ID 列表'
        },
        batchDraftTaskIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'source=draft_tasks 时必填：已发表的存稿任务 ID 列表'
        },
        accountId: {
          type: 'string',
          description: 'source=mp_published 时必填：账号 ID'
        },
        posts: {
          type: 'array',
          description: 'source=mp_published 时必填：远端已发表行（须含 commentEnabled、isDeleted 等，与 list_mp_published 返回对齐）',
          items: {
            type: 'object',
            properties: {
              msgid: {
                type: ['string', 'null'],
                description: '消息 ID；与 list_mp_published 一致，可为 null'
              },
              appmsgid: { type: 'number', description: '图文 appmsgid' },
              itemidx: { type: 'integer', description: '多图文索引' },
              title: { type: 'string', description: '标题' },
              contentUrl: { type: 'string', description: '文章链接' },
              commentEnabled: { type: 'boolean', description: '是否可留言' },
              isDeleted: { type: 'boolean', description: '是否已删除' },
              commentId: { type: 'string', description: '留言 ID，可为空' }
            },
            required: [
              'msgid',
              'appmsgid',
              'itemidx',
              'title',
              'contentUrl',
              'commentEnabled',
              'isDeleted'
            ],
            additionalProperties: true
          }
        },
        start: {
          type: 'boolean',
          description: '创建后立即启动留言任务，缺省 true；false 只建不跑'
        }
      },
      required: ['source', 'commentEntries'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_groups',
    description: '列出分组',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '搜索关键词' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_group',
    description: '获取单个分组详情',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '分组 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_tags',
    description: '列出标签',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '搜索关键词' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_tag',
    description: '获取单个标签详情',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '标签 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_ip_proxies',
    description: '列出 IP 代理',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '搜索关键词' },
        status: { type: 'string', description: '状态筛选' },
        groupId: { type: 'string', description: '分组 ID 筛选' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_ip_proxy',
    description: '获取单个 IP 代理详情',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'IP 代理 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_categories',
    description: '列出稿件分类',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '搜索关键词' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_category',
    description: '获取单个稿件分类详情',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '分类 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_employees',
    description: '列出员工',
    inputSchema: {
      type: 'object',
      properties: {
        q: { type: 'string', description: '搜索关键词' },
        page: { type: 'integer', minimum: 1, description: '页码' },
        pageSize: { type: 'integer', minimum: 1, description: '每页条数' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_employee',
    description: '获取单个员工详情',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '员工 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_patch_account',
    description: '更新账号号主或备注（owner / remark1 / remark2，至少一项）',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        owner: { type: 'string', description: '号主' },
        remark1: { type: 'string', description: '备注 1' },
        remark2: { type: 'string', description: '备注 2' }
      },
      required: ['accountId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_move_account_group',
    description: '移动账号到指定分组（groupId 可为 "ungrouped" 表示移出分组）',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        groupId: { type: 'string', description: '目标分组 ID，或 "ungrouped"' }
      },
      required: ['accountId', 'groupId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_set_account_tags',
    description: '设置账号标签（全量替换 tagIds，空数组清空）',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        tagIds: {
          type: 'array',
          items: { type: 'string' },
          description: '标签 ID 列表'
        }
      },
      required: ['accountId', 'tagIds'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_create_group',
    description: '创建分组',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '分组名称' },
        description: { type: 'string', description: '分组描述' },
        color: { type: 'string', description: '颜色' },
        sort: { type: 'number', description: '排序值' }
      },
      required: ['name'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_update_group',
    description: '更新分组',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '分组 ID' },
        name: { type: 'string', description: '分组名称' },
        description: { type: ['string', 'null'], description: '分组描述，null 清空' },
        color: { type: 'string', description: '颜色' },
        sort: { type: 'number', description: '排序值' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_delete_group',
    description: '删除分组（须 confirm=true）',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '分组 ID' },
        confirm: { type: 'boolean', description: '须为 true 才执行删除' }
      },
      required: ['id', 'confirm'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_create_tag',
    description: '创建标签',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '标签名称' },
        color: { type: 'string', description: '颜色' },
        sort: { type: 'number', description: '排序值' }
      },
      required: ['name'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_update_tag',
    description: '更新标签',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '标签 ID' },
        name: { type: 'string', description: '标签名称' },
        color: { type: 'string', description: '颜色' },
        sort: { type: 'number', description: '排序值' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_delete_tag',
    description: '删除标签（须 confirm=true）',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '标签 ID' },
        confirm: { type: 'boolean', description: '须为 true 才执行删除' }
      },
      required: ['id', 'confirm'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_create_ip_proxy',
    description: '创建 IP 代理节点',
    inputSchema: {
      type: 'object',
      properties: {
        label: { type: 'string', description: '标签名' },
        host: { type: 'string', description: '主机' },
        port: { type: 'integer', description: '端口' },
        type: { type: 'string', description: 'SOCKS5、HTTPS 或 HTTP' },
        region: { type: 'string', description: '地区' },
        username: { type: ['string', 'null'], description: '用户名' },
        password: { type: ['string', 'null'], description: '密码' },
        anonymity: { type: ['string', 'null'], description: '匿名类型' },
        remark: { type: ['string', 'null'], description: '备注' },
        extractUrl: { type: ['string', 'null'], description: '提取 URL' },
        exitIp: { type: ['string', 'null'], description: '出口 IP' },
        groupId: { type: ['string', 'null'], description: '分组 ID' }
      },
      required: ['host', 'port', 'type'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_update_ip_proxy',
    description: '更新 IP 代理节点',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '代理 ID' },
        label: { type: 'string', description: '标签名' },
        host: { type: 'string', description: '主机' },
        port: { type: 'integer', description: '端口' },
        type: { type: 'string', description: 'SOCKS5、HTTPS 或 HTTP' },
        region: { type: 'string', description: '地区' },
        username: { type: ['string', 'null'], description: '用户名' },
        password: { type: ['string', 'null'], description: '密码' },
        anonymity: { type: ['string', 'null'], description: '匿名类型' },
        remark: { type: ['string', 'null'], description: '备注' },
        extractUrl: { type: ['string', 'null'], description: '提取 URL' },
        exitIp: { type: ['string', 'null'], description: '出口 IP' },
        status: { type: 'string', description: 'healthy、slow 或 failed' },
        latency: { type: 'number', description: '延迟 ms' },
        groupId: { type: ['string', 'null'], description: '分组 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_delete_ip_proxy',
    description: '删除 IP 代理节点（须 confirm=true）',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '代理 ID' },
        confirm: { type: 'boolean', description: '须为 true 才执行删除' }
      },
      required: ['id', 'confirm'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_batch_create_ip_proxies',
    description: '批量创建 IP 代理节点',
    inputSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: { type: 'object' },
          description: '创建项数组，字段同 create_ip_proxy'
        }
      },
      required: ['items'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_move_ip_proxies',
    description: '批量移动 IP 代理到分组（groupId 可为 null 或 "ungrouped"）',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'array',
          items: { type: 'string' },
          description: '代理 ID 列表'
        },
        groupId: { type: ['string', 'null'], description: '目标分组 ID' }
      },
      required: ['ids'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_test_ip_proxy',
    description: '检测入库 IP 代理连通性并写回状态',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '代理 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_import_ip_proxies',
    description: '从 Excel 异步导入 IP 代理（返回 jobId）',
    inputSchema: {
      type: 'object',
      properties: {
        filename: { type: 'string', description: '文件名（含扩展名）' },
        contentBase64: { type: 'string', description: '文件 base64 内容' },
        groupId: { type: ['string', 'null'], description: '导入目标分组' }
      },
      required: ['filename', 'contentBase64'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_job',
    description: '查询异步任务状态（导入、批量检测等）',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '任务 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_bind_accounts_proxy',
    description: '批量绑定账号代理（direct / managed / custom）',
    inputSchema: {
      type: 'object',
      properties: {
        accountIds: {
          type: 'array',
          items: { type: 'string' },
          description: '账号 ID 列表'
        },
        payload: {
          type: 'object',
          description:
            'BindAccountProxyPayload。direct: {mode:"direct"}；managed: {mode:"managed",ipProxyId,identityReuse?}；custom: {mode:"custom",ipProxy:{host,port,type,label?,username?,password?,...}}'
        }
      },
      required: ['accountIds', 'payload'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_detect_account_proxy',
    description: '检测单个账号当前代理配置',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' }
      },
      required: ['accountId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_detect_account_proxy_batch',
    description: '批量检测账号代理（异步，返回 jobId）',
    inputSchema: {
      type: 'object',
      properties: {
        accountIds: {
          type: 'array',
          items: { type: 'string' },
          description: '账号 ID 列表'
        }
      },
      required: ['accountIds'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_refresh_account',
    description: '刷新单个账号的全部数据（统计 + 未读，一次调用；查统计仍用 list/get）',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        force: { type: 'boolean', description: '是否强制刷新，默认 true' }
      },
      required: ['accountId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_refresh_account_metrics',
    description: '刷新单个账号数据统计（粉丝/阅读/收入等；查统计仍用 list/get）',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        force: { type: 'boolean', description: '是否强制刷新，默认 true' }
      },
      required: ['accountId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_refresh_account_metrics_batch',
    description: '批量刷新账号数据统计（异步，返回 jobId）',
    inputSchema: {
      type: 'object',
      properties: {
        accountIds: {
          type: 'array',
          items: { type: 'string' },
          description: '账号 ID 列表；省略则处理全部可见可刷新账号'
        },
        force: { type: 'boolean', description: '是否强制刷新，默认 true' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_detect_account',
    description: '检测单个账号状态（公众号有效性等；非代理检测，代理检测用 yongcun_detect_account_proxy）',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        force: { type: 'boolean', description: '预留与 IPC 一致，默认 true' }
      },
      required: ['accountId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_detect_account_batch',
    description: '批量检测账号状态（异步，返回 jobId；非代理检测）',
    inputSchema: {
      type: 'object',
      properties: {
        accountIds: {
          type: 'array',
          items: { type: 'string' },
          description: '账号 ID 列表；省略则处理全部可见可检测账号'
        },
        force: { type: 'boolean', description: '是否强制，默认 true' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_detect_account_mass_send_protect',
    description:
      '检测单个账号的群发保护状态（安全中心只读接口，触发检测；状态读 list/get 账号的 massSendProtectStatus 字段：unchecked 未检测 / noScan 免扫码 / needsScan 需扫码 / locked 系统锁定）',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' }
      },
      required: ['accountId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_detect_account_mass_send_protect_batch',
    description: '批量检测账号群发保护状态（仅公众号且在线账号，异步，返回 jobId）',
    inputSchema: {
      type: 'object',
      properties: {
        accountIds: {
          type: 'array',
          items: { type: 'string' },
          description: '账号 ID 列表；省略则处理全部可见的在线公众号'
        }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_refresh_account_unread',
    description: '刷新单个账号未读消息数',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        force: { type: 'boolean', description: '是否强制刷新，默认 true' }
      },
      required: ['accountId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_refresh_account_unread_batch',
    description: '批量刷新账号未读消息（异步，返回 jobId）',
    inputSchema: {
      type: 'object',
      properties: {
        accountIds: {
          type: 'array',
          items: { type: 'string' },
          description: '账号 ID 列表；省略则处理全部可见可刷新账号'
        },
        force: { type: 'boolean', description: '是否强制刷新，默认 true' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_test_proxy_connectivity',
    description: '测试任意代理 host/port 连通性（不入库）',
    inputSchema: {
      type: 'object',
      properties: {
        host: { type: 'string', description: '主机' },
        port: { type: 'integer', description: '端口' },
        type: { type: 'string', description: 'SOCKS5、HTTPS 或 HTTP' },
        username: { type: ['string', 'null'], description: '用户名' },
        password: { type: ['string', 'null'], description: '密码' }
      },
      required: ['host', 'port', 'type'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_proxy_lookup_exit_ip',
    description: '查询代理出口 IP（不入库）',
    inputSchema: {
      type: 'object',
      properties: {
        host: { type: 'string', description: '主机' },
        port: { type: 'integer', description: '端口' },
        type: { type: 'string', description: 'SOCKS5、HTTPS 或 HTTP' },
        username: { type: ['string', 'null'], description: '用户名' },
        password: { type: ['string', 'null'], description: '密码' }
      },
      required: ['host', 'port', 'type'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_import_manuscripts_from_paths',
    description: '从本机绝对路径导入稿件（含 zip；同步返回 imported/errors）',
    inputSchema: {
      type: 'object',
      properties: {
        paths: {
          type: 'array',
          items: { type: 'string' },
          description: '本机绝对路径列表（永存与 Agent 同机可读）'
        },
        categoryId: { type: ['string', 'null'], description: '可选分类 ID' },
        themeId: {
          type: 'string',
          description: '可选排版主题 ID（可先用 yongcun_list_manuscript_themes 查询）'
        },
        stripDuplicateTitleEnabled: {
          type: 'boolean',
          description: '是否去除重复标题，默认 false'
        },
        stripImageMetadataEnabled: {
          type: 'boolean',
          description: '是否剔除正文图片的 AI 元信息（EXIF/XMP/IPTC/C2PA），默认 false'
        },
        htmlTitleSource: {
          type: 'string',
          enum: ['fileName', 'titleOrH1'],
          description:
            'HTML 稿件标题来源（1.22.0）：fileName=文件名（默认）；titleOrH1=优先 <title> 再 h1，皆无则文件名'
        }
      },
      required: ['paths'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_import_manuscripts_from_links',
    description: '从公众号文章链接导入稿件（同步返回 imported/errors）',
    inputSchema: {
      type: 'object',
      properties: {
        urls: {
          type: 'array',
          items: { type: 'string' },
          description: '公众号文章链接列表'
        },
        categoryId: { type: ['string', 'null'], description: '可选分类 ID' },
        themeId: {
          type: 'string',
          description: '可选排版主题 ID（可先用 yongcun_list_manuscript_themes 查询）'
        }
      },
      required: ['urls'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_manuscript_body_images',
    description:
      '列出单篇稿件正文中可作封面的图片（按出现顺序去重，index 从 1 起；kind=local 为本地素材，url 为网络图片）',
    inputSchema: {
      type: 'object',
      properties: {
        manuscriptId: { type: 'string', description: '稿件 ID' }
      },
      required: ['manuscriptId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_set_manuscript_cover',
    description:
      '设置单篇稿件封面（本机绝对路径 / HTTP(S) URL / 正文第 n 张图片 / 清除；路径须永存与 Agent 同机可读）',
    inputSchema: {
      type: 'object',
      properties: {
        manuscriptId: { type: 'string', description: '稿件 ID' },
        source: {
          type: 'string',
          enum: ['local', 'url', 'body', 'clear'],
          description: '来源：local、url、body（正文图片）或 clear'
        },
        filePath: { type: 'string', description: '本机绝对路径（source=local 时必填）' },
        url: { type: 'string', description: 'HTTP(S) URL（source=url 时必填）' },
        bodyImageIndex: {
          type: 'integer',
          minimum: 1,
          description:
            '正文第几张图片，从 1 起（source=body 时必填；可先用 yongcun_list_manuscript_body_images 查看）'
        },
        stripImageMetadataEnabled: {
          type: 'boolean',
          description: 'source=local/body 时是否剔除封面图片的 AI 元信息（EXIF/XMP/IPTC/C2PA），默认 false'
        }
      },
      required: ['manuscriptId', 'source'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_set_manuscript_source_url',
    description: '设置单篇稿件原文链接（HTTP(S) URL / 清除）',
    inputSchema: {
      type: 'object',
      properties: {
        manuscriptId: { type: 'string', description: '稿件 ID' },
        source: {
          type: 'string',
          enum: ['url', 'clear'],
          description: '来源：url 或 clear'
        },
        url: { type: 'string', description: 'HTTP(S) URL（source=url 时必填）' }
      },
      required: ['manuscriptId', 'source'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_set_manuscript_summary',
    description: '设置单篇稿件摘要（文本 / 清除；最长约 120 字）',
    inputSchema: {
      type: 'object',
      properties: {
        manuscriptId: { type: 'string', description: '稿件 ID' },
        source: {
          type: 'string',
          enum: ['text', 'clear'],
          description: '来源：text 或 clear'
        },
        text: { type: 'string', description: '摘要文本（source=text 时必填）' }
      },
      required: ['manuscriptId', 'source'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_delete_manuscripts',
    description:
      '删除本地稿件库中的稿件（须 confirm=true）。与桌面端一致：未完成存稿任务的对应明细会标为「稿件已删除」。',
    inputSchema: {
      type: 'object',
      properties: {
        manuscriptIds: {
          type: 'array',
          items: { type: 'string' },
          description: '稿件 ID 列表'
        },
        confirm: { type: 'boolean', description: '须为 true 才执行删除' }
      },
      required: ['manuscriptIds', 'confirm'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_get_manuscript_typography',
    description: '读取单篇稿件正文当前排版（字号/行间距/字间距/对齐/缩进/段间距）',
    inputSchema: {
      type: 'object',
      properties: {
        manuscriptId: { type: 'string', description: '稿件 ID' }
      },
      required: ['manuscriptId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_set_manuscripts_typography',
    description:
      '批量设置稿件正文样式（对齐 UI「设置样式」）。未指定的字段保留各稿件正文现值。取值须为下拉档位之一。',
    inputSchema: {
      type: 'object',
      properties: {
        manuscriptIds: {
          type: 'array',
          items: { type: 'string' },
          description: '稿件 ID 列表，1–200 篇'
        },
        typography: {
          type: 'object',
          description: '至少指定一个字段',
          properties: {
            fontSizePx: { type: 'number', enum: [12, 14, 15, 16, 17, 18, 20, 24] },
            lineHeight: { type: 'number', enum: [1, 1.5, 1.6, 1.75, 2, 3, 4, 5] },
            letterSpacingPx: { type: 'number', enum: [0, 0.5, 1, 2] },
            textAlign: { type: 'string', enum: ['left', 'center', 'right', 'justify'] },
            indentPx: { type: 'number', enum: [0, 8, 16, 24, 32, 40, 48] },
            marginTopPx: { type: 'number', enum: [0, 8, 16, 24, 32, 40, 48] },
            marginBottomPx: { type: 'number', enum: [0, 8, 16, 24, 32, 40, 48] }
          },
          additionalProperties: false
        }
      },
      required: ['manuscriptIds', 'typography'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_list_manuscript_themes',
    description:
      '列出排版主题白名单（有效 themeId 的来源；每项含 id、title、themeColor）',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_set_manuscript_theme',
    description:
      '设置单篇稿件排版主题（套用白名单主题或清除）。与手动正文样式互斥：已设主题的稿件再设手动样式会报错。',
    inputSchema: {
      type: 'object',
      properties: {
        manuscriptId: { type: 'string', description: '稿件 ID' },
        source: {
          type: 'string',
          enum: ['theme', 'clear'],
          description: '来源：theme 或 clear'
        },
        themeId: {
          type: 'string',
          description: '排版主题 ID（source=theme 时必填；可先用 yongcun_list_manuscript_themes 查询）'
        }
      },
      required: ['manuscriptId', 'source'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_set_manuscripts_theme',
    description:
      '批量设置稿件排版主题（1–200 篇；可先用 yongcun_list_manuscript_themes 查询）。themeId 传 null 表示清除。与手动正文样式互斥：已设主题的稿件再设手动样式会报错。返回 { updated, errors } 逐篇累计，别只看 HTTP 200。',
    inputSchema: {
      type: 'object',
      properties: {
        manuscriptIds: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          description: '稿件 ID 列表，1–200 篇'
        },
        themeId: {
          type: ['string', 'null'],
          description: '排版主题 ID；传 null 表示清除，须显式传 themeId 字段'
        }
      },
      required: ['manuscriptIds', 'themeId'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_insert_manuscript_images',
    description:
      '向单篇稿件正文插入配图（本机绝对路径 / HTTP(S) URL；position 支持 article_start/article_end/before_paragraph/after_paragraph/custom_after_paragraph，custom_after_paragraph 搭配 paragraphIndex 插在第 N 段后，paragraphSequential=true 时多张图依次插到第 N、N+1…段后，超出段落数落到文末）',
    inputSchema: {
      type: 'object',
      properties: {
        manuscriptId: { type: 'string', description: '稿件 ID' },
        position: {
          type: 'string',
          enum: [
            'article_start',
            'article_end',
            'before_paragraph',
            'after_paragraph',
            'custom_after_paragraph'
          ],
          description: '插入位置，默认 article_start'
        },
        paragraphIndex: {
          type: 'integer',
          minimum: 1,
          description: 'custom_after_paragraph 时必填：插在第 N 段之后'
        },
        paragraphSequential: {
          type: 'boolean',
          description: 'custom_after_paragraph 专用：true 多张图依次插到第 N、N+1…段后；缺省全部插在第 N 段后'
        },
        images: {
          type: 'array',
          description: '配图列表，至少 1 张',
          items: {
            type: 'object',
            properties: {
              source: { type: 'string', enum: ['local', 'url'] },
              filePath: { type: 'string', description: '本机绝对路径（source=local 时必填）' },
              url: { type: 'string', description: 'HTTP(S) URL（source=url 时必填）' }
            },
            required: ['source'],
            additionalProperties: false
          }
        }
      },
      required: ['manuscriptId', 'images'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_create_batch_draft_task',
    description:
      '创建存稿任务（对齐 BatchDraftTaskCreateInput）。作者/原创须用 originalityConfig（禁止顶层 author/isOriginal/copyrightType）。省略 originalityConfig 时默认未声明原创。可选 start 创建后立即启动。',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        manuscriptIds: {
          type: 'array',
          items: { type: 'string' },
          description: '稿件 ID 列表'
        },
        contentMode: {
          type: 'string',
          description: 'article（默认图文）| note（贴图）'
        },
        layoutMode: {
          type: 'string',
          description:
            '存稿成功后后台一键排版：keep（默认保持原排版）| standard（官方标准排版）| thin（官方简约排版）；贴图强制 keep'
        },
        defaultCoverImageIndex: {
          type: 'number',
          description:
            '缺省封面取正文第几张图（从 1 数，默认 1）：稿件未单独设封面时生效，文中取不到则不设封面'
        },
        mergeMode: {
          type: 'string',
          description: 'merge | separate；贴图强制 separate；省略则按稿件数推导'
        },
        uploadMode: {
          type: 'string',
          description: 'cdn | material；贴图强制 material；图文默认 cdn'
        },
        manuscriptsPerTweet: {
          type: 'number',
          description: '每条推文合并稿件数，1–8'
        },
        imageDedupEnabled: { type: 'boolean', description: '图片去重，默认 false' },
        noteEmptyTitleEnabled: { type: 'boolean', description: '贴图允许空标题，默认 false' },
        autoClearAfterSave: { type: 'boolean', description: '存稿成功后清本地稿，默认 false' },
        commentConfig: {
          type: 'object',
          description:
            '{ needOpenComment, onlyFansCanComment, onlyFansDaysCanComment, autoElectComment }；省略则默认开留言'
        },
        originalityConfig: {
          type: 'object',
          description:
            '{ declareOriginal, useAccountName, manualAuthor(最多8字), allowFastReprint }；省略=未声明原创。禁止用顶层 author/isOriginal'
        },
        rewardConfig: {
          type: 'object',
          description: '{ enabled }；图文须已声明原创才生效，贴图可直接开；默认 enabled:false'
        },
        claimSourceConfig: {
          type: 'object',
          description:
            '{ claimSourceType: 0–6 }；0无需声明 1AI生成 2官方媒体/网络新闻 3剧情演绎 4个人观点 5健康医疗 6投资观点'
        },
        adConfig: {
          type: 'object',
          description:
            '{ insertAdMode:0|2, openCommentAd, openKeywordAd, categoriesList:string[] }；2=智能插入文中广告'
        },
        followUpPublishSchedule: {
          type: 'object',
          description: '存稿后跟进定时发表：{ dateLabel, hour, minute }；或 null'
        },
        start: { type: 'boolean', description: '创建后立即启动，默认 false' }
      },
      required: ['accountId', 'manuscriptIds'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_create_split_batch_draft_tasks',
    description:
      '按固定篇数 / 随机范围 / chunkSizes 拆成多条存稿任务后创建；三选一；可选 start',
    inputSchema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', description: '账号 ID' },
        manuscriptIds: {
          type: 'array',
          items: { type: 'string' },
          description: '稿件 ID 列表'
        },
        contentMode: {
          type: 'string',
          description: 'article（默认图文）| note（贴图）'
        },
        layoutMode: {
          type: 'string',
          description:
            '存稿成功后后台一键排版：keep（默认保持原排版）| standard（官方标准排版）| thin（官方简约排版）；贴图强制 keep'
        },
        defaultCoverImageIndex: {
          type: 'number',
          description:
            '缺省封面取正文第几张图（从 1 数，默认 1）：稿件未单独设封面时生效，文中取不到则不设封面'
        },
        mergeMode: {
          type: 'string',
          description: 'merge | separate；贴图强制 separate；省略则按稿件数推导'
        },
        uploadMode: {
          type: 'string',
          description: 'cdn | material；贴图强制 material；图文默认 cdn'
        },
        manuscriptsPerTweet: {
          type: 'number',
          description: '每条推文合并稿件数，1–8'
        },
        randomMin: { type: 'number', description: '随机最少篇数；须与 randomMax 成对' },
        randomMax: { type: 'number', description: '随机最多篇数；须与 randomMin 成对' },
        chunkSizes: {
          type: 'array',
          items: { type: 'number' },
          description: '锁定的每条推文篇数，之和须等于稿件数'
        },
        imageDedupEnabled: { type: 'boolean', description: '图片去重，默认 false' },
        noteEmptyTitleEnabled: { type: 'boolean', description: '贴图允许空标题，默认 false' },
        autoClearAfterSave: { type: 'boolean', description: '存稿成功后清本地稿，默认 false' },
        commentConfig: {
          type: 'object',
          description:
            '{ needOpenComment, onlyFansCanComment, onlyFansDaysCanComment, autoElectComment }；省略则默认开留言'
        },
        originalityConfig: {
          type: 'object',
          description:
            '{ declareOriginal, useAccountName, manualAuthor(最多8字), allowFastReprint }；省略=未声明原创。禁止用顶层 author/isOriginal'
        },
        rewardConfig: {
          type: 'object',
          description: '{ enabled }；图文须已声明原创才生效，贴图可直接开；默认 enabled:false'
        },
        claimSourceConfig: {
          type: 'object',
          description:
            '{ claimSourceType: 0–6 }；0无需声明 1AI生成 2官方媒体/网络新闻 3剧情演绎 4个人观点 5健康医疗 6投资观点'
        },
        adConfig: {
          type: 'object',
          description:
            '{ insertAdMode:0|2, openCommentAd, openKeywordAd, categoriesList:string[] }；2=智能插入文中广告'
        },
        followUpPublishSchedule: {
          type: 'object',
          description: '存稿后跟进定时发表：{ dateLabel, hour, minute }；或 null'
        },
        start: { type: 'boolean', description: '创建后立即启动，默认 false' }
      },
      required: ['accountId', 'manuscriptIds'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_start_batch_draft_task',
    description: '启动存稿任务',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '存稿任务 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_cancel_batch_draft_task',
    description: '取消存稿任务',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '存稿任务 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_delete_batch_draft_task',
    description: '删除存稿任务（须 confirm=true）',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '存稿任务 ID' },
        confirm: { type: 'boolean', description: '须为 true 才执行删除' }
      },
      required: ['id', 'confirm'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_create_publish_tasks_from_batch_draft',
    description:
      '从存稿任务创建发表任务（可选 schedule、massSendNotify、commentEntries 与 start）',
    inputSchema: {
      type: 'object',
      properties: {
        batchDraftTaskIds: {
          type: 'array',
          items: { type: 'string' },
          description: '存稿任务 ID 列表'
        },
        schedule: {
          type: 'object',
          description:
            '定时发表：{ dateLabel, hour, minute }；缺省即立即发表。时刻须至少在 5 分钟之后',
          properties: {
            dateLabel: {
              type: 'string',
              description: '今天 | 明天 | X月X日（仅未来 7 天内，如「7月10日」）'
            },
            hour: { type: 'string', description: '两位 24 小时制，如 "08"、"18"' },
            minute: { type: 'string', description: '两位，如 "00"、"30"' }
          },
          required: ['dateLabel', 'hour', 'minute'],
          additionalProperties: false
        },
        massSendNotify: {
          type: 'boolean',
          description: '是否开启群发通知，缺省 true；false 表示本次发表不推送订阅通知'
        },
        commentEntries: COMMENT_ENTRIES_SCHEMA,
        start: { type: 'boolean', description: '创建后立即启动' }
      },
      required: ['batchDraftTaskIds'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_create_publish_tasks_from_drafts',
    description:
      '从远端草稿箱指定草稿创建发表任务（可选 schedule、massSendNotify、commentEntries；默认只建，start=true 才开跑）',
    inputSchema: {
      type: 'object',
      properties: {
        drafts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              accountId: { type: 'string', description: '账号 ID' },
              platformDraftId: { type: 'string', description: '远端草稿 ID' },
              draftTitle: { type: 'string', description: '草稿标题（可选）' }
            },
            required: ['accountId', 'platformDraftId'],
            additionalProperties: false
          },
          description: '草稿项列表，每项须含 accountId 与 platformDraftId'
        },
        schedule: {
          type: 'object',
          description:
            '定时发表：{ dateLabel, hour, minute }；缺省即立即发表。时刻须至少在 5 分钟之后',
          properties: {
            dateLabel: {
              type: 'string',
              description: '今天 | 明天 | X月X日（仅未来 7 天内，如「7月10日」）'
            },
            hour: { type: 'string', description: '两位 24 小时制，如 "08"、"18"' },
            minute: { type: 'string', description: '两位，如 "00"、"30"' }
          },
          required: ['dateLabel', 'hour', 'minute'],
          additionalProperties: false
        },
        massSendNotify: {
          type: 'boolean',
          description: '是否开启群发通知，缺省 true；false 表示本次发表不推送订阅通知'
        },
        commentEntries: COMMENT_ENTRIES_SCHEMA,
        start: { type: 'boolean', description: '创建后立即启动' }
      },
      required: ['drafts'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_create_publish_tasks_from_first_drafts',
    description:
      '从各账号远端草稿箱首条草稿创建发表任务（创建后自动开跑，无 start/schedule；可选 massSendNotify、commentEntries）',
    inputSchema: {
      type: 'object',
      properties: {
        accountIds: {
          type: 'array',
          items: { type: 'string' },
          description: '账号 ID 列表'
        },
        draftType: {
          type: 'string',
          enum: ['article', 'sticker'],
          description: '草稿类型：article 或 sticker'
        },
        massSendNotify: {
          type: 'boolean',
          description: '是否开启群发通知，缺省 true；false 表示本次发表不推送订阅通知'
        },
        commentEntries: COMMENT_ENTRIES_SCHEMA
      },
      required: ['accountIds', 'draftType'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_start_publish_task',
    description: '启动单条发表任务',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '发表任务 ID' }
      },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_start_publish_tasks_batch',
    description: '批量启动发表任务',
    inputSchema: {
      type: 'object',
      properties: {
        ids: {
          type: 'array',
          items: { type: 'string' },
          description: '发表任务 ID 列表'
        }
      },
      required: ['ids'],
      additionalProperties: false
    }
  },
  {
    name: 'yongcun_start_all_pending_publish_tasks',
    description: '启动全部可见账号下待执行的发表任务',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }
  }
]

/**
 * @param {Record<string, unknown>} args
 * @returns {Record<string, string | number | undefined>}
 */
function pickQuery(args, keys) {
  /** @type {Record<string, string | number | undefined>} */
  const query = {}
  for (const key of keys) {
    const value = args[key]
    if (value !== undefined && value !== null && value !== '') {
      query[key] = /** @type {string | number} */ (value)
    }
  }
  return query
}

/**
 * @param {Record<string, unknown>} args
 * @param {string[]} keys
 * @returns {Record<string, unknown>}
 */
function pickBody(args, keys) {
  /** @type {Record<string, unknown>} */
  const body = {}
  for (const key of keys) {
    if (args[key] !== undefined) {
      body[key] = args[key]
    }
  }
  return body
}

/**
 * @param {Record<string, unknown>} args
 * @param {string} key
 * @returns {string}
 */
function requireString(args, key) {
  const value = args[key]
  if (typeof value !== 'string' || !value) {
    throw new YongcunMcpError(`缺少参数 ${key}`)
  }
  return value
}

/**
 * @param {Record<string, unknown>} args
 */
function requireConfirm(args) {
  if (args.confirm !== true) {
    throw new YongcunMcpError('删除须设置 confirm=true')
  }
}

function parseForceArg(args) {
  return args.force !== false
}

/**
 * @param {Record<string, unknown>} args
 * @returns {Record<string, unknown>}
 */
function buildStatsBatchBody(args) {
  /** @type {Record<string, unknown>} */
  const body = { force: parseForceArg(args) }
  if (args.accountIds !== undefined) {
    const accountIds = args.accountIds
    if (!Array.isArray(accountIds) || !accountIds.every((x) => typeof x === 'string')) {
      throw new YongcunMcpError('accountIds 必须为字符串数组')
    }
    body.accountIds = accountIds
  }
  return body
}

/**
 * @param {string} name
 * @param {Record<string, unknown>} args
 */
/**
 * 服务端只认两位时分。桌面端 Bridge 侧也会补零，但这里先规整一遍，
 * 旧版桌面端（把校验失败压成 500 的那些）也能正常定时。
 * @param {unknown} raw
 */
function normalizeSchedule(raw) {
  if (raw === undefined) return undefined
  if (raw === null || typeof raw !== 'object') {
    throw new YongcunMcpError('schedule 须为 { dateLabel, hour, minute } 对象')
  }
  const schedule = /** @type {Record<string, unknown>} */ (raw)
  if (typeof schedule.dateLabel !== 'string' || !schedule.dateLabel.trim()) {
    throw new YongcunMcpError('schedule.dateLabel 须为 今天 | 明天 | X月X日')
  }
  return {
    dateLabel: schedule.dateLabel.trim(),
    hour: normalizeScheduleUnit(schedule.hour, 'hour'),
    minute: normalizeScheduleUnit(schedule.minute, 'minute')
  }
}

/**
 * @param {unknown} raw
 * @param {string} field
 */
function normalizeScheduleUnit(raw, field) {
  const text = typeof raw === 'string' ? raw.trim() : typeof raw === 'number' ? String(raw) : ''
  if (!/^\d{1,2}$/.test(text)) {
    throw new YongcunMcpError(`schedule.${field} 须为一或两位数字，如 "08"、"00"`)
  }
  return text.padStart(2, '0')
}

async function dispatchTool(name, args) {
  if (!visible(name)) throw new YongcunMcpError('凭据工具已隔离，请在受信任的本机终端自行操作')
  const config = await getConfig()

  if (workflows.has(name)) {
    return runAgent(workflows.get(name).name, args, (path, options) => request(config, path, options))
  }
  switch (name) {
    case 'yongcun_status':
      return request(config, '/v1/status')
    case 'yongcun_list_accounts':
      return request(config, '/v1/accounts', {
        query: pickQuery(args, ['groupId', 'tagId', 'q', 'type', 'quickFilter', 'remark', 'page', 'pageSize'])
      })
    case 'yongcun_get_account': {
      const id = args.id
      if (typeof id !== 'string' || !id) {
        throw new YongcunMcpError('缺少参数 id')
      }
      return request(config, `/v1/accounts/${encodeURIComponent(id)}`)
    }
    case 'yongcun_get_account_cookie': {
      const id = args.id
      if (typeof id !== 'string' || !id) {
        throw new YongcunMcpError('缺少参数 id')
      }
      const format = args.format ?? 'header'
      if (format !== 'header' && format !== 'json') {
        throw new YongcunMcpError('format 只支持 header 或 json')
      }
      const data = await request(config, `/v1/accounts/${encodeURIComponent(id)}/cookie`)
      if (format === 'json') {
        return { cookies: mpCookieHeaderToJsonItems(data?.cookie ?? '') }
      }
      return data
    }
    case 'yongcun_import_account_from_cookie': {
      const cookie = requireString(args, 'cookie')
      const confirmType = requireString(args, 'confirmType')
      if (confirmType !== 'self' && confirmType !== 'written_auth') {
        throw new YongcunMcpError('confirmType 须为 self 或 written_auth')
      }
      /** @type {Record<string, unknown>} */
      const body = { cookie, confirmType, channel: 'mcp' }
      if (args.groupId !== undefined) body.groupId = args.groupId
      if (args.owner !== undefined) body.owner = args.owner
      if (args.proxy !== undefined) {
        if (!args.proxy || typeof args.proxy !== 'object' || Array.isArray(args.proxy)) {
          throw new YongcunMcpError('proxy 无效')
        }
        body.proxy = args.proxy
      }
      return request(config, '/v1/accounts/import-cookie', { method: 'POST', body })
    }
    case 'yongcun_list_mp_drafts': {
      const accountId = args.accountId
      if (typeof accountId !== 'string' || !accountId) {
        throw new YongcunMcpError('缺少参数 accountId')
      }
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/mp-drafts`, {
        query: pickQuery(args, ['q', 'contentType', 'page', 'pageSize'])
      })
    }
    case 'yongcun_list_mp_published': {
      const accountId = args.accountId
      if (typeof accountId !== 'string' || !accountId) {
        throw new YongcunMcpError('缺少参数 accountId')
      }
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/mp-published`, {
        query: pickQuery(args, ['q', 'datePreset', 'from', 'to', 'page', 'pageSize'])
      })
    }
    case 'yongcun_delete_mp_draft': {
      const accountId = requireString(args, 'accountId')
      const draftId = requireString(args, 'draftId')
      requireConfirm(args)
      return request(
        config,
        `/v1/accounts/${encodeURIComponent(accountId)}/mp-drafts/${encodeURIComponent(draftId)}`,
        {
          method: 'DELETE',
          body: { confirm: true }
        }
      )
    }
    case 'yongcun_sync_mp_draft': {
      const accountId = requireString(args, 'accountId')
      const draftId = requireString(args, 'draftId')
      const targetAccountIds = args.targetAccountIds
      if (
        !Array.isArray(targetAccountIds) ||
        targetAccountIds.length === 0 ||
        !targetAccountIds.every((x) => typeof x === 'string')
      ) {
        throw new YongcunMcpError('targetAccountIds 须为非空字符串数组')
      }
      /** @type {Record<string, unknown>} */
      const body = { targetAccountIds }
      if (args.uploadToMaterial === true) {
        body.uploadToMaterial = true
      }
      return request(
        config,
        `/v1/accounts/${encodeURIComponent(accountId)}/mp-drafts/${encodeURIComponent(draftId)}/sync`,
        { method: 'POST', body }
      )
    }
    case 'yongcun_update_mp_published_private': {
      const accountId = requireString(args, 'accountId')
      const items = args.items
      if (!Array.isArray(items) || items.length === 0) {
        throw new YongcunMcpError('items 须为非空数组')
      }
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/mp-published/private`, {
        method: 'POST',
        body: { items }
      })
    }
    case 'yongcun_list_mp_images': {
      const accountId = requireString(args, 'accountId')
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/mp-images`, {
        query: pickQuery(args, ['groupId', 'page', 'pageSize'])
      })
    }
    case 'yongcun_upload_mp_image': {
      const accountId = requireString(args, 'accountId')
      const filePath = requireString(args, 'filePath')
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/mp-images`, {
        method: 'POST',
        body: { filePath }
      })
    }
    case 'yongcun_delete_mp_images': {
      const accountId = requireString(args, 'accountId')
      const imageIds = args.imageIds
      const groupIds = args.groupIds
      if (
        !Array.isArray(imageIds) ||
        imageIds.length === 0 ||
        !imageIds.every((x) => typeof x === 'number' && Number.isFinite(x))
      ) {
        throw new YongcunMcpError('imageIds 须为非空数字数组')
      }
      if (
        !Array.isArray(groupIds) ||
        groupIds.length === 0 ||
        !groupIds.every((x) => typeof x === 'number' && Number.isFinite(x))
      ) {
        throw new YongcunMcpError('groupIds 须为非空数字数组')
      }
      requireConfirm(args)
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/mp-images`, {
        method: 'DELETE',
        body: { imageIds, groupIds, confirm: true }
      })
    }
    case 'yongcun_list_manuscripts':
      return request(config, '/v1/manuscripts', {
        query: pickQuery(args, ['q', 'categoryId', 'assigned', 'saved', 'cover', 'sourceUrl', 'summary', 'page', 'pageSize'])
      })
    case 'yongcun_get_manuscript': {
      const id = args.id
      if (typeof id !== 'string' || !id) {
        throw new YongcunMcpError('缺少参数 id')
      }
      const include = typeof args.include === 'string' ? args.include : undefined
      return request(config, `/v1/manuscripts/${encodeURIComponent(id)}`, {
        query: include ? { include } : undefined
      })
    }
    case 'yongcun_list_draft_tasks':
      return request(config, '/v1/batch-draft-tasks', {
        query: pickQuery(args, ['q', 'status', 'contentType', 'completed', 'publish', 'page', 'pageSize'])
      })
    case 'yongcun_get_draft_task': {
      const id = args.id
      if (typeof id !== 'string' || !id) {
        throw new YongcunMcpError('缺少参数 id')
      }
      return request(config, `/v1/batch-draft-tasks/${encodeURIComponent(id)}`)
    }
    case 'yongcun_list_publish_tasks':
      return request(config, '/v1/publish-tasks', {
        query: pickQuery(args, ['q', 'status', 'page', 'pageSize'])
      })
    case 'yongcun_get_publish_task': {
      const id = args.id
      if (typeof id !== 'string' || !id) {
        throw new YongcunMcpError('缺少参数 id')
      }
      return request(config, `/v1/publish-tasks/${encodeURIComponent(id)}`)
    }
    case 'yongcun_list_comment_tasks':
      return request(config, '/v1/comment-tasks', {
        query: pickQuery(args, ['q', 'status', 'page', 'pageSize'])
      })
    case 'yongcun_get_comment_task': {
      const id = args.id
      if (typeof id !== 'string' || !id) {
        throw new YongcunMcpError('缺少参数 id')
      }
      return request(config, `/v1/comment-tasks/${encodeURIComponent(id)}`)
    }
    case 'yongcun_create_comment_tasks': {
      const source = args.source
      if (
        source !== 'publish_tasks' &&
        source !== 'draft_tasks' &&
        source !== 'mp_published'
      ) {
        throw new YongcunMcpError('source 须为 publish_tasks、draft_tasks 或 mp_published')
      }
      const commentEntries = args.commentEntries
      if (!Array.isArray(commentEntries) || commentEntries.length === 0) {
        throw new YongcunMcpError('commentEntries 须为非空数组')
      }
      /** @type {Record<string, unknown>} */
      const body = {
        source,
        commentEntries,
        start: args.start !== undefined ? args.start : true
      }
      if (source === 'publish_tasks') {
        const publishTaskIds = args.publishTaskIds
        if (
          !Array.isArray(publishTaskIds) ||
          publishTaskIds.length === 0 ||
          !publishTaskIds.every((x) => typeof x === 'string')
        ) {
          throw new YongcunMcpError('publishTaskIds 须为非空字符串数组')
        }
        body.publishTaskIds = publishTaskIds
      } else if (source === 'draft_tasks') {
        const batchDraftTaskIds = args.batchDraftTaskIds
        if (
          !Array.isArray(batchDraftTaskIds) ||
          batchDraftTaskIds.length === 0 ||
          !batchDraftTaskIds.every((x) => typeof x === 'string')
        ) {
          throw new YongcunMcpError('batchDraftTaskIds 须为非空字符串数组')
        }
        body.batchDraftTaskIds = batchDraftTaskIds
      } else {
        const accountId = args.accountId
        if (typeof accountId !== 'string' || !accountId) {
          throw new YongcunMcpError('mp_published 须传 accountId')
        }
        const posts = args.posts
        if (!Array.isArray(posts) || posts.length === 0) {
          throw new YongcunMcpError('posts 须为非空数组')
        }
        body.accountId = accountId
        body.posts = posts
      }
      return request(config, '/v1/comment-tasks', { method: 'POST', body })
    }
    case 'yongcun_list_groups':
      return request(config, '/v1/groups', {
        query: pickQuery(args, ['q', 'page', 'pageSize'])
      })
    case 'yongcun_get_group': {
      const id = args.id
      if (typeof id !== 'string' || !id) {
        throw new YongcunMcpError('缺少参数 id')
      }
      return request(config, `/v1/groups/${encodeURIComponent(id)}`)
    }
    case 'yongcun_list_tags':
      return request(config, '/v1/tags', {
        query: pickQuery(args, ['q', 'page', 'pageSize'])
      })
    case 'yongcun_get_tag': {
      const id = args.id
      if (typeof id !== 'string' || !id) {
        throw new YongcunMcpError('缺少参数 id')
      }
      return request(config, `/v1/tags/${encodeURIComponent(id)}`)
    }
    case 'yongcun_list_ip_proxies':
      return request(config, '/v1/ip-proxies', {
        query: pickQuery(args, ['q', 'status', 'groupId', 'page', 'pageSize'])
      })
    case 'yongcun_get_ip_proxy': {
      const id = args.id
      if (typeof id !== 'string' || !id) {
        throw new YongcunMcpError('缺少参数 id')
      }
      return request(config, `/v1/ip-proxies/${encodeURIComponent(id)}`)
    }
    case 'yongcun_list_categories':
      return request(config, '/v1/manuscript-categories', {
        query: pickQuery(args, ['q', 'page', 'pageSize'])
      })
    case 'yongcun_get_category': {
      const id = args.id
      if (typeof id !== 'string' || !id) {
        throw new YongcunMcpError('缺少参数 id')
      }
      return request(config, `/v1/manuscript-categories/${encodeURIComponent(id)}`)
    }
    case 'yongcun_list_employees':
      return request(config, '/v1/employees', {
        query: pickQuery(args, ['q', 'page', 'pageSize'])
      })
    case 'yongcun_get_employee': {
      const id = args.id
      if (typeof id !== 'string' || !id) {
        throw new YongcunMcpError('缺少参数 id')
      }
      return request(config, `/v1/employees/${encodeURIComponent(id)}`)
    }
    case 'yongcun_patch_account': {
      const accountId = requireString(args, 'accountId')
      const body = pickBody(args, ['owner', 'remark1', 'remark2'])
      if (Object.keys(body).length === 0) {
        throw new YongcunMcpError('至少提供一个可更新字段：owner、remark1、remark2')
      }
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}`, {
        method: 'PATCH',
        body
      })
    }
    case 'yongcun_move_account_group': {
      const accountId = requireString(args, 'accountId')
      const groupId = requireString(args, 'groupId')
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/move-group`, {
        method: 'POST',
        body: { groupId }
      })
    }
    case 'yongcun_set_account_tags': {
      const accountId = requireString(args, 'accountId')
      const tagIds = args.tagIds
      if (!Array.isArray(tagIds) || !tagIds.every((x) => typeof x === 'string')) {
        throw new YongcunMcpError('tagIds 必须为字符串数组')
      }
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/tags`, {
        method: 'PUT',
        body: { tagIds }
      })
    }
    case 'yongcun_create_group': {
      const name = requireString(args, 'name')
      return request(config, '/v1/groups', {
        method: 'POST',
        body: { ...pickBody(args, ['description', 'color', 'sort']), name }
      })
    }
    case 'yongcun_update_group': {
      const id = requireString(args, 'id')
      const body = pickBody(args, ['name', 'description', 'color', 'sort'])
      if (Object.keys(body).length === 0) {
        throw new YongcunMcpError('至少提供一个可更新字段：name、description、color、sort')
      }
      return request(config, `/v1/groups/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body
      })
    }
    case 'yongcun_delete_group': {
      const id = requireString(args, 'id')
      requireConfirm(args)
      return request(config, `/v1/groups/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        body: { confirm: true }
      })
    }
    case 'yongcun_create_tag': {
      const name = requireString(args, 'name')
      return request(config, '/v1/tags', {
        method: 'POST',
        body: { ...pickBody(args, ['color', 'sort']), name }
      })
    }
    case 'yongcun_update_tag': {
      const id = requireString(args, 'id')
      const body = pickBody(args, ['name', 'color', 'sort'])
      if (Object.keys(body).length === 0) {
        throw new YongcunMcpError('至少提供一个可更新字段：name、color、sort')
      }
      return request(config, `/v1/tags/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body
      })
    }
    case 'yongcun_delete_tag': {
      const id = requireString(args, 'id')
      requireConfirm(args)
      return request(config, `/v1/tags/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        body: { confirm: true }
      })
    }
    case 'yongcun_create_ip_proxy': {
      const host = requireString(args, 'host')
      const port = args.port
      const type = requireString(args, 'type')
      if (typeof port !== 'number' || !Number.isFinite(port)) {
        throw new YongcunMcpError('缺少或无效参数 port')
      }
      return request(config, '/v1/ip-proxies', {
        method: 'POST',
        body: {
          ...pickBody(args, [
            'label',
            'region',
            'username',
            'password',
            'anonymity',
            'remark',
            'extractUrl',
            'exitIp',
            'groupId'
          ]),
          host,
          port,
          type
        }
      })
    }
    case 'yongcun_update_ip_proxy': {
      const id = requireString(args, 'id')
      const body = pickBody(args, [
        'label',
        'host',
        'port',
        'type',
        'region',
        'username',
        'password',
        'anonymity',
        'remark',
        'extractUrl',
        'exitIp',
        'status',
        'latency',
        'groupId'
      ])
      if (Object.keys(body).length === 0) {
        throw new YongcunMcpError('至少提供一个可更新字段')
      }
      return request(config, `/v1/ip-proxies/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body
      })
    }
    case 'yongcun_delete_ip_proxy': {
      const id = requireString(args, 'id')
      requireConfirm(args)
      return request(config, `/v1/ip-proxies/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        body: { confirm: true }
      })
    }
    case 'yongcun_batch_create_ip_proxies': {
      const items = args.items
      if (!Array.isArray(items)) {
        throw new YongcunMcpError('items 必须为数组')
      }
      return request(config, '/v1/ip-proxies/batch', {
        method: 'POST',
        body: { items }
      })
    }
    case 'yongcun_move_ip_proxies': {
      const ids = args.ids
      if (!Array.isArray(ids) || !ids.every((x) => typeof x === 'string')) {
        throw new YongcunMcpError('ids 必须为字符串数组')
      }
      /** @type {Record<string, unknown>} */
      const body = { ids }
      if (args.groupId !== undefined) {
        body.groupId = args.groupId
      }
      return request(config, '/v1/ip-proxies/move-group', { method: 'POST', body })
    }
    case 'yongcun_test_ip_proxy': {
      const id = requireString(args, 'id')
      return request(config, `/v1/ip-proxies/${encodeURIComponent(id)}/test`, { method: 'POST' })
    }
    case 'yongcun_import_ip_proxies': {
      const filename = requireString(args, 'filename')
      const contentBase64 = requireString(args, 'contentBase64')
      /** @type {Record<string, unknown>} */
      const body = { filename, contentBase64 }
      if (args.groupId !== undefined) {
        body.groupId = args.groupId
      }
      return request(config, '/v1/ip-proxies/import', { method: 'POST', body })
    }
    case 'yongcun_get_job': {
      const id = requireString(args, 'id')
      return request(config, `/v1/jobs/${encodeURIComponent(id)}`)
    }
    case 'yongcun_bind_accounts_proxy': {
      const accountIds = args.accountIds
      if (!Array.isArray(accountIds) || !accountIds.every((x) => typeof x === 'string')) {
        throw new YongcunMcpError('accountIds 必须为字符串数组')
      }
      const payload = args.payload
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new YongcunMcpError('payload 无效')
      }
      return request(config, '/v1/accounts/bind-proxy', {
        method: 'POST',
        body: { accountIds, payload }
      })
    }
    case 'yongcun_detect_account_proxy': {
      const accountId = requireString(args, 'accountId')
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/proxy/detect`, {
        method: 'POST'
      })
    }
    case 'yongcun_detect_account_proxy_batch': {
      const accountIds = args.accountIds
      if (!Array.isArray(accountIds) || !accountIds.every((x) => typeof x === 'string')) {
        throw new YongcunMcpError('accountIds 必须为字符串数组')
      }
      return request(config, '/v1/accounts/proxy/detect-batch', {
        method: 'POST',
        body: { accountIds }
      })
    }
    case 'yongcun_refresh_account': {
      const accountId = requireString(args, 'accountId')
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/refresh`, {
        method: 'POST',
        body: { force: parseForceArg(args) }
      })
    }
    case 'yongcun_refresh_account_metrics': {
      const accountId = requireString(args, 'accountId')
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/refresh-metrics`, {
        method: 'POST',
        body: { force: parseForceArg(args) }
      })
    }
    case 'yongcun_refresh_account_metrics_batch':
      return request(config, '/v1/accounts/refresh-metrics-batch', {
        method: 'POST',
        body: buildStatsBatchBody(args)
      })
    case 'yongcun_detect_account': {
      const accountId = requireString(args, 'accountId')
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/detect`, {
        method: 'POST',
        body: { force: parseForceArg(args) }
      })
    }
    case 'yongcun_detect_account_batch':
      return request(config, '/v1/accounts/detect-batch', {
        method: 'POST',
        body: buildStatsBatchBody(args)
      })
    case 'yongcun_detect_account_mass_send_protect': {
      const accountId = requireString(args, 'accountId')
      return request(
        config,
        `/v1/accounts/${encodeURIComponent(accountId)}/mass-send-protect/detect`,
        { method: 'POST' }
      )
    }
    case 'yongcun_detect_account_mass_send_protect_batch': {
      const accountIds = args.accountIds
      if (accountIds !== undefined && (!Array.isArray(accountIds) || !accountIds.every((x) => typeof x === 'string'))) {
        throw new YongcunMcpError('accountIds 必须为字符串数组')
      }
      return request(config, '/v1/accounts/mass-send-protect/detect-batch', {
        method: 'POST',
        body: accountIds === undefined ? {} : { accountIds }
      })
    }
    case 'yongcun_refresh_account_unread': {
      const accountId = requireString(args, 'accountId')
      return request(config, `/v1/accounts/${encodeURIComponent(accountId)}/refresh-unread`, {
        method: 'POST',
        body: { force: parseForceArg(args) }
      })
    }
    case 'yongcun_refresh_account_unread_batch':
      return request(config, '/v1/accounts/refresh-unread-batch', {
        method: 'POST',
        body: buildStatsBatchBody(args)
      })
    case 'yongcun_test_proxy_connectivity': {
      const host = requireString(args, 'host')
      const port = args.port
      const type = requireString(args, 'type')
      if (typeof port !== 'number' || !Number.isFinite(port)) {
        throw new YongcunMcpError('缺少或无效参数 port')
      }
      return request(config, '/v1/proxy/test', {
        method: 'POST',
        body: {
          ...pickBody(args, ['username', 'password']),
          host,
          port,
          type
        }
      })
    }
    case 'yongcun_proxy_lookup_exit_ip': {
      const host = requireString(args, 'host')
      const port = args.port
      const type = requireString(args, 'type')
      if (typeof port !== 'number' || !Number.isFinite(port)) {
        throw new YongcunMcpError('缺少或无效参数 port')
      }
      return request(config, '/v1/proxy/lookup-exit-ip', {
        method: 'POST',
        body: {
          ...pickBody(args, ['username', 'password']),
          host,
          port,
          type
        }
      })
    }
    case 'yongcun_import_manuscripts_from_paths': {
      const paths = args.paths
      if (!Array.isArray(paths) || paths.length === 0 || !paths.every((x) => typeof x === 'string')) {
        throw new YongcunMcpError('paths 须为非空字符串数组')
      }
      /** @type {Record<string, unknown>} */
      const body = { paths }
      if (args.categoryId !== undefined) body.categoryId = args.categoryId
      if (args.themeId !== undefined) body.themeId = args.themeId
      if (args.stripDuplicateTitleEnabled !== undefined) {
        body.stripDuplicateTitleEnabled = args.stripDuplicateTitleEnabled
      }
      if (args.stripImageMetadataEnabled !== undefined) {
        body.stripImageMetadataEnabled = args.stripImageMetadataEnabled
      }
      if (args.htmlTitleSource !== undefined) {
        body.htmlTitleSource = args.htmlTitleSource
      }
      return request(config, '/v1/manuscripts/import-paths', { method: 'POST', body })
    }
    case 'yongcun_import_manuscripts_from_links': {
      const urls = args.urls
      if (!Array.isArray(urls) || urls.length === 0 || !urls.every((x) => typeof x === 'string')) {
        throw new YongcunMcpError('urls 须为非空字符串数组')
      }
      /** @type {Record<string, unknown>} */
      const body = { urls }
      if (args.categoryId !== undefined) body.categoryId = args.categoryId
      if (args.themeId !== undefined) body.themeId = args.themeId
      return request(config, '/v1/manuscripts/import-links', { method: 'POST', body })
    }
    case 'yongcun_list_manuscript_body_images': {
      const manuscriptId = requireString(args, 'manuscriptId')
      return request(config, `/v1/manuscripts/${encodeURIComponent(manuscriptId)}/body-images`)
    }
    case 'yongcun_set_manuscript_cover': {
      const manuscriptId = requireString(args, 'manuscriptId')
      const source = requireString(args, 'source')
      if (source !== 'local' && source !== 'url' && source !== 'body' && source !== 'clear') {
        throw new YongcunMcpError('source 须为 local、url、body 或 clear')
      }
      /** @type {Record<string, unknown>} */
      const body = { source }
      if (source === 'local') {
        body.filePath = requireString(args, 'filePath')
      } else if (source === 'url') {
        body.url = requireString(args, 'url')
      } else if (source === 'body') {
        const index = args.bodyImageIndex
        if (typeof index !== 'number' || !Number.isInteger(index) || index < 1) {
          throw new YongcunMcpError('bodyImageIndex 须为 ≥1 的整数')
        }
        body.bodyImageIndex = index
      }
      if ((source === 'local' || source === 'body') && args.stripImageMetadataEnabled !== undefined) {
        body.stripImageMetadataEnabled = args.stripImageMetadataEnabled
      }
      return request(config, `/v1/manuscripts/${encodeURIComponent(manuscriptId)}/cover`, {
        method: 'PUT',
        body
      })
    }
    case 'yongcun_set_manuscript_source_url': {
      const manuscriptId = requireString(args, 'manuscriptId')
      const source = requireString(args, 'source')
      if (source !== 'url' && source !== 'clear') {
        throw new YongcunMcpError('source 须为 url 或 clear')
      }
      /** @type {Record<string, unknown>} */
      const body = { source }
      if (source === 'url') {
        body.url = requireString(args, 'url')
      }
      return request(config, `/v1/manuscripts/${encodeURIComponent(manuscriptId)}/source-url`, {
        method: 'PUT',
        body
      })
    }
    case 'yongcun_set_manuscript_summary': {
      const manuscriptId = requireString(args, 'manuscriptId')
      const source = requireString(args, 'source')
      if (source !== 'text' && source !== 'clear') {
        throw new YongcunMcpError('source 须为 text 或 clear')
      }
      /** @type {Record<string, unknown>} */
      const body = { source }
      if (source === 'text') {
        body.text = requireString(args, 'text')
      }
      return request(config, `/v1/manuscripts/${encodeURIComponent(manuscriptId)}/summary`, {
        method: 'PUT',
        body
      })
    }
    case 'yongcun_delete_manuscripts': {
      const manuscriptIds = args.manuscriptIds
      if (
        !Array.isArray(manuscriptIds) ||
        manuscriptIds.length === 0 ||
        !manuscriptIds.every((item) => typeof item === 'string')
      ) {
        throw new YongcunMcpError('manuscriptIds 须为非空字符串数组')
      }
      requireConfirm(args)
      return request(config, '/v1/manuscripts/delete', {
        method: 'POST',
        body: { ids: manuscriptIds, confirm: true }
      })
    }
    case 'yongcun_get_manuscript_typography': {
      const manuscriptId = requireString(args, 'manuscriptId')
      return request(config, `/v1/manuscripts/${encodeURIComponent(manuscriptId)}/typography`)
    }
    case 'yongcun_set_manuscripts_typography': {
      const manuscriptIds = args.manuscriptIds
      if (
        !Array.isArray(manuscriptIds) ||
        manuscriptIds.length === 0 ||
        !manuscriptIds.every((x) => typeof x === 'string')
      ) {
        throw new YongcunMcpError('manuscriptIds 须为非空字符串数组')
      }
      const typography = args.typography
      if (
        !typography ||
        typeof typography !== 'object' ||
        Array.isArray(typography) ||
        Object.keys(typography).length === 0
      ) {
        throw new YongcunMcpError('typography 须为非空对象')
      }
      return request(config, '/v1/manuscripts/typography', {
        method: 'PUT',
        body: { manuscriptIds, typography }
      })
    }
    case 'yongcun_list_manuscript_themes':
      return request(config, '/v1/manuscript-themes')
    case 'yongcun_set_manuscript_theme': {
      const manuscriptId = requireString(args, 'manuscriptId')
      const source = requireString(args, 'source')
      if (source !== 'theme' && source !== 'clear') {
        throw new YongcunMcpError('source 须为 theme 或 clear')
      }
      /** @type {Record<string, unknown>} */
      const body = { source }
      if (source === 'theme') {
        body.themeId = requireString(args, 'themeId')
      }
      return request(config, `/v1/manuscripts/${encodeURIComponent(manuscriptId)}/theme`, {
        method: 'PUT',
        body
      })
    }
    case 'yongcun_set_manuscripts_theme': {
      const manuscriptIds = args.manuscriptIds
      if (
        !Array.isArray(manuscriptIds) ||
        manuscriptIds.length === 0 ||
        !manuscriptIds.every((x) => typeof x === 'string')
      ) {
        throw new YongcunMcpError('manuscriptIds 须为非空字符串数组')
      }
      const themeId = args.themeId
      if (themeId !== null && (typeof themeId !== 'string' || !themeId)) {
        throw new YongcunMcpError('themeId 须为非空字符串或 null（null 表示清除）')
      }
      return request(config, '/v1/manuscripts/theme', {
        method: 'PUT',
        body: { manuscriptIds, themeId }
      })
    }
    case 'yongcun_insert_manuscript_images': {
      const manuscriptId = requireString(args, 'manuscriptId')
      const images = args.images
      if (!Array.isArray(images) || images.length === 0 || !images.every((x) => x && typeof x === 'object')) {
        throw new YongcunMcpError('images 须为非空对象数组')
      }
      const position = typeof args.position === 'string' ? args.position : 'article_start'
      const allowed = new Set([
        'article_start',
        'article_end',
        'before_paragraph',
        'after_paragraph',
        'custom_after_paragraph'
      ])
      if (!allowed.has(position)) {
        throw new YongcunMcpError(
          'position 须为 article_start、article_end、before_paragraph、after_paragraph 或 custom_after_paragraph'
        )
      }
      /** @type {Record<string, unknown>} */
      const body = { position, images }
      if (position === 'custom_after_paragraph') {
        const paragraphIndex = args.paragraphIndex
        if (
          typeof paragraphIndex !== 'number' ||
          !Number.isInteger(paragraphIndex) ||
          paragraphIndex < 1
        ) {
          throw new YongcunMcpError(
            'paragraphIndex 须为不小于 1 的整数（custom_after_paragraph 时必填，插在第 N 段之后）'
          )
        }
        body.paragraphIndex = paragraphIndex
        const sequential = args.paragraphSequential
        if (sequential !== undefined && typeof sequential !== 'boolean') {
          throw new YongcunMcpError('paragraphSequential 须为 boolean')
        }
        if (sequential === true) body.paragraphSequential = true
      }
      return request(config, `/v1/manuscripts/${encodeURIComponent(manuscriptId)}/insert-images`, {
        method: 'PUT',
        body
      })
    }
    case 'yongcun_create_batch_draft_task': {
      const accountId = requireString(args, 'accountId')
      const manuscriptIds = args.manuscriptIds
      if (
        !Array.isArray(manuscriptIds) ||
        manuscriptIds.length === 0 ||
        !manuscriptIds.every((x) => typeof x === 'string')
      ) {
        throw new YongcunMcpError('manuscriptIds 须为非空字符串数组')
      }
      /** @type {Record<string, unknown>} */
      const body = {
        ...pickBody(args, [
          'contentMode',
          'layoutMode',
          'defaultCoverImageIndex',
          'mergeMode',
          'uploadMode',
          'manuscriptsPerTweet',
          'imageDedupEnabled',
          'noteEmptyTitleEnabled',
          'autoClearAfterSave',
          'commentConfig',
          'originalityConfig',
          'rewardConfig',
          'claimSourceConfig',
          'adConfig',
          'followUpPublishSchedule',
          'start'
        ]),
        accountId,
        manuscriptIds
      }
      return request(config, '/v1/batch-draft-tasks', { method: 'POST', body })
    }
    case 'yongcun_create_split_batch_draft_tasks': {
      const accountId = requireString(args, 'accountId')
      const manuscriptIds = args.manuscriptIds
      if (
        !Array.isArray(manuscriptIds) ||
        manuscriptIds.length === 0 ||
        !manuscriptIds.every((x) => typeof x === 'string')
      ) {
        throw new YongcunMcpError('manuscriptIds 须为非空字符串数组')
      }
      /** @type {Record<string, unknown>} */
      const body = {
        accountId,
        manuscriptIds,
        ...pickBody(args, [
          'contentMode',
          'layoutMode',
          'defaultCoverImageIndex',
          'mergeMode',
          'uploadMode',
          'manuscriptsPerTweet',
          'randomMin',
          'randomMax',
          'chunkSizes',
          'imageDedupEnabled',
          'noteEmptyTitleEnabled',
          'autoClearAfterSave',
          'commentConfig',
          'originalityConfig',
          'rewardConfig',
          'claimSourceConfig',
          'adConfig',
          'followUpPublishSchedule',
          'start'
        ])
      }
      return request(config, '/v1/batch-draft-tasks/create-split', { method: 'POST', body })
    }
    case 'yongcun_start_batch_draft_task': {
      const id = requireString(args, 'id')
      return request(config, `/v1/batch-draft-tasks/${encodeURIComponent(id)}/start`, {
        method: 'POST',
        body: {}
      })
    }
    case 'yongcun_cancel_batch_draft_task': {
      const id = requireString(args, 'id')
      return request(config, `/v1/batch-draft-tasks/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        body: {}
      })
    }
    case 'yongcun_delete_batch_draft_task': {
      const id = requireString(args, 'id')
      requireConfirm(args)
      return request(config, `/v1/batch-draft-tasks/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        body: { confirm: true }
      })
    }
    case 'yongcun_create_publish_tasks_from_batch_draft': {
      const batchDraftTaskIds = args.batchDraftTaskIds
      if (
        !Array.isArray(batchDraftTaskIds) ||
        batchDraftTaskIds.length === 0 ||
        !batchDraftTaskIds.every((x) => typeof x === 'string')
      ) {
        throw new YongcunMcpError('batchDraftTaskIds 须为非空字符串数组')
      }
      /** @type {Record<string, unknown>} */
      const body = { batchDraftTaskIds }
      if (args.schedule !== undefined) body.schedule = normalizeSchedule(args.schedule)
      if (args.massSendNotify !== undefined) body.massSendNotify = args.massSendNotify
      if (args.commentEntries !== undefined) body.commentEntries = args.commentEntries
      if (args.start !== undefined) body.start = args.start
      return request(config, '/v1/publish-tasks/from-batch-draft', { method: 'POST', body })
    }
    case 'yongcun_create_publish_tasks_from_drafts': {
      const drafts = args.drafts
      if (!Array.isArray(drafts) || drafts.length === 0) {
        throw new YongcunMcpError('drafts 须为非空数组')
      }
      /** @type {Record<string, unknown>} */
      const body = { drafts }
      if (args.schedule !== undefined) body.schedule = normalizeSchedule(args.schedule)
      if (args.massSendNotify !== undefined) body.massSendNotify = args.massSendNotify
      if (args.commentEntries !== undefined) body.commentEntries = args.commentEntries
      if (args.start !== undefined) body.start = args.start
      return request(config, '/v1/publish-tasks/from-drafts', { method: 'POST', body })
    }
    case 'yongcun_create_publish_tasks_from_first_drafts': {
      const accountIds = args.accountIds
      if (
        !Array.isArray(accountIds) ||
        accountIds.length === 0 ||
        !accountIds.every((x) => typeof x === 'string')
      ) {
        throw new YongcunMcpError('accountIds 须为非空字符串数组')
      }
      const draftType = args.draftType
      if (draftType !== 'article' && draftType !== 'sticker') {
        throw new YongcunMcpError('draftType 须为 article 或 sticker')
      }
      /** @type {Record<string, unknown>} */
      const firstDraftsBody = { accountIds, draftType }
      if (args.massSendNotify !== undefined) {
        firstDraftsBody.massSendNotify = args.massSendNotify
      }
      if (args.commentEntries !== undefined) {
        firstDraftsBody.commentEntries = args.commentEntries
      }
      return request(config, '/v1/publish-tasks/from-first-drafts', {
        method: 'POST',
        body: firstDraftsBody
      })
    }
    case 'yongcun_start_publish_task': {
      const id = requireString(args, 'id')
      return request(config, `/v1/publish-tasks/${encodeURIComponent(id)}/start`, {
        method: 'POST',
        body: {}
      })
    }
    case 'yongcun_start_publish_tasks_batch': {
      const ids = args.ids
      if (!Array.isArray(ids) || ids.length === 0 || !ids.every((x) => typeof x === 'string')) {
        throw new YongcunMcpError('ids 须为非空字符串数组')
      }
      return request(config, '/v1/publish-tasks/start-batch', {
        method: 'POST',
        body: { ids }
      })
    }
    case 'yongcun_start_all_pending_publish_tasks':
      return request(config, '/v1/publish-tasks/start-all-pending', {
        method: 'POST',
        body: {}
      })
    default:
      throw new YongcunMcpError(`未知工具: ${name}`, { code: 'UNKNOWN_TOOL' })
  }
}

/**
 * @param {unknown} message
 * @returns {Promise<{ id?: string | number, result?: unknown, error?: { code: number, message: string } } | null>}
 */
async function handleMessage(message) {
  if (!message || typeof message !== 'object') {
    return null
  }

  const msg = /** @type {Record<string, unknown>} */ (message)
  const method = msg.method
  const id = msg.id
  const hasId = id !== undefined && id !== null

  if (typeof method !== 'string') {
    return hasId
      ? { id: /** @type {string | number} */ (id), error: { code: -32600, message: 'Invalid Request' } }
      : null
  }

  if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
    return null
  }

  if (!hasId) return null
  if (method === 'ping') return { id, result: {} }

  if (method === 'initialize') {
    return {
      id: /** @type {string | number} */ (id),
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION }
      }
    }
  }

  if (method === 'tools/list') {
    return {
      id: /** @type {string | number} */ (id),
      result: { tools: TOOLS.filter(tool => visible(tool.name)) }
    }
  }

  if (method === 'tools/call') {
    const params = msg.params
    const toolName =
      params && typeof params === 'object' && typeof /** @type {Record<string, unknown>} */ (params).name === 'string'
        ? /** @type {Record<string, unknown>} */ (params).name
        : undefined
    const toolArgs =
      params && typeof params === 'object' && /** @type {Record<string, unknown>} */ (params).arguments
        ? /** @type {Record<string, unknown>} */ (/** @type {Record<string, unknown>} */ (params).arguments)
        : {}

    if (!toolName) {
      return {
        id: /** @type {string | number} */ (id),
        error: { code: -32602, message: 'Missing tool name' }
      }
    }

    try {
      const data = await dispatchTool(toolName, toolArgs)
      return {
        id: /** @type {string | number} */ (id),
        result: {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }]
        }
      }
    } catch (error) {
      const messageText = error instanceof Error ? error.message : String(error)
      return {
        id: /** @type {string | number} */ (id),
        result: {
          content: [{ type: 'text', text: messageText }],
          isError: true
        }
      }
    }
  }

  if (hasId) {
    return {
      id: /** @type {string | number} */ (id),
      error: { code: -32601, message: `Method not found: ${method}` }
    }
  }

  return null
}

// 标准 stdio 使用换行分隔 JSON。首条消息若带长度头，则保留旧客户端的帧格式。
let framed
function sendMessage(payload) {
  const body = JSON.stringify({ jsonrpc: '2.0', ...payload })
  process.stdout.write(framed
    ? `Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`
    : body + '\n')
}

async function respond(raw) {
  let message
  try {
    message = JSON.parse(raw)
  } catch {
    sendMessage({ id: null, error: { code: -32700, message: 'Parse error' } })
    return
  }
  try {
    const response = await handleMessage(message)
    if (response) sendMessage(response)
  } catch (error) {
    if (message?.id != null) {
      sendMessage({ id: message.id, error: { code: -32603, message: error.message } })
    }
  }
}

let buffer = Buffer.alloc(0)
for await (const chunk of process.stdin) {
  buffer = Buffer.concat([buffer, chunk])
  while (buffer.length) {
    const newline = buffer.indexOf(10)
    if (newline < 0) break
    const line = buffer.toString('utf8', 0, newline).trim()
    if (!line) {
      buffer = buffer.subarray(newline + 1)
      continue
    }
    const header = /^Content-Length:\s*(\d+)$/i.exec(line)
    framed ??= Boolean(header)
    if (framed && header) {
      const end = buffer.indexOf('\r\n\r\n')
      if (end < 0) break
      const size = Number(header[1])
      if (!Number.isSafeInteger(size)) throw new Error('帧长度无效')
      const start = end + 4
      if (buffer.length < start + size) break
      void respond(buffer.toString('utf8', start, start + size))
      buffer = buffer.subarray(start + size)
    } else {
      void respond(line)
      buffer = buffer.subarray(newline + 1)
    }
  }
}
