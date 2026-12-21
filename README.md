# 永存 Agent

用 AI 助手查询微信公众号、筛选稿件，核对存稿和发表任务进度。工具通过本机 Agent Bridge 与已登录的永存桌面端通信。

| 组件 | 用途 | 入口 |
| --- | --- | --- |
| [CLI](yongcun-cli/README.md) | 在终端运行命令，支持 JSON 输出 | `yongcun` |
| [Skill](yongcun-agent/SKILL.md) | 指导 AI 助手选择命令、核对权限和任务结果 | `yongcun-agent` |
| [MCP](yongcun-mcp/README.md) | 供支持 MCP 的客户端通过标准输入输出调用 | `yongcun-mcp` |

## 1.26.1 快速连接

已装好工具和 Skill 的用户，可以直接对 WorkBuddy 等支持本机工具的助手说下面这句话。

> 请用永存检查连接和当前账号的可用功能。只查状态，不读取稿件或执行任务。

1. 在同一台电脑、同一个系统用户下打开永存并登录。在「系统设置 → Agent Bridge」启用服务，等状态显示运行中。
2. **已连接的用户可以直接使用。** 首次连接时，如果页面有「授权本机助手」，点击后核对提示并选择「允许连接」。永存会自动保存实际地址和密钥，后续无需重复输入。
3. 助手通过 [Skill 启动脚本](yongcun-agent/references/launcher.md) 查找 WorkBuddy 安装的工具，无需手动设置 PATH。授权成功后，让助手重新检查状态。

