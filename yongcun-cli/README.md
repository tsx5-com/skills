# 永存 CLI 1.26.1

在本机终端用 `yongcun` 查询公众号、稿件、任务和运营统计。AI 助手可通过 [永存 Skill](../yongcun-agent/SKILL.md) 使用相同命令。支持 MCP 的编辑器可直接配置 [永存 MCP](../yongcun-mcp/README.md)。

## 安装与登录

Windows x64、Mac Apple 芯片和 Mac Intel 需要 Node.js 18 或以上版本及 npm。已安装 CLI 的 WorkBuddy 等助手应优先使用 [Skill 启动脚本](../yongcun-agent/references/launcher.md)，无需修改 PATH。安装或更新 CLI 和 MCP 可使用以下命令。

```sh
npm install -g https://codeload.github.com/tsx5-com/skills/tar.gz/refs/heads/main
```

1. 登录本机[永存桌面端](https://api.ykt.cc/)，在「系统设置 → Agent Bridge」启用服务。已有有效连接可以直接使用。
2. 首次接入时，若有「授权本机助手」按钮，点击后核对提示，选择「允许连接」。永存自动保存实际地址和密钥。该按钮随桌面端更新提供，当前尚未公开推送。
3. 用 `yongcun auth status --json` 检查登录状态，再用 `yongcun agent capabilities` 查看可用功能。无法连接时先确认服务是否运行，避免重复输入密钥。

连接信息以明文保存在当前系统用户的 `~/.yongcun/config.json`。同一用户下能读该文件的程序可共用连接。请只在可信电脑上授权，勿上传该文件。确认重新生成密钥会使原密钥失效。MCP 1.26.1 会在下次工具调用时读取新配置。

### 旧版手动接入

只有没有「授权本机助手」按钮且尚无有效配置时才需要此步骤。在永存中启用服务并生成密钥。由用户在本机私有终端按永存显示的服务地址执行一条命令，在隐藏输入的提示中填写密钥。不要把密钥传给助手。

| 常见平台 | 以桌面端显示的实际地址为准 |
| --- | --- |
| Windows x64 | `yongcun auth set-key --base-url http://127.0.0.1:14321` |
| Mac Apple 芯片、Mac Intel | `yongcun auth set-key --base-url http://127.0.0.1:14322` |

命令找不到时，可将上表中的 `yongcun` 替换为[本机启动脚本](../yongcun-agent/references/launcher.md)的调用方式。省略 `--base-url` 时优先沿用已保存的地址。配置一次后即可复用。

### 按需安装 Skill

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

先运行 `yongcun agent capabilities`。仅当 `creation` 含 `rewrite_text` 时使用。已开通服务且有相应权限的主账号和员工均可直接处理正文。

```sh
yongcun agent rewrite_text --help
yongcun agent rewrite_text --input -
```

第二条命令从标准输入读取一个 UTF-8 JSON 对象。可通过管道传入，下例仅预览。切勿把私人正文放在命令行参数、日志或调试输出中。

默认把整篇正文放在同一个 `text` 中，`strategy` 省略或设为 `auto`。保留换行时仍用整篇模式。只有用户明确要求逐段或逐行改写时才选 `segmented`，每篇仍只提交一个任务。

```json
{"title":"窗台的薄荷","text":"我把窗台上那盆薄荷挪到了门口。\n\n过了两天，叶子舒展开了。","strategy":"auto"}
```

核对字数、确认方式和费用。成功每篇 0.05 元。获得用户同意后，在原对象中加入 `execute: true` 与唯一的 `requestId`，仍从标准输入传递。成功时标准输出 JSON 的 `text` 为改写全文。结果不明仅用相同编号与原参数重查。详见[正文降 AI](../yongcun-agent/references/creation.md#正文降-ai)。

## 其他工作流

员工可以在授权范围内查询账号、稿件和任务。配套新版按当前账号的桌面功能权限及可见范围提供创作和运营工具，旧版可能只向主账号开放部分功能。如果 `creation` 不包含 `extract`，仅说明「当前账号暂不能使用素材提取」，停止调用。

```sh
yongcun agent capabilities
yongcun agent list
yongcun agent ops_revenue --help
yongcun agent ops_revenue --input '{"period":"week","format":"csv"}'
yongcun agent comments_preview --help
```

`--input -` 从标准输入读取 JSON。收入命令选择 CSV 时默认在终端输出 CSV 正文，加 `--json` 则保留完整 JSON。示例中的单引号适用于 macOS 终端，Windows 可通过标准输入传递 JSON。查看[运营](../yongcun-agent/references/operations.md)、[稿件和留言](../yongcun-agent/references/interactions.md)、[创作中心](../yongcun-agent/references/creation.md)。
