# 永存 · 权限与错误处理

权限由当前登录身份、分组范围及桌面端功能决定。写入前还须核对用户授权。遇到权限错误时停止该操作，保留已有数据。

**禁止（不在范围）：** 飞书导入、删发表任务、发表任务 UPDATE、员工增删改、扫码添加及删除账号 等。

**删除须确认：** 删除分组/标签/代理节点/存稿任务/本地稿件/远端草稿/素材图必须 `--confirm`（CLI）或 `confirm: true`（MCP），否则 `400 VALIDATION_ERROR`。

**异步 Job：** Excel 导入、批量代理检测、批量统计刷新/账号检测/未读刷新返回 `jobId`；用 `yongcun jobs get <id>` 轮询。Job 存于永存进程内存，完成后约 **1 小时** TTL 自动清理；**永存退出或重启后 Job 不可恢复**（旧 jobId → 404）。

## 扩展访问

先用 `yongcun auth status --json` 和 `yongcun agent capabilities` 核对当前会话。MCP 对应 `yongcun_status`、`yongcun_capabilities`。本机助手授权只建立连接，不会增加业务权限。

- 配套新版按当前账号在永存中的功能权限、会员条件、可见分组与资料范围判断。员工管理员也只能处理授权范围内的数据。旧版可能仅向主账号提供部分扩展。
- 账号、稿件与任务等基础查询按各自权限返回。代理风险、可见团队分组和任务复盘使用基础查询。普通查询可用不代表可读取所有运营数据。
- 已开通服务且有权限的主账号或员工可用 `rewrite_text` 直接处理正文。改写已存成稿的 `creation_rewrite` 和导入素材的 `creation_extract` 分别检查。若 `creation` 不含 `extract`，只说明「当前账号暂不能使用素材提取」，不要预览、执行或建议切换账号。
- 权限不足时停止，不要通过更换身份、切换端口或其他入口重试。扩展补封面只补缺失项，配图由本人在本机选择目录。常规创作任务的请求编号与结果摘要保存在永存用户数据目录下的 `creation-agent-receipts`。MCP 默认不开放 Cookie 导入和导出。

### 配套客户端的员工权限

| 登录身份 | 可用功能 |
| --- | --- |
| 普通员工 | 16 项常规创作、15 项稿件与互动工具、授权账号的运营统计及检查、企业微信日报预览、可见代理移组。离线诊断只返回当前账号可见的共享结果。 |
| 员工管理员 | 在上述范围外还可移动公众号、增改删分组、删除未绑定代理、预检代理替换与回收站重号。 |
| 仅主账号 | 员工名单和详情、迁移预检、团队资料核对、企业微信提醒规则查询。 |

原有命令和 MCP 工具名称不变。员工调整分组和代理时仍需在永存中确认。代理移组每次最多 200 个，员工端不支持设置分组排序。出现 `MANAGEMENT_UNCONFIRMED` 或部分成功提示时先核对实际结果，禁止自动重试。创作历史和成稿只读本人记录，旧共享资料按永存中的可见范围读取。

以下表格说明原有基础接口的常见限制。配套新版如支持员工操作，仍须通过当前账号的桌面权限检查。任何写入或删除都要先取得用户对具体目标和动作的授权。

## 写操作权限（以桌面端实际授权为准）

| 操作 | 主账号 | 员工（可见账号） | 员工（不可见账号） |
|------|--------|------------------|-------------------|
| `import-cookie`（Cookie 导入加号） | ✅（须会员且未超账号上限） | ✅（须**指定授权分组**；主账号会员与额度同样生效） | `403 FORBIDDEN` |
| `PATCH` `owner` / `remark1` / `remark2` | ✅ | ✅（仅这三字段） | `404 NOT_FOUND` |
| `move-group` | ✅ | 配套新版核对员工管理员权限及源、目标分组。旧版可能返回 `403` | `404` 或 `403` |
| `set-tags`（账号打标） | ✅（须会员标签额度） | ✅ 可见账号 + 会员额度 | `404` |
| 分组 create/update/delete | ✅ | 配套新版核对员工管理员权限及分组范围。旧版可能返回 `403` | — |
| 标签 create/update/delete | ✅（须会员额度） | ✅（须会员额度） | — |

会员不足写标签 → `403 FORBIDDEN`（如「请开通会员后再添加标签」）。

## 代理写操作权限（0.5.0，以桌面端实际授权为准）

