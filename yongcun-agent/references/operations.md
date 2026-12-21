# 用永存 Agent 做运营分析和团队预检

CLI、Skill 和 MCP 从 1.24.0 起提供 18 个运营工具。先打开永存，启用本机 Agent Bridge，确认当前登录账号和可见范围。

```sh
yongcun agent capabilities
yongcun agent ops_overview --help
yongcun agent ops_overview --input '{}'
```

MCP 工具名在下表名称前加 `yongcun_`，例如 `yongcun_ops_overview`。直接传 JSON 对象。命令行示例使用单引号包住 JSON，适用于 macOS 终端。也可以用 `--input -` 从标准输入读取。示例 ID 均为占位符，用列表返回的 ID 替换。

**版本和权限**　先看 `extensions` 和 `operations`。配套新版按桌面功能权限、会员状态、解锁状态及可见分组提供运营操作。旧版可能只向会员主账号开放部分扩展。员工可在授权范围内使用基础查询，包括 `ops_team`、`ops_proxies` 和 `ops_tasks` 依赖的列表。若提示无权限、切换账号或数据变化，停止操作，重新核实当前会话。不要更换身份、接口或端口重试。

## 每日巡检与报表

```sh
yongcun agent ops_team
yongcun agent ops_accounts --input '{"groupId":"group1","quickFilter":"offline"}'
yongcun agent ops_overview --input '{"groupId":"group1"}'
yongcun agent ops_revenue --input '{"period":"week","page":1,"pageSize":10}'
yongcun agent ops_unread --input '{"tagId":"tag1"}'
yongcun agent ops_wecom_preview --input '{"groupId":"group1"}'
```

| 工具 | 参数和结果 |
|---|---|
| `ops_team` | 可分页。列出当前用户可见分组及账号数，不推断其他员工的权限 |
| `ops_accounts` | 支持账号筛选和分页。查看在线、延续、账号检测、代理、粉丝和阅读数据 |
| `ops_overview` | 支持账号筛选。汇总账号状态、收入、粉丝、阅读、发表数及昨日推荐流量占比 |
| `ops_revenue` | 支持账号筛选和分页。按金额降序，默认 `period=yesterday`。可选 `week` 近七日、`month` 本月、`total` 累计、`settled` 已结算、`unsettled` 未结算 |
| `ops_unread` | 支持账号筛选和分页。汇总通知、私信、留言、提及和划线未读数。不会取正文或清除未读 |
| `ops_wecom_preview` | 支持账号筛选。生成日报文本，列出缓存覆盖情况，不会发送到群 |
| `ops_proxies` | 传代理分组 `groupId` 或临期天数 `days`，默认 7 天，可选 0 至 365 天。可分页。按已有检测、到期和绑定数据提示风险 |
| `ops_tasks` | 按 `kind` 查询 `draft` 存稿、`publish` 发表或 `comment` 留言，默认存稿。支持搜索 `q` 和分页。仅分析状态和排查方向，不能据此直接重试 |

**账号筛选**　可用 `groupId`、`tagId`、`q` 和 `quickFilter`。多个分组或标签 ID 用逗号分隔。快捷筛选可选 `all`、`online`、`offline`、`renewedToday`、`notRenewedToday`、`needsAttention`、`withIp`、`direct`。

**分页和口径**　支持分页的工具默认 `page=1`、`pageSize=20`，每页最多 100 条。列表分组统计与合计覆盖整个筛选范围，逐篇收入另按当前页计算。收入 JSON 以分为单位，占比和变化率按小数表示。先检查缓存采集时间、`coverage` 和 `missing`。数据缺失返回 `null`，不能当作零。收入榜跳过金额缺失的账号。今日总阅读来自当天快照，不能用今天发表文章的累计阅读代替。

旧客户端缺少扩展时，账号汇总只使用原有账号列表能提供的字段。分组、代理风险与任务复盘使用原有列表接口。若缺少留言任务列表，先核对版本和扩展能力，支持时可用 `comments_list`。

## 单号分析和 CSV

