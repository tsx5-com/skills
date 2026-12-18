# 永存 · MCP 工具和参数

通过本机 `yongcun-mcp` 使用。调用 `yongcun_status` 核对会话，再按 `tools/list` 返回的参数规范操作。列表反映工具能力，具体接口取决于当前桌面端。写入和发表须有明确授权。不要在会把敏感参数或结果发送给外部模型的环境中调用 Cookie 导入、导出工具。

| 工具 | 说明 |
|------|------|
| `yongcun_status` | Bridge 与登录状态 |
| `yongcun_list_accounts` / `yongcun_get_account` | 账号（含过滤参数）；**不含 cookie** |
| `yongcun_get_account_cookie` | 单账号 Cookie（1.4.0；须 `cookieExport` 权限，员工看主账号权限；1.11.0 起 `format: "json"` 返回比特浏览器可导入的 `{ cookies: [...] }`） |
| `yongcun_import_account_from_cookie` | Cookie 导入添加账号（1.5.0；`cookie` + 必填 `confirmType`=`self`\|`written_auth` + 可选 `groupId` / `owner` / `proxy`） |
| `yongcun_list_manuscripts` / `yongcun_get_manuscript` | 稿件 |
| `yongcun_list_draft_tasks` / `yongcun_get_draft_task` | 存稿任务 |
| `yongcun_list_publish_tasks` / `yongcun_get_publish_task` | 发表任务 |
| `yongcun_list_groups` / `yongcun_get_group` | 分组 |
| `yongcun_list_tags` / `yongcun_get_tag` | 标签 |
| `yongcun_list_ip_proxies` / `yongcun_get_ip_proxy` | 代理 IP |
| `yongcun_list_categories` / `yongcun_get_category` | 稿件分类 |
| `yongcun_list_employees` / `yongcun_get_employee` | 员工（主账号） |
| `yongcun_list_mp_drafts` | 公众号远端草稿箱（`accountId` + `q` / `contentType` / 分页） |
| `yongcun_list_mp_published` | 公众号远端发表记录（`accountId` + `q` / `datePreset` / `from`+`to` / 分页） |
| `yongcun_delete_mp_draft` | 删除远端草稿（须 `confirm: true`） |
| `yongcun_sync_mp_draft` | 草稿另存到其他账号（全同步，可能较久） |
| `yongcun_update_mp_published_private` | 已发表设/取消仅自己可见 |
| `yongcun_list_mp_images` | 素材库图片列表 |
| `yongcun_upload_mp_image` | 上传素材（`filePath` 须本机绝对路径、同机可读） |
| `yongcun_delete_mp_images` | 删除素材图（须 `confirm: true` 与 `groupIds`） |
| `yongcun_patch_account` | 修改号主和备注 |
| `yongcun_move_account_group` | 移组 |
| `yongcun_set_account_tags` | 设标签（全量替换） |
| `yongcun_create_group` / `yongcun_update_group` / `yongcun_delete_group` | 分组 CRUD（delete 须 `confirm: true`） |
| `yongcun_create_tag` / `yongcun_update_tag` / `yongcun_delete_tag` | 标签 CRUD（delete 须 `confirm: true`） |
| `yongcun_create_ip_proxy` / `yongcun_update_ip_proxy` / `yongcun_delete_ip_proxy` | 代理 CRUD（delete 须 `confirm: true`） |
| `yongcun_batch_create_ip_proxies` / `yongcun_move_ip_proxies` | 批量创建 / 移组 |
| `yongcun_test_ip_proxy` | 入库节点 test |
| `yongcun_import_ip_proxies` | Excel 导入（异步，返回 `jobId`） |
| `yongcun_bind_accounts_proxy` | 账号绑定代理 |
| `yongcun_detect_account_proxy` / `yongcun_detect_account_proxy_batch` | 单账号 / 批量**代理**检测（批量异步） |
| `yongcun_refresh_account` | 单账号全量刷新（统计 + 未读，一次调用；1.14.0） |
| `yongcun_refresh_account_metrics` / `yongcun_refresh_account_metrics_batch` | 单账号 / 批量统计刷新（批量异步） |
| `yongcun_detect_account` / `yongcun_detect_account_batch` | 单账号 / 批量**账号**检测（非代理；批量异步） |
| `yongcun_detect_account_mass_send_protect` / `yongcun_detect_account_mass_send_protect_batch` | 单账号 / 批量**群发保护**检测（批量异步，仅在线公众号；1.19.0；状态读账号 DTO 的 `massSendProtectStatus`） |
| `yongcun_refresh_account_unread` / `yongcun_refresh_account_unread_batch` | 单账号 / 批量未读刷新（批量异步） |
| `yongcun_test_proxy_connectivity` / `yongcun_proxy_lookup_exit_ip` | 无库 test / 查出口 IP |
| `yongcun_get_job` | 查询异步 Job 状态 |
| `yongcun_import_manuscripts_from_paths` | 本机绝对路径导入稿件（同步 `{ imported, errors }`；可选 `stripDuplicateTitleEnabled` / `stripImageMetadataEnabled` / `htmlTitleSource` / `themeId`） |
| `yongcun_import_manuscripts_from_links` | 公众号链接导入稿件（同步 `{ imported, errors }`；可选 `themeId`） |
| `yongcun_list_manuscript_body_images` | 列出单篇正文中可作封面的图片（`{ images: [{ index, kind, src }] }`，index 从 1 起） |
| `yongcun_set_manuscript_cover` | 单篇设封面（`source`: local/url/body/clear；local 时 `filePath` 须本机绝对路径、同机可读；body 时 `bodyImageIndex` 为正文第 n 张图） |
| `yongcun_set_manuscript_source_url` | 单篇设原文链接（`source`: url/clear；url 时须 `url`） |
| `yongcun_set_manuscript_summary` | 单篇设摘要（`source`: text/clear；text 时须 `text`；list 支持 `summary` 筛选） |
| `yongcun_delete_manuscripts` | 删除本地稿件（`manuscriptIds` + `confirm: true`；未完成存稿明细标为「稿件已删除」；返回 `{ deleted, missing }`） |
| `yongcun_insert_manuscript_images` | 单篇插入配图（`position` + `images[]`；local 时 `filePath` 须本机绝对路径） |
| `yongcun_get_manuscript_typography` | 读单篇正文当前排版 |
| `yongcun_set_manuscripts_typography` | 批量设置正文样式（`manuscriptIds` 1–200 + `typography`；返回 `{ updated, errors }`） |
| `yongcun_list_manuscript_themes` | 列出排版主题白名单（无参数；`{ items: [{ id, title, themeColor }], total }`，共 30 个） |
| `yongcun_set_manuscript_theme` | 单篇设/清排版主题（`manuscriptId`；`source`: theme\|clear；theme 时须 `themeId`；返回 `{ themeId }`） |
| `yongcun_set_manuscripts_theme` | 批量设/清排版主题（`manuscriptIds` 1–200；`themeId` 字符串或 `null` 清除；返回 `{ updated, errors }`） |
| `yongcun_create_batch_draft_task` | 创建**单条**存稿任务（可选 `start`）；**不**按篇数拆分 |
| `yongcun_create_split_batch_draft_tasks` | 按固定篇数 / 随机范围 / `chunkSizes` 拆成多条后创建（1.13.0；三选一；可选 `start`；响应 `{ created, chunkSizes }`） |
| `yongcun_start_batch_draft_task` | 启动存稿任务 |
| `yongcun_cancel_batch_draft_task` | 取消存稿任务 |
| `yongcun_delete_batch_draft_task` | 删除存稿任务（须 `confirm: true`） |
| `yongcun_create_publish_tasks_from_batch_draft` | 从存稿创建发表（可选 `schedule`、`massSendNotify`、`commentEntries`、`start`） |
| `yongcun_create_publish_tasks_from_drafts` | 从远端草稿箱指定草稿创建发表（可选 `schedule`、`massSendNotify`、`commentEntries`；默认只建，`start=true` 才执行） |
| `yongcun_create_publish_tasks_from_first_drafts` | 从各账号首条远端草稿创建发表（创建后自动执行；可选 `massSendNotify`、`commentEntries`） |
| `yongcun_start_publish_task` | 启动单条发表任务 |
| `yongcun_start_publish_tasks_batch` | 批量启动发表任务 |
| `yongcun_start_all_pending_publish_tasks` | 启动全部可见待执行发表任务 |
| `yongcun_list_comment_tasks` | 列出留言任务（1.23.0；可选 `q` / `status` / 分页） |
| `yongcun_get_comment_task` | 获取单个留言任务（1.23.0；创建后轮询进度） |
| `yongcun_create_comment_tasks` | 已发表补留言（1.23.0；`source` + `commentEntries`；默认 `start: true`） |