| 操作 | 主账号 | 员工 |
|------|--------|------|
| 代理 create / batch-create | ✅ | ✅（分组须授权） |
| 代理 update | ✅ | 仅可编辑获授权字段。改所属分组另查权限，旧版可能不支持 |
| 代理 delete | ✅ | 核对员工管理员权限、节点可见性及绑定状态。旧版可能返回 `403` |
| 代理 move-group | ✅ | 核对源、目标分组与当前客户端支持情况。旧版可能返回 `403` |
| 入库节点 test | ✅ | ✅ 且节点可见；不可见 → `404` |
| bind-proxy | ✅ | ✅ 账号可见 + managed 规则 |
| `proxy test`（无库） | ✅ | ✅ |
| 单账号 / 批量 proxy detect | ✅ | ✅ 仅可见账号 |
| Excel import | ✅ | ✅（同 IPC 导入权限） |
| 统计刷新 / 账号 detect / 未读 | ✅ | ✅ 可见账号，不可见时返回 `404` |
| import-paths / import-links | ✅ | ✅（对齐 IPC：会话 owner = userId） |
| body-images | ✅ | ✅（只读） |
| set-cover | ✅ | ✅（对齐稿件导入：会话 owner = userId） |
| set-source-url | ✅ | ✅（对齐 set-cover） |
| set-summary | ✅ | ✅（对齐 set-cover） |
| delete manuscripts | ✅ | ✅（对齐 set-cover） |
| typography / set-typography | ✅ | ✅（对齐 set-cover） |
| themes | ✅ | ✅（只读） |
| set-theme | ✅ | ✅（对齐 set-cover） |
| insert-images | ✅ | ✅（对齐 set-cover） |

## Cookie 导出权限（1.4.0）

- `accounts cookie` 须当前登录用户的 `cookieExport` 权限（与桌面端「复制 CK / 下载 CK / 导出 CK(JSON)」同一套规则）
- **员工子账号**：自身没有时回落看**主账号**的权限；主账号也没有 → `403 FORBIDDEN`
- 员工仍只能取**可见分组内**账号的 CK，其余 `404 NOT_FOUND`
- 其它接口（`accounts list|get` 等）**始终不返回 cookie**，无权限时无从绕过

## 员工列表权限

- **仅主账号**可查询 `employees list|get`
- 员工子账号调用 → Bridge 返回 **403 FORBIDDEN**
- 未登录永存 → **503 APP_NOT_READY**

## 退出码

`0` 成功 | `1` 业务/参数 | `2` 鉴权 | `3` 连接失败

## 错误排查

| 现象 | 处理 |
|------|------|
| 找不到命令 | 直接使用 [Skill 启动脚本](launcher.md) 查找 WorkBuddy 自带的 Node.js 和已安装工具。 |
| Connection refused / exit 3 | 先确认同机永存已启动，登录后启用 Agent Bridge。服务停止时无需重新填写密钥。 |
| 仅 MCP 失败 | 检查服务进程是否设置了旧的 `YONGCUN_BASE_URL` 或 `YONGCUN_API_KEY`。移除过时的环境变量后重启 MCP。显式指定其他地址时不能复用授权文件中的密钥。 |
| Bridge 未授权 / 401 | 请用户在永存检查「授权本机助手」，旧版没有按钮时再按[旧版配置](../SKILL.md#首次接入)处理。MCP 1.26.0 下次调用时会读取新配置。 |
| 误以为「只读不可写」 | 看 `yongcun auth status --json`：`readonly` 应为 `false`；并确认桌面端含写能力。旧桌面端写路由缺失时会 `404 未找到资源` |
| 503 APP_NOT_READY | 在永存内完成登录 |
| 503 ACCOUNT_NOT_READY | 目标账号离线或未登录公众平台 |
| 401 REMOTE_UNAUTHORIZED | 微信侧 session 失效，在永存内重新登录该账号 |
| 502 UPSTREAM_ERROR | 微信接口异常，稍后重试 |
| 403 FORBIDDEN（employees / move-group / groups / 代理 delete·move-group） | 当前账号没有该操作权限，停止处理。 |
| 403 FORBIDDEN（tags / 代理 update 额度） | 会员额度不足 |
| 403 FORBIDDEN（`accounts cookie`） | 当前登录用户无 `cookieExport` 权限（员工看主账号权限），请在永存侧开通 |
| 403 FORBIDDEN（`accounts import-cookie`） | 账号数已达会员上限，或未开通会员；员工须指定授权分组 |
| 409 CONFLICT（`accounts import-cookie`） | 永存内正在添加账号，或另一条导入未结束；关掉「添加账号」窗口后稍等重试 |
| 404 NOT_FOUND（mp-* / 不可见账号·代理） | 资源不存在或员工不可见 |
| 400 VALIDATION_ERROR（delete） | 删除须 `--confirm` / `confirm: true` |
| 404 NOT_FOUND（jobs） | jobId 不存在、已 TTL 清理，或永存已重启 |
| `yongcun: command not found` | 检查 npm 全局命令目录和 PATH，按 [安装说明](../SKILL.md) 重新安装 |
| 未知命令 / 过滤无效 | 先核对本机 `yongcun --help`、登录身份和桌面端提供的接口 |
| 路径不可读 / 导入失败 | 确认绝对路径、永存与 Agent 同机、文件扩展名支持 |
