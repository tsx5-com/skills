# 永存 CLI 1.25.0

在本机终端用 `yongcun` 查询公众号、稿件、任务和运营统计。AI 助手可通过 [永存 Skill](../yongcun-agent/SKILL.md) 使用相同命令。支持 MCP 的编辑器可直接配置 [永存 MCP](../yongcun-mcp/README.md)。

## 安装与登录

准备一台已安装并登录[永存桌面端](https://api.ykt.cc/)的 Windows x64、Mac Apple 芯片或 Mac Intel 电脑。需要 Node.js 18 或以上版本及 npm。以下命令从 GitHub 主分支全局安装 CLI 和 MCP。

```sh
npm install -g https://codeload.github.com/tsx5-com/skills/tar.gz/refs/heads/main
yongcun --help
```

在永存「设置 → Agent Bridge」启用服务并生成 API Key。在本机私有终端运行与平台对应的一条命令，按提示输入密钥。

| 永存桌面端 | 本机配置命令 |
| --- | --- |
| Windows x64 | `yongcun auth set-key --base-url http://127.0.0.1:14321` |
| Mac Apple 芯片、Mac Intel（2.2.8 及 2.2.9 第 06 至 09 包） | `yongcun auth set-key --base-url http://127.0.0.1:14322` |

工具未配置时默认使用 `14321`，桌面端的监听端口可能不同。省略 `--base-url` 时会沿用已保存的地址。若之前选错端口，按上表重新配置后运行以下命令验证连接。

```sh
yongcun auth status --json
```

地址和明文密钥保存在当前用户主目录的 `.yongcun/config.json`。请限制文件访问权限，切勿上传、提交或粘贴到聊天。CLI 需要永存保持运行。修改密钥后，重新启动使用同一配置的 MCP 进程。

如果需要让 AI 助手自动选择命令，再安装 Skill 并新开对话。

```sh
npx skills add tsx5-com/skills --skill yongcun-agent -g
```

## 先查询，再处理

以下命令依次查询在线账号、未分配稿件、今日已完成存稿和定时发表任务。`--json` 输出便于脚本解析。使用 `--page` 和 `--page-size` 控制分页。

```sh
yongcun accounts list --quick-filter online --page-size 10 --json
yongcun manuscripts list --assigned unassigned --json
yongcun draft-tasks list --status completed --completed today --json
yongcun publish-tasks list --status scheduled --json
```

要修改某一篇稿件的摘要，先从列表核对稿件 ID。取得写入授权后，把下方的 `MANUSCRIPT_ID` 和示例摘要换成实际值。最后一条命令可复查保存结果。

```sh
yongcun manuscripts get MANUSCRIPT_ID --json
yongcun manuscripts set-summary MANUSCRIPT_ID --text "本期介绍活动时间和报名流程。" --json
yongcun manuscripts get MANUSCRIPT_ID --json
```

## 命令参考

| 任务 | 命令及参数 |
|---|---|
| 查账号、员工、分组、标签、分类、任务和过滤条件 | [查询与过滤](../yongcun-agent/references/queries.md) |
| 改号主、备注、分组和标签，处理账号导入授权 | [账号与分组](../yongcun-agent/references/accounts.md) |
| 绑定与检测代理，刷新统计、未读及账号状态 | [代理和刷新](../yongcun-agent/references/proxies.md) |
| 导入、编辑、删除稿件，设置封面、配图和排版 | [稿件与排版](../yongcun-agent/references/manuscripts.md) |
| 创建与拆分存稿，设置原创、发表、定时和留言 | [任务参数与示例](../yongcun-agent/references/tasks.md) |
| 查看公众平台草稿、已发表记录、素材并执行远端操作 | [远端操作](../yongcun-agent/references/remote.md) |
| 核对调用权限、退出码和失败原因 | [权限与错误处理](../yongcun-agent/references/access.md) |

参考中的 `<id>` 为待替换参数，方括号表示可选参数。多行示例采用 shell 续行符，在 PowerShell 中可合并为一行。传给永存读取的文件应使用同机绝对路径，并给含空格的路径加引号。

## 使用边界

- 只在用户明确授权的目标范围内写入或删除。发表、定时、群发和留言均需相应授权。`publish-tasks from-first-drafts` 会立即执行，`comment-tasks create` 默认执行，仅创建时加 `--no-start`。
- 导入账号须确认归属，传 `--confirm-type self` 或 `--confirm-type written_auth`。仅在本机私有终端处理账号凭据。不要把 API Key、Cookie 和代理密码写入命令历史、对话、日志或仓库。
- 员工数据按授权分组隔离。远端公众号操作还要求相应账号在线。补留言、排版主题和群发保护检测等功能以当前平台的桌面端接口为准。
- 退出码 `0` 仍可能包含部分失败，请检查 `errors`、`missing` 和 `skipped`。退出码 `1` 表示参数或业务问题，`2` 表示鉴权失败，`3` 表示连接或响应异常。写入超时后先查询状态，避免重复提交。

## 正文降 AI

先运行 `yongcun agent capabilities`。仅当 `creation` 含 `rewrite_text` 时使用。永存 2.2.9 和 2.3.0 第 01 包不支持，需配套新版客户端并开通服务。

```sh
yongcun agent rewrite_text --help
yongcun agent rewrite_text --input -
```

第二条命令从标准输入读取一个 UTF-8 JSON 对象。可通过管道传入，下例仅预览。切勿把私人正文放在命令行参数、日志或调试输出中。

```json
{"text":"我把窗台上那盆薄荷挪到了门口。","strategy":"segmented"}
```

核对字数、确认方式和费用。成功每篇 0.05 元。获得用户同意后，在原对象中加入 `execute: true` 与唯一的 `requestId`，仍从标准输入传递。成功时标准输出 JSON 的 `text` 为改写全文。结果不明仅用相同编号与原参数重查。详见[正文降 AI](../yongcun-agent/references/creation.md#正文降-ai)。

## 其他工作流

```sh
yongcun agent capabilities
yongcun agent list
yongcun agent ops_revenue --help
yongcun agent ops_revenue --input '{"period":"week","format":"csv"}'
yongcun agent comments_preview --help
```

`--input -` 从标准输入读取 JSON。收入命令选择 CSV 时默认在终端输出 CSV 正文，加 `--json` 则保留完整 JSON。示例中的单引号适用于 macOS 终端，Windows 可通过标准输入传递 JSON。查看[运营](../yongcun-agent/references/operations.md)、[稿件和留言](../yongcun-agent/references/interactions.md)、[创作中心](../yongcun-agent/references/creation.md)。
