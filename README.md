# 永存 Agent

用 AI 助手查询微信公众号、筛选稿件，核对存稿和发表任务进度。工具通过本机 Agent Bridge 与已登录的永存桌面端通信。

| 组件 | 用途 | 入口 |
| --- | --- | --- |
| [CLI](yongcun-cli/README.md) | 在终端运行命令，支持 JSON 输出 | `yongcun` |
| [Skill](yongcun-agent/SKILL.md) | 指导 AI 助手选择命令、核对权限和任务结果 | `yongcun-agent` |
| [MCP](yongcun-mcp/README.md) | 供支持 MCP 的客户端通过标准输入输出调用 | `yongcun-mcp` |

## 1.25.0 可以做什么

现在可以让助手先写文章，也可以直接贴入已有正文，用永存降 AI 后在对话里读到**完整改写稿**。无需先把文章存入永存，改写结果也不会自动写入稿库。这个功能已放进现有的 `yongcun-agent` 综合 Skill，无需另装一个 Skill。

| 你想做的事 | 可以直接告诉助手 | 入口 |
| --- | --- | --- |
| 正文降 AI | 用永存逐段处理我贴的正文，先报费用，等我确认后直接发回全文，不存稿。 | [正文降 AI](yongcun-agent/references/creation.md#正文降-ai) |
| 运营日报 | 汇总昨天收入、离线账号和未读，标出数据不全的账号，先给我企业微信草稿。 | [运营与团队](yongcun-agent/references/operations.md) |
| 查流量和收入 | 对比两个完整七天的阅读与推荐占比，列出指定日期的逐篇收入，按元导出 CSV。 | [统计口径和示例](yongcun-agent/references/operations.md) |
| 核对稿件 | 把文章和贴图分开，按每号两篇预览分配，检查封面、摘要和配图。 | [稿件与配图](yongcun-agent/references/interactions.md) |
| 批量留言 | 每号只看最新三篇，列出能留言的文章和跳过原因，等我确认。 | [留言和任务](yongcun-agent/references/interactions.md) |
| 辅助创作 | 看看有哪些写作 Skill 和模型。先预览方案，再按我选的人设写稿、排版、生成图片或视频。 | [创作中心](yongcun-agent/references/creation.md) |
| 安全核对 | 预检代理替换、账号恢复和迁移冲突，检查失败任务是否适合重试。 | [全部 MCP 工具](yongcun-agent/references/mcp.md) |

**先看版本**　正文降 AI 需要工具包 1.25.0 和配套新版永存。**2.2.9 和 2.3.0 第 01 包均不支持正文降 AI**。安装工具包不会更新桌面端。以 `yongcun agent capabilities` 返回的 `creation` 列表中出现 `rewrite_text` 为准。主账号须先在「创作中心 → 排版降AI → 降AI设置」开通服务。使用时请登录并解锁有权限的主账号或员工账号。员工的这项授权不扩展到其他创作工具。

**执行前确认**　批量留言和配图会先生成单次预览。调用模型、写入、导出或执行留言前，请查看目标和可能的费用，按永存提示确认。企业微信日报只生成草稿，任务检查不会删除或重试。旧版发表、补留言命令仍可能直接执行，勿用来试连。

[官网接入教程](https://api.ykt.cc/agent) · [更新记录](CHANGELOG.md) · [权限说明](yongcun-agent/references/access.md)

## 安装并连接

适用于运行永存的 Windows x64、Mac Apple 芯片和 Mac Intel 电脑。请使用 Node.js 18 或更高版本，推荐仍在维护的 LTS 版本。CLI 和 MCP 仅依赖 Node.js 内置模块。

1. 打开永存并登录。在「设置 → Agent Bridge」中启用服务，生成本机 API Key。
2. 在这台电脑的终端安装 CLI 和 MCP。下面的命令从本仓库 main 分支获取两项工具。

   ```sh
   npm install -g https://codeload.github.com/tsx5-com/skills/tar.gz/refs/heads/main
   yongcun --version
   ```

3. 按平台选择下表中的一条命令，在本机终端运行，按提示输入 Key。输入时不会显示字符。

   | 永存桌面端 | 本机配置命令 |
   | --- | --- |
   | Windows x64 | `yongcun auth set-key --base-url http://127.0.0.1:14321` |
   | Mac Apple 芯片、Mac Intel（2.2.8 及 2.2.9 第 06 至 09 包） | `yongcun auth set-key --base-url http://127.0.0.1:14322` |

   工具未配置时默认使用 `14321`，桌面端的监听端口可能不同。其他版本请先核对永存的 Bridge 地址。保存配置后，检查登录状态并尝试只读查询。

   ```sh
   yongcun auth status --json
   yongcun accounts list --page-size 5 --json
   ```

4. 使用支持 Skills 的助手时，按需安装 Skill，选择目标应用并重启助手。也可手动复制整个 `yongcun-agent` 目录到助手的技能目录。

   ```sh
   npx skills add tsx5-com/skills --skill yongcun-agent -g
   ```

可以试着说「用永存列出前五个公众号，只显示名称和在线状态」。如果只用命令行，可跳过第 4 步。

### 连接后先检查可用功能

```sh
yongcun agent capabilities
yongcun agent list
yongcun agent ops_overview
yongcun agent comments_preview --help
```

重新执行安装命令可更新 CLI 与 MCP。Skill 也需更新，之后重启助手。工具包使用同一份工作流代码，源码方式运行时保留仓库中的 CLI 和 MCP 两个目录。只有需要使用指令文件时才单独复制完整的 `yongcun-agent` 目录。

### 使用 MCP

将以下条目合并到客户端的 MCP 设置中，保留已有服务。使用相同的本机用户启动，默认共用 CLI 保存的配置。

```json
{
  "mcpServers": {
    "yongcun": { "command": "yongcun-mcp", "args": [] }
  }
}
```

MCP 使用 stdio，直接运行后会等待消息。连接成功后先调用 `yongcun_status`。客户端若找不到全局命令，使用 `node` 作为 command，将 `npm root -g` 输出目录下的 `@yongcun/agent/yongcun-mcp/src/index.mjs` 绝对路径作为唯一参数。修改 Key 后重启 MCP 服务。

默认提供 136 个 MCP 工具。Cookie 导入和导出已从普通会话隔离，仅限受信任的本机环境单独启用。详见 [MCP 使用说明](yongcun-mcp/README.md)。

### 在本机用豆包处理正文

1. 在运行永存的同一台电脑上完成上述安装与连接。密钥仅在自己的终端按提示输入，不发给豆包。
2. 在支持「本地电脑」的豆包工作模式中，使用现有综合 Skill 和本地 CLI。若你的助手支持本机 stdio MCP，也可配置 `yongcun-mcp`。只有普通聊天或云端执行环境时，无法直接访问这台电脑的永存。请勿向公网开放 Bridge。
3. 先问「请检查本机永存是否支持 `rewrite_text`，只检查能力，先不要处理文章。」看到支持后，可以让豆包直接处理它刚写的文章。

> 请帮我写一篇关于周末城市散步的文章。写完就用本机永存逐段降 AI，我同意这篇正文交给降 AI 服务，成功后从主账号扣 0.05 元。请把改写后的全文直接发给我，保留标题和段落，不存稿、不发表。

如果手上已经有文章，也可以把下面的要求和正文一起发给助手。

> 用永存给下面这篇文章逐段降 AI。先告诉我字数、价格和是否要在永存确认，等我说继续。成功后保留原有段落，直接给我改写后的全文，不要摘要，也不要保存或发表。

预览免费，执行时预扣主账号余额，成功每篇 **0.05 元**，服务确认失败会释放费用。预览返回 `ask` 时还需在永存中确认，`auto` 表示永存不再弹窗。在「系统设置 → Agent Bridge」切到自动执行前，请确认所有持有本机连接密钥的助手都可信。若超时或结果不明，只能用原请求编号和完全相同的参数重查，不要另建任务。详见[参数和操作示例](yongcun-agent/references/creation.md#正文降-ai)。

## 数据与权限

- 直接改写不会写入本地稿件库。桌面端在应用用户数据目录的 `agent-rewrite/` 下保存开关与防重复提交的摘要，不写入文章。执行时正文会交给降 AI 服务，服务端保留任务结果供同号查询，全文也会返回给发起调用的助手。

- 配置文件位于用户主目录的 `.yongcun/config.json`，保存连接地址和明文 Key。请保护好本机用户目录，不要把该文件、Cookie 或账号数据发到聊天、日志、工单或仓库。
- 第三方 AI 客户端可能会把工具返回值发送给模型提供商。只授权可信客户端，按需选择工具。处理敏感资料前确认数据去向。撤销访问请在永存中停用 Bridge 或更换 Key。
- 修改分组、批量写入、删除、发表和留言前核对目标及影响。部分创建命令会直接执行。先查清具体命令的行为，避免自动重试导致重复发表。
- 桌面端版本、架构和登录权限会影响可用功能。尤其是排版主题、群发保护检测和补留言，需确认当前 Bridge 支持。工具清单不代表桌面端已实现每个接口。

## 常见问题

| 反馈 | 处理 |
| --- | --- |
| 找不到命令 | 新开终端，确认 npm 全局命令目录在 PATH 中。 |
| 无法连接 | 确认同机的永存和 Bridge 正在运行。若 Mac 曾用默认端口，按上表重新保存地址和 Key，再重启 MCP。 |
| 401 / 403 | 核对 Key 和当前账号权限。微信登录失效时，在永存内重新登录目标公众号。 |
| 404 / 503 | 核对资源编号、登录状态和桌面端版本。接口缺失时停止操作，避免反复提交。 |

## 开发与许可

当前版本为 **1.25.0**。从本仓库运行 `npm test`，测试使用临时目录、随机生成的测试值和模拟 Bridge，不需要真实账号。运行 `node yongcun-cli/src/index.mjs --help` 查看命令。可用 `npm uninstall -g @yongcun/agent` 移除全局命令，配置和独立安装的 Skill 需另行管理。

基于 [montisan/skills](https://github.com/montisan/skills/tree/4c9cb55b1ee15b6207682e1d3635f570b0ebafe5) 的 Skill 及同作者的 CLI、MCP 1.23.0（源码修订 `fbbe05b`）适配。保留原作者版权及 [MIT 许可](LICENSE)。详见 [变更记录](CHANGELOG.md)。
