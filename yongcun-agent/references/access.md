# 永存 · 权限与错误处理

权限由当前登录身份、分组范围及桌面端功能决定。写入前还须核对用户授权。遇到权限错误时停止该操作，保留已有数据。

**禁止（不在范围）：** 飞书导入、删发表任务、发表任务 UPDATE、员工增删改、扫码添加及删除账号 等。

**删除须确认：** 删除分组/标签/代理节点/存稿任务/本地稿件/远端草稿/素材图必须 `--confirm`（CLI）或 `confirm: true`（MCP），否则 `400 VALIDATION_ERROR`。

**异步 Job：** Excel 导入、批量代理检测、批量统计刷新/账号检测/未读刷新返回 `jobId`；用 `yongcun jobs get <id>` 轮询。Job 存于永存进程内存，完成后约 **1 小时** TTL 自动清理；**永存退出或重启后 Job 不可恢复**（旧 jobId → 404）。

## 扩展访问

正文降 AI 允许当前已开通服务的主账号或员工调用 `rewrite_text`。先确认 `creation` 能力列表包含此项，具体步骤见[正文降 AI](creation.md#正文降-ai)。该权限不授予员工其他扩展功能。收到拒绝访问时不要切换身份或接口尝试写入。

其余扩展只对启用 Bridge 的已解锁会员主账号开放。扩展补封面只补缺失项，配图需本人在本机选择目录。常规创作任务的请求编号与结果摘要保存在永存用户数据目录下的 `creation-agent-receipts`，用于防止重复提交。MCP 默认不开放 Cookie 导入、导出。

## 写操作权限（以桌面端实际授权为准）

| 操作 | 主账号 | 员工（可见账号） | 员工（不可见账号） |
|------|--------|------------------|-------------------|
| `import-cookie`（Cookie 导入加号） | ✅（须会员且未超账号上限） | ✅（须**指定授权分组**；主账号会员与额度同样生效） | `403 FORBIDDEN` |
| `PATCH` `owner` / `remark1` / `remark2` | ✅ | ✅（仅这三字段） | `404 NOT_FOUND` |
| `move-group` | ✅ | `403 FORBIDDEN` | `404` 若不可见，否则 `403` |
| `set-tags`（账号打标） | ✅（须会员标签额度） | ✅ 可见账号 + 会员额度 | `404` |
| 分组 create/update/delete | ✅ | `403` | — |
| 标签 create/update/delete | ✅（须会员额度） | ✅（须会员额度） | — |

会员不足写标签 → `403 FORBIDDEN`（如「请开通会员后再添加标签」）。

## 代理写操作权限（0.5.0，以桌面端实际授权为准）

| 操作 | 主账号 | 员工 |
|------|--------|------|
| 代理 create / batch-create | ✅ | ✅（分组须授权） |
| 代理 update | ✅ | 参照桌面端（备注始终可；改 groupId 禁；其它字段须会员额度且节点在授权组） |
| 代理 delete / move-group | ✅ | ❌ `403` |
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
| Connection refused / exit 3 | 确认永存和 Agent Bridge 正在运行，按[平台配置表](../SKILL.md#首次接入)核对地址。Windows x64 用 14321，Mac 两种芯片的 2.2.8 和 2.2.9 第 06、07 包用 14322。 |
| 401 / exit 2 | 确认地址后，请用户在私有终端按平台配置命令重新输入 Key，再重启 MCP。 |
| 误以为「只读不可写」 | 看 `yongcun auth status --json`：`readonly` 应为 `false`；并确认桌面端含写能力。旧桌面端写路由缺失时会 `404 未找到资源` |
| 503 APP_NOT_READY | 在永存内完成登录 |
| 503 ACCOUNT_NOT_READY | 目标账号离线或未登录公众平台 |
| 401 REMOTE_UNAUTHORIZED | 微信侧 session 失效，在永存内重新登录该账号 |
| 502 UPSTREAM_ERROR | 微信接口异常，稍后重试 |
| 403 FORBIDDEN（employees / move-group / groups / 代理 delete·move-group） | 需主账号登录 |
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