### MCP 写工具关键参数（与 CLI 对齐）

| 工具 | 关键参数 |
|------|----------|
| `yongcun_patch_account` | `id`；`owner` / `remark1` / `remark2` 至少一 |
| `yongcun_move_account_group` | `id`；`groupId` 或 `ungrouped` |
| `yongcun_set_account_tags` | `id`；`tagIds: string[]`（全量替换，可空） |
| `yongcun_*_delete_*` / `yongcun_delete_*` | 须 `confirm: true` |
| `yongcun_bind_accounts_proxy` | `accountIds`；`payload`: `{ mode:"direct" }` 或 `{ mode:"managed", ipProxyId, identityReuse? }` 或 `{ mode:"custom", ipProxy:{ host, port, type, ... } }`（勿用顶层 `mode` 代替 `payload`） |
| `yongcun_set_manuscript_cover` | `manuscriptId`；`source`: local\|url\|body\|clear；local 须 `filePath` 绝对路径；url 须 `url`；body 须 `bodyImageIndex`（≥1 整数）；可选 `stripImageMetadataEnabled`（local/body） |
| `yongcun_set_manuscript_source_url` | `manuscriptId`；`source`: url\|clear；url 时须 `url` |
| `yongcun_set_manuscript_summary` | `manuscriptId`；`source`: text\|clear；text 时须 `text`（最长约 120 字） |
| `yongcun_delete_manuscripts` | `manuscriptIds`（非空）；`confirm: true` |
| `yongcun_set_manuscripts_typography` | `manuscriptIds`（1–200）；`typography` 至少一个字段（`fontSizePx` / `lineHeight` / `letterSpacingPx` / `textAlign` / `indentPx` / `marginTopPx` / `marginBottomPx`，取值须为档位之一）；未传的字段保留各稿件现值；已设排版主题的稿件会逐篇失败 |
| `yongcun_set_manuscript_theme` | `manuscriptId`；`source`: theme\|clear；theme 时须 `themeId`（白名单，先用 `yongcun_list_manuscript_themes` 取）；未知 id 400 |
| `yongcun_set_manuscripts_theme` | `manuscriptIds`（1–200）；`themeId` 必传，字符串设置 / `null` 清除；未知 id 400，不会静默清空；返回 `{ updated, errors }` 逐篇累计 |
| `yongcun_create_batch_draft_task` | **完整对齐**[任务参数表](tasks.md)；必填 `accountId`+`manuscriptIds`；原创/作者用 `originalityConfig`（**禁止**顶层 `author`/`isOriginal`）；可选 `start: true`。省略 `originalityConfig`→**未声明原创**。**单任务、不拆分** |
| `yongcun_create_split_batch_draft_tasks` | 对齐「存稿 create-split」；必填 `accountId`+`manuscriptIds`；切分三选一 `manuscriptsPerTweet` \| `randomMin`+`randomMax` \| `chunkSizes`（都不传→默认固定 `min(8,n)`）；可选 `start`；`mergeMode` 由各 chunk 推导 |
| `yongcun_create_publish_tasks_from_batch_draft` | `batchDraftTaskIds`；可选 `schedule: { dateLabel, hour, minute }`（`dateLabel` 为 `今天`/`明天`/`X月X日`，`hour`/`minute` 为两位字符串如 `"08"`/`"00"`，须至少 5 分钟后）、`massSendNotify`、`commentEntries`、`start` |
| `yongcun_create_publish_tasks_from_drafts` | `drafts: [{ accountId, platformDraftId, draftTitle }]`；可选 `schedule`（取值同上）、`massSendNotify`、`commentEntries`、`start`（默认只建） |
| `yongcun_create_publish_tasks_from_first_drafts` | `accountIds`；`draftType`: article\|sticker（**自动执行**）；可选 `massSendNotify`、`commentEntries` |
| `yongcun_create_comment_tasks` | `source`: publish_tasks\|draft_tasks\|mp_published；`commentEntries`（必填，规则同 1.21.0）；按 source 互斥：`publishTaskIds` / `batchDraftTaskIds` / `accountId`+`posts`；`start` 缺省 true；响应 `{ created, skipped, itemCount }`；全跳过 400 |
| `yongcun_list_comment_tasks` | 可选 `q` / `status` / `page` / `pageSize` |
| `yongcun_get_comment_task` | `id`（留言任务 ID） |
| `yongcun_create_ip_proxy` / `yongcun_update_ip_proxy` | 字段同 CLI create/update（`host`/`port`/`type` 等）；未知键拒绝 |
| `yongcun_sync_mp_draft` | `accountId`；`draftId`；`targetAccountIds`；可选 `uploadToMaterial` |
| `yongcun_update_mp_published_private` | `accountId`；`items: [{ appmsgid, itemidx, privateType }]`（`privateType`：1=仅自己可见，0=取消） |
| `yongcun_upload_mp_image` | `accountId`；`filePath` 绝对路径 |
| `yongcun_delete_mp_images` | `accountId`；`imageIds`；`groupIds`；`confirm: true` |

MCP 参数名与 HTTP query/body 对齐（如 `quickFilter`、`groupId`、`assigned`、`completed`、`status`、`contentType`、`datePreset`）。异步工具返回 `jobId` → `yongcun_get_job`；存稿/发表 start 后用 `yongcun_get_draft_task` / `yongcun_get_publish_task` 轮询；已发表补留言用 `yongcun_get_comment_task` 轮询。
