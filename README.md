# 永存 Agent

用 AI 助手查询微信公众号、筛选稿件，核对存稿和发表任务进度。工具通过本机 Agent Bridge 与已登录的永存桌面端通信。

| 组件 | 用途 | 入口 |
| --- | --- | --- |
| [CLI](yongcun-cli/README.md) | 在终端运行命令，支持 JSON 输出 | `yongcun` |
| [Skill](yongcun-agent/SKILL.md) | 指导 AI 助手选择命令、核对权限和任务结果 | `yongcun-agent` |
| [MCP](yongcun-mcp/README.md) | 供支持 MCP 的客户端通过标准输入输出调用 | `yongcun-mcp` |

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
   | Mac Apple 芯片、Mac Intel（2.2.8 及 2.2.9 第 06、07 包） | `yongcun auth set-key --base-url http://127.0.0.1:14322` |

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

## 数据与权限

- 配置文件位于用户主目录的 `.yongcun/config.json`，保存连接地址和明文 Key。请保护好本机用户目录，不要把该文件、Cookie 或账号数据发到聊天、日志、工单或仓库。
- 第三方 AI 客户端可能会把工具返回值发送给模型提供商。只授权可信客户端，按需选择工具。处理敏感资料前确认数据去向。撤销访问请在永存中停用 Bridge 或更换 Key。
- 修改分组、批量写入、删除、发表和留言前核对目标及影响。部分创建命令会直接执行。先查清具体命令的行为，避免自动重试导致重复发表。
- 1.23.0 是工具版本。桌面端版本、架构和登录权限会影响可用功能。尤其是排版主题、群发保护检测和补留言，需确认当前 Bridge 支持。工具清单不代表桌面端已实现每个接口。

## 常见问题

| 反馈 | 处理 |
| --- | --- |
| 找不到命令 | 新开终端，确认 npm 全局命令目录在 PATH 中。 |
| 无法连接 | 确认同机的永存和 Bridge 正在运行。若 Mac 曾用默认端口，按上表重新保存地址和 Key，再重启 MCP。 |
| 401 / 403 | 核对 Key 和当前账号权限。微信登录失效时，在永存内重新登录目标公众号。 |
| 404 / 503 | 核对资源编号、登录状态和桌面端版本。接口缺失时停止操作，避免反复提交。 |

## 开发与许可

当前版本为 **1.23.0**。从本仓库运行 `npm test`，测试使用临时目录、随机生成的测试值和模拟 Bridge，不需要真实账号。运行 `node yongcun-cli/src/index.mjs --help` 查看命令。可用 `npm uninstall -g @yongcun/agent` 移除全局命令，配置和独立安装的 Skill 需另行管理。

基于 [montisan/skills](https://github.com/montisan/skills/tree/4c9cb55b1ee15b6207682e1d3635f570b0ebafe5) 的 Skill 及同作者的 CLI、MCP 1.23.0（源码修订 `fbbe05b`）适配。保留原作者版权及 [MIT 许可](LICENSE)。详见 [变更记录](CHANGELOG.md)。
