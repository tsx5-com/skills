# 永存 · 账号与分组

常规查询不需要 Cookie。仅在用户明确授权并具备相应权限时在本机处理登录凭据，禁止将其交给聊天模型、日志或仓库。

## 账号元数据写操作（0.4.0）

```bash
# 修改号主和备注（至少传 --owner / --remark1 / --remark2 之一）
yongcun accounts patch <id> --owner 张三 --json
yongcun accounts patch <id> --remark1 备注A --remark2 备注B --json

# 移组：--group 为分组 ID，或特殊值 ungrouped（移出分组）
yongcun accounts move-group <id> --group <groupId|ungrouped> --json

# 设标签：全量替换；逗号分隔 ID；--tags 传空字符串可清空
yongcun accounts set-tags <id> --tags t1,t2 --json

# 分组 CRUD（delete 须 --confirm）
yongcun groups create --name 新分组 [--description 说明] [--color '#1fc372'] [--sort 0] --json
yongcun groups update <id> [--name 改名] [--description ...] [--color ...] [--sort n] --json
yongcun groups delete <id> --confirm --json

# 标签 CRUD（delete 须 --confirm；创建/更新受会员额度限制）
yongcun tags create --name 新标签 [--color ...] [--sort n] --json
yongcun tags update <id> [--name 改名] [--color ...] [--sort n] --json
yongcun tags delete <id> --confirm --json
```

| 命令 | Flag / 参数 | 说明 |
|------|-------------|------|
| `accounts patch` | `--owner` / `--remark1` / `--remark2` | 字符串；至少一项；未传字段不改 |
| `accounts move-group` | `--group` | 分组 ID 或 `ungrouped`（必填） |
| `accounts set-tags` | `--tags` | 逗号分隔标签 ID；全量替换；可为空 |
| `groups create` | `--name`（必填）、`--description`、`--color`、`--sort` | 与 UI 分组字段对齐 |
| `groups\|tags delete` | `--confirm` | 必填 |

## 导出账号 Cookie（1.4.0）

`accounts list|get` 不返回 Cookie。单独导出需要 `cookieExport` 权限（员工看主账号权限）。返回 `{ accountId, wxid, name, cookie }`。

命令 `yongcun accounts cookie <账号ID>` 会输出敏感内容。仅由用户在私有终端自行执行，切勿使用会把结果传回对话的工具。`--json` 返回账号信息和 Cookie 字符串，`--format json` 改为输出 Cookie 数组。

| 情况 | 返回 |
|------|------|
| 有 `cookieExport` 权限 | `200` + `cookie` 字符串 |
| 无权限（含员工的主账号未开通） | `403 FORBIDDEN` |
| 账号不存在 / 员工不可见 | `404 NOT_FOUND` |
| 取不到 CK（账号未在永存内登录） | `503 ACCOUNT_NOT_READY` |

无权限时**不要**改用其他命令绕过，账号列表接口本就不返回 cookie；直接告诉用户去永存开通 `cookieExport`。

## Cookie 导入添加账号（1.5.0）

与桌面端「添加账号 → Cookie 导入」同一条链路：注入 Cookie → 校验登录态 → 从公众平台拉回 `wxid` / 名称 / 类型 → 入库并接管登录态延续。**不要自己编 wxid / 名称 / 类型**，这些参数不存在。**须传 `--confirm-type`（账号归属确认）**，与桌面端勾选一致；缺省 → `VALIDATION_ERROR`。

```bash
# 直连（最常用）；长 Cookie 请从受保护的文件读取，避免进入命令历史
yongcun accounts import-cookie --cookie-file ./ck.txt --confirm-type self --json

# 指定分组 + 代理库节点（代运营须 written_auth）
yongcun accounts import-cookie --cookie-file ./ck.txt --confirm-type written_auth \
  --group <分组ID> --mode managed --ip-proxy-id <代理ID> --json

# 自定义代理（不入代理库，直接嵌到账号上）
# ./proxy.json: { "host": "192.0.2.10", "port": 1080, "type": "SOCKS5" }
yongcun accounts import-cookie --cookie-file ./ck.txt --confirm-type self --mode custom --payload-file ./proxy.json --json
```

| 参数 | 说明 |
|------|------|
| `--cookie-file` / `--cookie` | **二选一必填**。标准 Cookie 头、JSON、Netscape 等格式自动识别 |
| `--confirm-type` | **必填**。`self`=该公众号为本人所有；`written_auth`=已获账号所有人书面授权，用于代运营/管理 |
| `--group` | 分组 ID，或特殊值 `ungrouped`；省略即未分组。**员工账号通常必须指定授权分组** |
| `--owner` | 号主，可选 |
| `--mode` | 省略 = 本地直连；`managed` 配 `--ip-proxy-id`；`custom` 配 `--payload-file` |

返回 `{ account, renewTriggered, cloudPush }`：`account` 是入库后的账号（含 `id`、`wxid`、`name`）；`renewTriggered` 为 `true` 表示该号支持切号，后台已开始首次登录态延续；若返回 `warning`，说明账号已入库但 Cookie 未接管，需在永存内重新登录该账号。

| 情况 | 返回 |
|------|------|
| 账号数超限 / 未开通会员 | `403 FORBIDDEN` |
| 永存内正在添加账号（窗口开着 / 扫码未结束）或已有导入在跑 | `409 CONFLICT`（**稍后重试**，勿并发） |
| Cookie 无效或已过期 | `401 REMOTE_UNAUTHORIZED` |
| 分组不存在 | `404 NOT_FOUND` |

**多账号：串行**，一次一个，前一个返回后再发下一个；遇 `409` 等几秒重试，不要并发。导入前可先 `yongcun accounts list --json` 看现有数量，避免撞上限。Cookie 属敏感凭证：妥善保管，只清理本次生成的临时副本，禁止写进日志或仓库。