```sh
yongcun agent ops_traffic --input '{"accountId":"account1"}'
yongcun agent ops_offline --input '{"accountId":"account1"}'
yongcun agent ops_article_revenue --input '{"accountId":"account1","startDate":"2026-11-01","endDate":"2026-11-30","page":1}'
yongcun agent ops_revenue --input '{"period":"month","page":1,"pageSize":100,"format":"csv"}'
yongcun agent ops_article_revenue --input '{"accountId":"account1","startDate":"2026-11-01","endDate":"2026-11-30","format":"csv"}'
```

| 工具 | 参数和结果 |
|---|---|
| `ops_traffic` | 传 `accountId`。对比截至北京时间昨天的两个完整七日。任一期缺少阅读快照或前期为零时不计算环比。推荐占比按有来源的日期加权，检查 `sourceDays`。下降本身不能证明账号被限流 |
| `ops_offline` | 传 `accountId`。查询近三天最近一次延续的结论和近十四天最多 120 条脱敏事件，结合后续登录和检测状态核实原因 |
| `ops_article_revenue` | 传 `accountId`、`startDate` 和 `endDate`。按 YYYY-MM-DD 选择日期。查询公众号文章收入，每页固定 20 条，传 `page` 翻页。核对 `total`、`partial` 和 `pageIncomeCents`。收入为文章发表后七日内金额，不含返佣和互选广告 |

两个收入工具都支持 `format=csv`，输出本页数据，金额换算为元。CLI 直接输出带 UTF-8 BOM 的 CSV，可保存为新的 .csv 文件用 Excel 打开。加 `--json` 或使用 MCP 时从 `csv` 字段读取。工具不会自行写文件。导出前检查可见账号、日期范围、缺失和页数。多页合并只保留一行表头。

## 代理和团队预检

以下工具需要桌面扩展。结果仅供复核。预检不会替换节点、恢复账号、迁移、覆盖资料或发送群消息。

```sh
yongcun agent ops_proxies --input '{"days":3}'
yongcun agent ops_proxy_preview --input '{"sourceId":"old","targetId":"new"}'
yongcun agent ops_recycle_check
yongcun agent ops_transfer_check
yongcun agent ops_team_check --input '{"ids":["account1","account2"]}'
yongcun agent ops_reminders
yongcun agent ops_tasks --input '{"kind":"publish"}'
```

| 工具 | 参数和结果 |
|---|---|
| `ops_proxy_preview` | 主账号或员工管理员传两个可见节点的 `sourceId` 和 `targetId`，可分页。列出源节点可见绑定、目标检测与到期风险。缓存中未发现冲突也需重新检查连通性和绑定关系 |
| `ops_recycle_check` | 可分页。主账号检查本机回收站，员工管理员检查已开启的可见团队回收站。按原顺序返回序号，标记活跃账号重号、回收站内重复或缺少标识。恢复前在客户端复核 |
| `ops_transfer_check` | 可分页。限主账号，只查最近 100 条已有迁移记录。待接收项与当前可见账号及同批次记录比对。转出项仅统计已有结果，不读取接收团队账号清单 |
| `ops_team_check` | 传 1 至 50 个不重复的公众号 ID 数组 `ids`。永存向本团队的云端服务提交选中账号的号主、备注作比对，只返回相异字段名称 |
| `ops_reminders` | 无参数。查看企业微信规则、启用状态、发送时间和最近结果。不会读取机器人地址或发送消息 |

## 需要用户确认的两项检查

| 工具 | 实际操作 |
|---|---|
| `ops_mass_protection` | 为符合条件的在线公众号打开临时安全页，检查群发保护状态。离线账号跳过，无法判定时保留未知状态 |
| `ops_refresh` | 分别刷新统计和未读，返回每个账号的分项结果。仅已请求或状态未知时先核实实际结果，避免重复操作 |

两项操作都要先向用户展示选中账号与用途。取得明确同意后，传 1 至 20 个不重复的公众号 ID 数组 `ids` 和 `confirm=true`，还需要用户在永存本机确认。不得从一次查询、预检或历史授权推断用户同意执行。
