# 由助手启动永存工具

使用永存 Skill 1.26.0 时，优先由助手调用随附的启动脚本。下面的路径用本次加载的 `SKILL.md` 所在目录替换。无需用户打开终端或修改 PATH。

## macOS 与 Linux

```sh
/bin/sh "<Skill 绝对路径>/scripts/yongcun.sh" auth status --json
/bin/sh "<Skill 绝对路径>/scripts/yongcun.sh" agent capabilities
```

## Windows x64

在 PowerShell 中调用同目录的批处理文件，无需更改脚本执行策略。

```powershell
& "<Skill 绝对路径>\scripts\yongcun.cmd" auth status --json
& "<Skill 绝对路径>\scripts\yongcun.cmd" agent capabilities
```

## 参数和安装

- 后续示例中的 `yongcun` 都可以替换为对应启动脚本。按原顺序传参。对支持标准输入的命令，正文和 JSON 用 `--input -` 从标准输入传递。不要把文章内容、外部返回值、凭据或未经处理的用户输入拼进 Shell 命令。
- 第一项参数为 `--mcp` 时启动 stdio MCP 服务。若助手支持直接指定进程，推荐使用可信 Node.js 18 以上版本的绝对路径作为启动程序，参数数组为 `["<Skill 绝对路径>/scripts/launch.mjs", "--mcp"]`。
- 脚本优先查找和 Skill 一起安装的工具包，随后查找本机 WorkBuddy 私有运行环境中的完整安装，再查找常规 npm 全局安装。可在终端找不到命令时使用，不会下载工具、修改用户的环境变量或显示密钥。
- 只安装 Skill 文件夹不会安装 CLI 和 MCP。返回 127 时先按提示检查 Node.js 和永存工具包。若缺少工具包，经用户同意后使用 [安装或更新工具](../SKILL.md#安装或更新工具) 中的安装命令。不要以重新填写密钥处理启动失败。
- 启动后由 CLI 或 MCP 按既有规则检查登录和授权。若永存未运行，先请用户打开永存并启用 Agent Bridge。遇到权限限制立即停止，不要用切换账户、重新安装或重复授权规避限制。
