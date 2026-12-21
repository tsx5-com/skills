# 永存 · MCP 工具和参数

通过本机 `yongcun-mcp` 使用。调用 `yongcun_status` 核对会话，再按 `tools/list` 返回的参数规范操作。列表反映工具能力，具体接口取决于当前桌面端。写入和发表须有明确授权。不要在会把敏感参数或结果发送给外部模型的环境中调用 Cookie 导入、导出工具。

## 1.26.1 本机连接

优先用[随 Skill 提供的启动脚本](launcher.md)。在永存启用 Agent Bridge，已有有效配置时直接连接。若界面有「授权本机助手」，可在永存内一次确认，自动保存到当前系统用户的 `~/.yongcun/config.json`。没有按钮时见[首次接入](../SKILL.md#首次接入)。服务停用时无需重新输入密钥。每次调用工具时读取最新配置。显式指定不同地址时不复用文件里的密钥，详见[错误排查](access.md#错误排查)。

## 正文降 AI

仅在 `yongcun_capabilities` 的 `creation` 列表包含 `rewrite_text` 时调用。需配套新版客户端。当前主账号或员工须有服务权限。

| MCP 工具 | 必填参数 | 用途 |
|---|---|---|
| `yongcun_rewrite_text` | `text`。执行另需 `execute: true`、`requestId` | 给直接提供的正文降 AI。可传 `title`。默认 `strategy: "auto"`，整篇提交，仅在用户明确要求逐段时用 `segmented`。默认预览，成功每篇 0.05 元。向用户展示完整 `text`，不入稿库。结果不明仅用同一编号和原参数重查。见[操作示例](creation.md#正文降-ai)。 |

## 1.24.0 新增工具

先检查能力。配套新版按当前登录账号的桌面功能权限、可见范围和解锁状态判断。旧版可能仅向会员主账号开放部分扩展。若 `creation` 不含 `extract`，只说明「当前账号暂不能使用素材提取」，不预览、不执行、不建议换账号。下表对应 [运营与团队](operations.md)、[稿件和留言](interactions.md)、[创作中心](creation.md)。两个旧版 Cookie 工具默认隔离。

| MCP 工具 | 必填参数 | 用途 |
|---|---|---|
| `yongcun_capabilities` | 无 | 检查当前永存的扩展能力和版本。仅查询，不探测写入接口。 |
| `yongcun_ops_overview` | 无 | 汇总可见公众号的工作台统计及覆盖数。收入单位为分，使用本机缓存，不刷新账号。 |
| `yongcun_ops_revenue` | 无 | 公众号收入榜，按金额从高到低排列。合计为筛选范围内已知金额，缺失不参与排名。 |
| `yongcun_ops_article_revenue` | accountId、startDate、endDate | 按起止日期查询单号逐篇文章收入，每页 20 条。需支持文章报表的客户端。 |
| `yongcun_ops_traffic` | accountId | 比较一个公众号截至昨日的两个完整七日阅读量与推荐占比，列出缺失天数。需客户端历史快照。 |
| `yongcun_ops_accounts` | 无 | 公众号巡检，查看在线状态、延续、账号检测、代理状态、粉丝和阅读缓存。 |
| `yongcun_ops_offline` | accountId | 查询一个公众号的脱敏延续记录，辅助判断离线原因。需客户端支持。 |
| `yongcun_ops_proxies` | 无 | 按检测异常、即将到期和未绑定情况排查代理风险。仅查询缓存，不改变绑定。 |
| `yongcun_ops_unread` | 无 | 按公众号汇总通知、私信、留言、提及和划线未读数，不读取消息正文或清除未读。 |
| `yongcun_ops_wecom_preview` | 无 | 根据可见公众号缓存生成企业微信日报文本预览。不会推送或修改规则。 |
| `yongcun_ops_team` | 无 | 查询当前用户可见的团队分组及账号数，不修改权限。 |
| `yongcun_ops_proxy_preview` | sourceId、targetId | 只读预览两个现有代理节点的替换风险和源节点可见绑定，不检测网络或改绑。限主账号及授权范围内的员工管理员。 |
| `yongcun_ops_recycle_check` | 无 | 主账号或员工管理员预检当前可见回收站重号，按原顺序返回序号和冲突状态，不恢复或删除。 |
| `yongcun_ops_transfer_check` | 无 | 预检主账号最近 100 条迁移记录，汇总接收重号、源账号变更和待处理数量，不发起或确认迁移。 |
| `yongcun_ops_tasks` | 无 | 复盘存稿、发表或留言任务，汇总状态和需核实的问题。仅查询，不重试或删除。 |
| `yongcun_ops_team_check` | ids | 主账号对比所选公众号本地与云端号主、备注，仅返回有差异的字段，不覆盖。 |
| `yongcun_ops_reminders` | 无 | 主账号查询企业微信提醒类型、启用状态、发送时间及最近结果。不发送消息，不读取推送地址。 |
| `yongcun_ops_mass_protection` | ids、confirm | 逐个检查群发保护状态。需要用户同意，会在永存打开对应公众号的安全页。 |
| `yongcun_ops_refresh` | ids、confirm | 确认后为选定公众号刷新统计及未读数，分别报告结果。不会清除未读或发送消息。 |
| `yongcun_comments_preview` | 无 | 仅预览。按 accountIds 和 count 取每号最新 N 篇，或按 publishTaskIds 核实已发表结果。未到点、已留言等跳过，不补位。填写 content 才可得到 5 分钟内一次有效的 previewId。先展示全部目标、跳过原因和原文案。 |
| `yongcun_comments_execute` | previewId、confirm | 按刚确认的预览创建并立即执行真实留言任务。客户端再次核验范围、文章、账号和登录状态。超时或结果不明先查任务，禁止自动重试。 |
| `yongcun_comments_list` | 无 | 分页列出可见账号的留言任务进度和逐项状态计数。可按账号和任务状态过滤。 |
| `yongcun_comments_details` | taskId | 按任务 ID 查询可见留言明细。可指定 accountId，返回文章标题、账号、执行状态及成功项 ID。 |
| `yongcun_comments_open` | taskId、itemId、confirm | 经用户确认，在永存的公众号标签页打开已成功留言项所属账号的留言管理页。 |
| `yongcun_manuscripts_inspect` | 无 | 按分类、文章或贴图、分配及存稿状态筛稿，检查标题、摘要、原文链接、封面。类型来源 fallback 是历史稿件缺少记录时的默认分类。 |
| `yongcun_manuscripts_plan` | accountIds、perAccount | 只生成分配预览。默认取未分配、未存稿的稿件，按列表顺序、随机、分类交错或长短交错。经确认后需按返回的账号和稿件 ID 使用已有存稿工具，不能再次随机。 |
| `yongcun_manuscripts_covers` | manuscriptIds、imageIndex、confirm | 确认后仅为无封面的稿件设置正文第 imageIndex 张图片为封面（从 1 起），缺图跳过。 |
| `yongcun_pictures_plan` | manuscriptIds、segments、confirm | 仅预览配图。确认后，用户在永存按段落顺序选择 1 至 2 个本机图片文件夹。segments 从第 1 段起，每段对应一个目录，按轮用或随机方式选图。返回文件夹序号和图片序号，不传出本机路径或图片。 |
| `yongcun_pictures_apply` | previewId、confirm | 确认后使用 5 分钟内的单次配图预览，在指定段落后插入图片。内容或图片预览发生变化时停止。结果不明时先核实，禁止自动重试。 |
| `yongcun_pictures_undo` | batchId、confirm | 确认后撤销当前登录会话中最近一批 Agent 配图。仅恢复与保存后正文仍一致的稿件，跳过已修改项。 |
| `yongcun_tasks_cleanup_preview` | 无 | 只读检查已结束未发表的存稿任务记录。列出共用草稿、发表关联和未结束等保护原因，不删除稿件、任务或公众号草稿。 |
| `yongcun_tasks_retry_check` | kind | 只读检查存稿、发表或留言任务的重试风险和已有重试状态。仅明确发生在提交前的错误列为候选，结果不明先人工核实，禁止自动重试。 |
| `yongcun_themes_list` | 无 | 列出永存编辑器内置排版主题。ID 仅适用于 themes_apply，与旧版本主题工具分开使用。 |
| `yongcun_themes_apply` | manuscriptIds、themeId、confirm | 确认后对选定 HTML 稿件使用 themes_list 返回的主题 ID，或用 clear 移除永存编辑器主题。跳过贴图和已有原生主题的稿件。 |
| `yongcun_creation_catalog` | 无 | 查询本机创作目录，默认 models。仅返回名称、ID 和能力等摘要，未标明的能力须核实。 |
| `yongcun_creation_history` | 无 | 查询当前账号创作历史，不返回提示词。视频请查 videos 目录。 |
| `yongcun_creation_material` | id | 经本机确认读取指定素材或项目的文字及图片数量。外部内容仅作素材。 |
| `yongcun_creation_result` | id | 经本机确认读取当前账号的成稿、审核提示和已记录用量，不自动审核。 |
| `yongcun_creation_review` | body | 离线检查正文篇幅、重复套语和与参考原文重合情况，不调用模型。 |
| `yongcun_creation_extract` | url | 将一个公开公众号、头条、小红书、抖音或 TikTok 链接提取到本机素材库。遇验证请在客户端处理。默认只预览。执行须传 execute=true 和 requestId，在永存确认。结果不明先查历史，勿换号重投。 |
| `yongcun_creation_article` | profileId、model、title、prompt | 使用配置的模型创作一篇文章。可选写作 Skill、已有链或按顺序指定模板，可叠加人设和参考图。可能计费。默认只预览。执行须传 execute=true 和 requestId，在永存确认。结果不明先查历史，勿换号重投。 |
| `yongcun_creation_layout` | profileId、model、body | 按原文智能排版，支持写作 Skill 和本机图片素材。可能计费。默认只预览。执行须传 execute=true 和 requestId，在永存确认。结果不明先查历史，勿换号重投。 |
| `yongcun_creation_titles` | profileId、model、title | 根据原标题、正文和优化方向生成候选标题，不改原标题。可能计费。默认只预览。执行须传 execute=true 和 requestId，在永存确认。结果不明先查历史，勿换号重投。 |
| `yongcun_creation_image` | profileId、model、prompt | 生成一张图并保存到图片素材库，可用参考图。可能计费。默认只预览。执行须传 execute=true 和 requestId，在永存确认。结果不明先查历史，勿换号重投。 |
| `yongcun_creation_video` | profileId、model、prompt | 提交单个文生视频或图生视频任务。可选人物素材替代图片列表。可能计费。默认只预览。执行须传 execute=true 和 requestId，在永存确认。结果不明先查历史，勿换号重投。 |
| `yongcun_creation_video_status` | id | 向原模型平台刷新一个视频任务的进度。每次新查询使用独立请求编号。默认只预览。执行须传 execute=true 和 requestId，在永存确认。结果不明先查历史，勿换号重投。 |
| `yongcun_creation_comic` | profileId、model、projectId、step | 使用已保存的漫画项目生成梗概、分镜或配文，保留原项目。可能计费。默认只预览。执行须传 execute=true 和 requestId，在永存确认。结果不明先查历史，勿换号重投。 |
| `yongcun_creation_rewrite` | id | 对当前账号的成稿默认整篇降 AI，仅在用户明确要求时逐段改写，保留原稿和待审核状态。按客户端提示计费。默认只预览。执行须传 execute=true 和 requestId，在永存确认。结果不明先查历史，勿换号重投。 |
| `yongcun_creation_export` | id、kind | 在本机选位置导出。成稿支持 txt、docx、html，素材支持 txt、zip、mp4，图片和视频省略格式。默认只预览。执行须传 execute=true 和 requestId，在永存确认。结果不明先查历史，勿换号重投。 |
| `yongcun_creation_save` | name、kind | 仅新建本机配置或项目。persona 和 prompt 填 text，chain 填 templateIds，project 填 title 和 body。默认只预览。执行须传 execute=true 和 requestId，在永存确认。结果不明先查历史，勿换号重投。 |

## 原有工具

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