「授权本机助手」需要配套桌面端，当前尚未公开推送。升级工具包不会给旧客户端添加按钮。没有该按钮时可继续使用已有连接，首次配置见[旧版手动接入](yongcun-cli/README.md#旧版手动接入)。

**授权范围**　连接信息以明文保存在当前系统用户的 `~/.yongcun/config.json`。同一用户下能读取该文件的程序可共用连接，请只在可信电脑上授权。若提示「重新授权」，确认后会生成新密钥，旧密钥失效，单独配置旧密钥的工具也需更新。

## 可以做什么

现在可以让助手先写文章，也可以直接贴入已有正文，用永存降 AI 后在对话里读到**完整改写稿**。无需先把文章存入永存，改写结果也不会自动写入稿库。这个功能已放进现有的 `yongcun-agent` 综合 Skill，无需另装一个 Skill。

| 你想做的事 | 可以直接告诉助手 | 入口 |
| --- | --- | --- |
| 正文降 AI | 用永存整篇改写我贴的正文，先报费用，等我确认后直接发回全文，不存稿。 | [正文降 AI](yongcun-agent/references/creation.md#正文降-ai) |
| 运营日报 | 汇总昨天收入、离线账号和未读，标出数据不全的账号，先给我企业微信草稿。 | [运营与团队](yongcun-agent/references/operations.md) |
| 查流量和收入 | 对比两个完整七天的阅读与推荐占比，列出指定日期的逐篇收入，按元导出 CSV。 | [统计口径和示例](yongcun-agent/references/operations.md) |
| 核对稿件 | 把文章和贴图分开，按每号两篇预览分配，检查封面、摘要和配图。 | [稿件与配图](yongcun-agent/references/interactions.md) |
| 批量留言 | 每号只看最新三篇，列出能留言的文章和跳过原因，等我确认。 | [留言和任务](yongcun-agent/references/interactions.md) |
| 辅助创作 | 看看有哪些写作 Skill 和模型。先预览方案，再按我选的人设写稿、排版、生成图片或视频。 | [创作中心](yongcun-agent/references/creation.md) |
| 安全核对 | 预检代理替换、账号恢复和迁移冲突，检查失败任务是否适合重试。 | [全部 MCP 工具](yongcun-agent/references/mcp.md) |

**可用范围**　请先查看 `yongcun agent capabilities`。员工可在授权范围内使用账号、稿件和任务等基础查询。主账号开通服务后，有权限的主账号或员工可在 `creation` 包含 `rewrite_text` 时直接处理正文。配套新版按当前账号在永存中的功能权限、可见分组和资料范围检查创作及运营操作。旧版可能只向主账号提供相关扩展，请以实际返回的能力为准。缺少 `extract` 时，当前账号不能使用 Agent 提取素材。

**执行前确认**　批量留言和配图会先生成单次预览。调用模型、写入、导出或执行留言前，请查看目标和可能的费用，按永存提示确认。企业微信日报只生成草稿，任务检查不会删除或重试。旧版发表、补留言命令仍可能直接执行，勿用来试连。

[官网接入教程](https://api.ykt.cc/agent) · [更新记录](CHANGELOG.md) · [权限说明](yongcun-agent/references/access.md)

## 安装和更新

支持 Windows x64、Mac Apple 芯片和 Mac Intel。需要 Node.js 18 或更高版本和 npm。CLI、MCP 仅使用 Node.js 内置模块。已安装的助手可能自带 Node.js。

在允许助手安装本机工具的环境中，可以请助手按以下步骤安装。第一条命令从官方仓库获取 CLI 和 MCP，第二条安装 Skill。全局安装须先征得用户同意。如果助手支持导入技能目录，也可以将完整的 `yongcun-agent` 文件夹导入该助手，保留 `scripts` 和 `references`。单独导入 Skill 不会安装 CLI 和 MCP。

```sh
npm install -g https://codeload.github.com/tsx5-com/skills/tar.gz/refs/heads/main
npx skills add tsx5-com/skills --skill yongcun-agent -g
```

更新时请同时更新工具包和 Skill。让助手重新加载 Skill，已运行的旧版 MCP 进程也需重新启动以载入新代码。随后按[快速连接](#1260-快速连接)检查授权。

### 连接后先检查可用功能

以下命令由助手执行。找不到全局命令时，请助手改用[本机启动脚本](yongcun-agent/references/launcher.md)。

```sh
yongcun auth status --json
yongcun agent capabilities
yongcun agent list
```

可以试着说「用永存列出前五个可见公众号，只显示名称和在线状态」。工具清单展示的是安装包提供的命令，执行范围取决于当前登录账号。

### 使用 MCP

将以下条目合并到客户端的 MCP 设置中，保留已有服务。使用相同的本机用户启动，默认共用永存与 CLI 的连接配置。

```json
{
  "mcpServers": {
    "yongcun": { "command": "yongcun-mcp", "args": [] }
  }
}
```

MCP 使用 stdio，启动后等待消息。请先调用 `yongcun_status` 和 `yongcun_capabilities`。若找不到全局命令，参照[启动说明](yongcun-agent/references/launcher.md)使用 Node.js 绝对路径和 `launch.mjs --mcp`。从 1.26.0 起，MCP 每次调用工具时重新读取连接配置。更新本机授权后无需重启。

默认提供 136 个 MCP 工具。Cookie 导入和导出已从普通会话隔离，仅限受信任的本机环境单独启用。详见 [MCP 使用说明](yongcun-mcp/README.md)。

### 在本机用豆包处理正文

1. 在运行永存的同一台电脑上完成上述安装与连接。不要向豆包发送密钥或配置文件。
2. 在支持「本地电脑」的豆包工作模式中，使用现有综合 Skill 和本地 CLI。若你的助手支持本机 stdio MCP，也可配置 `yongcun-mcp`。只有普通聊天或云端执行环境时，无法直接访问这台电脑的永存。请勿向公网开放 Bridge。
3. 先问「请检查本机永存是否支持 `rewrite_text`，只检查能力，先不要处理文章。」看到支持后，可以让豆包直接处理它刚写的文章。

> 请帮我写一篇关于周末城市散步的文章。写完就用本机永存整篇降 AI，我同意这篇正文交给降 AI 服务，成功后从主账号扣 0.05 元。请把改写后的全文直接发给我，保留标题和段落，不存稿、不发表。

如果手上已经有文章，也可以把下面的要求和正文一起发给助手。

> 用永存给下面这篇文章整篇降 AI。先告诉我字数、价格和是否要在永存确认，等我说继续。成功后保留原有段落，直接给我改写后的全文，不要摘要，也不要保存或发表。

默认将整篇正文作为一个任务交给永存（`strategy: "auto"`）。保留原有段落时也用整篇模式。只有明确要求逐段或逐行改写时才用 `segmented`。已保存的成稿也默认整篇改写。

预览免费，执行时预扣主账号余额，成功每篇 **0.05 元**，服务确认失败会释放费用。预览中的 `confirmation` 决定是否弹窗。`ask` 需要在永存中确认，`auto` 表示永存不再弹窗。在「系统设置 → Agent Bridge」切到自动执行前，请确认所有持有本机连接密钥的助手都可信。若超时或结果不明，只能用原请求编号和完全相同的参数重查，不要另建任务。详见[参数和操作示例](yongcun-agent/references/creation.md#正文降-ai)。

## 数据与权限

- 直接改写不会写入本地稿件库。桌面端在应用用户数据目录的 `agent-rewrite/` 下保存开关与防重复提交的摘要，不写入文章。执行时正文会交给降 AI 服务，服务端保留任务结果供同号查询，全文也会返回给发起调用的助手。

- 配置文件位于用户主目录的 `.yongcun/config.json`，保存连接地址和明文 Key。请保护好本机用户目录，不要把该文件、Cookie 或账号数据发到聊天、日志、工单或仓库。
- 第三方 AI 客户端可能会把工具返回值发送给模型提供商。只授权可信客户端，按需选择工具。处理敏感资料前确认数据去向。撤销访问请在永存中停用 Bridge 或更换 Key。
- 修改分组、批量写入、删除、发表和留言前核对目标及影响。部分创建命令会直接执行。先查清具体命令的行为，避免自动重试导致重复发表。
- 桌面端版本、架构和登录权限会影响可用功能。尤其是排版主题、群发保护检测和补留言，需确认当前 Bridge 支持。工具清单不代表桌面端已实现每个接口。

## 常见问题

| 反馈 | 处理 |
| --- | --- |
| 找不到命令 | 让助手使用 [Skill 启动脚本](yongcun-agent/references/launcher.md)。若提示缺少工具包，先补装 CLI 和 MCP。 |
| 无法连接 | 检查永存是否运行、是否登录及 Agent Bridge 是否启用。服务停止时重填密钥无效。 |
| 未授权或 Bridge 返回 401 | 在永存核对本机助手授权。旧版按[手动接入](yongcun-cli/README.md#旧版手动接入)操作。若是公众号登录失效，仅在永存重新登录该公众号。 |
| 只有 MCP 失败 | 检查是否保留旧的地址或密钥覆盖项。详见 [MCP 连接排查](yongcun-mcp/README.md#连接排查)。 |
| 403 或缺少某项能力 | 停止该操作，说明当前账号的可用范围。重新授权连接不会增加业务权限。 |

| 404 / 503 | 核对资源编号、登录状态和桌面端版本。接口缺失时停止操作，避免反复提交。 |

## 开发与许可

当前版本为 **1.26.1**。从本仓库运行 `npm test`，测试使用临时目录、随机生成的测试值和模拟 Bridge，不需要真实账号。运行 `node yongcun-cli/src/index.mjs --help` 查看命令。可用 `npm uninstall -g @yongcun/agent` 移除全局命令，配置和独立安装的 Skill 需另行管理。

基于 [montisan/skills](https://github.com/montisan/skills/tree/4c9cb55b1ee15b6207682e1d3635f570b0ebafe5) 的 Skill 及同作者的 CLI、MCP 1.23.0（源码修订 `fbbe05b`）适配。保留原作者版权及 [MIT 许可](LICENSE)。详见 [变更记录](CHANGELOG.md)。
