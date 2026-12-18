# 永存 · 代理和刷新

只有获得相应授权后才运行。已有代理的账号须保留绑定，勿为排错擅自切到直连。代理口令不要写进命令历史、聊天或仓库。示例 IP 为文档保留地址。

## 代理写操作（0.5.0）

```bash
# 创建 / 更新 / 删除（删除须 --confirm）
yongcun ip-proxies create --host 192.0.2.10 --port 1080 --type socks5 --label 节点A --json
yongcun ip-proxies update <id> --label 改名 --json
yongcun ip-proxies delete <id> --confirm --json

# 批量创建（JSON 文件含 items 数组）
yongcun ip-proxies batch-create --file ./proxies.json --json

# 移组
yongcun ip-proxies move-group --ids id1,id2 --group <groupId|ungrouped> --json

# 入库节点连通性 test（失败仍 200，状态写入 DTO）
yongcun ip-proxies test <id> --json

# Excel 导入（异步，返回 jobId）
yongcun ip-proxies import --file ./proxies.xlsx --group <groupId> --json
yongcun jobs get <jobId> --json

# 账号绑定代理
# --mode direct：直连（不绑库内代理）
# --mode managed：须 --ip-proxy-id；可选 --identity-reuse
# --mode custom：须 --payload-file（自定义代理 JSON，字段对齐 UI）
yongcun accounts bind-proxy --accounts a1,a2 --mode managed --ip-proxy-id <id> --json
yongcun accounts bind-proxy --accounts a1 --mode direct --json
yongcun accounts bind-proxy --accounts a1 --mode custom --payload-file ./proxy.json --json

# 单账号代理检测（对齐 UI「代理检测」；≠ accounts detect）
yongcun accounts proxy-detect <accountId> --json

# 批量代理检测（异步返回 jobId；--poll 自动轮询，间隔 1s，超时 120s）
yongcun accounts proxy-detect-batch --accounts a1,a2 --poll --json

# 无库连通性 test（不入库）
yongcun proxy test --host 192.0.2.10 --port 1080 --type socks5 --json
```

| 命令 | Flag | 说明 |
|------|------|------|
| `ip-proxies create` | `--host` `--port` `--type` | 必填；`type` 大小写不敏感，归一为 `SOCKS5` \| `HTTPS` \| `HTTP` |
| | `--label` `--region` `--username` `--password` `--anonymity` `--remark` | 可选字符串 |
| | `--extract-url` `--exit-ip` `--group` `--latency` | 可选；`--group`→`groupId`；`--extract-url`→`extractUrl`；`--exit-ip`→`exitIp` |
| `ip-proxies update` | 同上可改字段 + `--status`（`healthy`\|`slow`\|`failed`） | 至少一项；未知键拒绝 |
| `ip-proxies batch-create` | `--file` | JSON：`{ items: [...] }` 或纯数组；元素字段同 create |
| `ip-proxies move-group` | `--ids` `--group` | 代理 ID 列表；目标分组或 `ungrouped` |
| `ip-proxies import` | `--file` `--group` | Excel；异步 → `jobId` |
| `ip-proxies delete` | `--confirm` | 必填 |
| `ip-proxies test` | （无额外 flag） | 入库节点连通性；失败仍 200，状态写入 DTO |
| `accounts bind-proxy` | `--accounts` `--mode` | 必填；`direct` \| `managed` \| `custom` |
| | `--ip-proxy-id` / `--identity-reuse` | 仅 `managed`；`--identity-reuse`→`identityReuse: true` |
| | `--payload-file` | 仅 `custom`：JSON 为 **ipProxy 嵌入对象**（见下） |
| `proxy-detect-batch` | `--accounts` `--poll` | `--poll` 可选 |
| `proxy test` | `--host` `--port` `--type` | 必填；可选 `--username` `--password`；不入库 |

**`bind-proxy --mode custom` 的 `--payload-file`（ipProxy 对象）：**

| 字段 | 必填 | 说明 |
|------|------|------|
| `host` / `port` / `type` | 是 | `type`：`SOCKS5`\|`HTTPS`\|`HTTP`（大小写不敏感） |
| `label` / `region` / `username` / `password` / `anonymity` / `extractUrl` / `exitIp` | 否 | `region` 默认「其他」 |
| `status` / `latency` / `lastCheckTime` / `createdAt` / `updatedAt` | 否 | `status` 默认 `healthy` |

```json
{ "host": "192.0.2.10", "port": 1080, "type": "socks5", "label": "节点A" }
```

## 统计刷新 / 账号检测 / 未读（0.6.0）

查统计仍用 `accounts list|get`；下列为触发刷新/检测的写操作。**账号检测**（`detect`）≠ **代理检测**（`proxy-detect`）。

```bash
# 单账号全量刷新（统计 + 未读，一次调用；1.14.0）
yongcun accounts refresh <id> [--no-force] --json

# 单账号统计刷新（返回更新后的账号 DTO）
yongcun accounts refresh-metrics <id> [--no-force] --json

# 批量统计刷新（异步；省略 --accounts 则处理全部可见可刷新账号）
yongcun accounts refresh-metrics-batch [--accounts a1,a2] [--poll] [--json]

# 单账号检测（公众号有效性等）
yongcun accounts detect <id> [--no-force] --json

# 批量账号检测（异步）
yongcun accounts detect-batch [--accounts a1,a2] [--poll] [--json]

# 单账号群发保护检测（1.19.0；返回更新后的账号 DTO，含 massSendProtectStatus）
yongcun accounts mass-send-protect-detect <id> [--json]

# 批量群发保护检测（异步；仅处理在线公众号）
yongcun accounts mass-send-protect-detect-batch --accounts a1,a2 [--poll] [--json]

# 单账号未读刷新
yongcun accounts refresh-unread <id> [--no-force] --json

# 批量未读刷新（异步）
yongcun accounts refresh-unread-batch [--accounts a1,a2] [--poll] [--json]
```

默认 `force: true`；传 `--no-force` 时仅刷新符合自动策略的账号。`accounts refresh` 与 `refresh-metrics` / `refresh-unread` 共用 `--force` / `--no-force` 语义。批量 `--poll` 间隔 1s，超时 120s。

群发保护（1.19.0）与上述刷新/检测不同源：`mass-send-protect-detect[-batch]` 走安全中心只读接口查群发消息保护位，结果仅存本地，返回更新后的账号 DTO。状态不要重复触发检测，直接读 `accounts list|get` 的 `protectStatus` / `lockMasssend` / `massSendProtectStatus`（`unchecked` 未检测 / `noScan` 免扫码发表 / `needsScan` 发表需管理员扫码 / `locked` 系统锁定）。批量仅处理在线公众号（离线账号检测必失败，直接排除；对非公众号账号单独检测返回 `ACCOUNT_NOT_READY`）。
