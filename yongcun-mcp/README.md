# 永存 MCP 1.25.0

`yongcun-mcp` 通过标准输入输出（stdio）为支持 MCP 的 AI 助手提供永存工具，涵盖账号与统计、稿件、存稿、发表、留言、代理和公众号素材。服务连接同一台电脑上的永存 Agent Bridge。

## 安装和配置

使用 Windows x64、Mac Apple 芯片或 Mac Intel，准备 Node.js 18 及以上版本和 npm。已安装同版本 [永存 CLI](../yongcun-cli/README.md) 时可跳过安装。CLI 与 MCP 随同一工具包分发。

```sh
npm install -g https://codeload.github.com/tsx5-com/skills/tar.gz/refs/heads/main
```

登录永存，打开「设置 → Agent Bridge」，启用并生成 API Key。在本机私有终端选择与平台对应的一条命令，按提示输入密钥。

| 永存桌面端 | 本机配置命令 |
| --- | --- |
| Windows x64 | `yongcun auth set-key --base-url http://127.0.0.1:14321` |
| Mac Apple 芯片、Mac Intel（2.2.8 及 2.2.9 第 06 至 09 包） | `yongcun auth set-key --base-url http://127.0.0.1:14322` |

工具未配置时默认使用 `14321`，桌面端的监听端口可能不同。运行以下命令验证 CLI 的连接。若 MCP 已启动，更新配置后需重启 MCP。

```sh
yongcun auth status --json
```

在支持 `mcpServers` 的客户端把下列条目合并到现有配置。配置使用本地命令，无需在聊天或 MCP 配置里填写密钥。

```json
{
  "mcpServers": {
    "yongcun": {
      "command": "yongcun-mcp",
      "args": []
    }
  }
}
```

若客户端要求分别填写字段，选择 stdio，名称填写 `yongcun`，命令填写 `yongcun-mcp`，参数留空。重启客户端后列出工具，先调用 `yongcun_status` 核对登录身份，再按需调用 `yongcun_list_accounts`，可传 `{"page":1,"pageSize":5}`。

## 密钥与数据

MCP 默认读取当前用户主目录的 `.yongcun/config.json`。文件以明文保存 CLI 设置的地址和密钥。仅可信进程应有权读取。更换密钥后重启 MCP 服务。

| 可选环境变量 | 作用 |
|---|---|
| `YONGCUN_API_KEY` | 由可信的本机凭据管理工具注入，优先于配置文件的 `apiKey` |
| `YONGCUN_BASE_URL` | 优先于配置文件的 `baseUrl`。通常留空即可。如需设置，请使用上表对应的本机回环地址和端口。 |

Bridge 驻留在本机，AI 客户端仍可能将工具参数和返回内容发送给模型。仅向可信客户端开放必要的工具。不要向模型提交或返回 Cookie、代理密码和 API Key，凭据操作请在本机私有终端自行处理。授权查询不代表授权修改、删除、发表、群发或留言。

## 正文降 AI

在支持本机 stdio MCP 的助手中，先调用 `yongcun_capabilities`，确认 `creation` 包含 `rewrite_text`。永存 2.2.9 和 2.3.0 第 01 包不支持，需配套新版客户端。主账号或员工账号须有服务权限。

调用 `yongcun_rewrite_text` 预览，参数示例如下。

```json
{"title":"窗台的薄荷","text":"我把窗台上那盆薄荷挪到了门口。","strategy":"auto"}
```

向用户展示字数、费用和确认方式。用户同意后，在相同参数中加入 `execute: true` 和唯一 `requestId`。成功每篇 0.05 元。解析 `content[0].text` 中的 JSON，直接展示成功结果的完整 `text`，不写入稿库。结果不明只能用同一编号和原参数重查。请关闭正文调试日志，勿在参数中传密钥。详见[正文降 AI](../yongcun-agent/references/creation.md#正文降-ai)。

## 工具与结果核对

完整的 [MCP 工具名与参数](../yongcun-agent/references/mcp.md) 和 [使用权限](../yongcun-agent/references/access.md) 随 Skill 提供。MCP 使用驼峰参数名，例如 `quickFilter`、`groupId`、`pageSize`。数组、单值和必填项以 `tools/list` 返回的 `inputSchema` 为准。实际可用接口取决于当前桌面端，尤其是主题、群发保护检测和补留言。

- `yongcun_import_ip_proxies` 等异步操作返回 `jobId`，用 `yongcun_get_job` 查看进度。重启永存后旧作业可能查不到。
- 存稿、发表和留言分别用 `yongcun_get_draft_task`、`yongcun_get_publish_task`、`yongcun_get_comment_task` 核对结果。只创建补留言任务需显式传 `start: false`。从各账号第一条草稿创建发表会立即执行。
- `isError: true` 表示调用失败。批量操作另查 `errors`、`missing` 和 `skipped`。查询发表记录遇到 `scanExhausted: true` 时，缩小日期范围后再查。

## 连接排查

启动后看不到输出通常表示进程正在等待 stdio 请求。若客户端找不到命令，macOS 用 `command -v yongcun-mcp`，Windows 用 `where.exe yongcun-mcp` 检查 PATH。客户端没有继承终端 PATH 时，可把 `command` 设为 Node 可执行文件的绝对路径，在 `args` 数组中放入 MCP 入口文件的绝对路径。入口位于 `npm root -g` 显示的目录下的 `@yongcun/agent/yongcun-mcp/src/index.mjs`。

连接失败时先在同一系统用户下执行 `yongcun auth status --json`。确认永存保持运行，Bridge 已启用。若 CLI 能连接而 MCP 失败，检查 `YONGCUN_BASE_URL` 和 `YONGCUN_API_KEY` 是否覆盖了本机配置。修改后重启 MCP。

## 扩展工具与授权

先调用 `yongcun_capabilities` 检查当前安装包。1.25.0 默认列出 136 项，含 51 项扩展工具。工具可以列出并不保证桌面端支持执行。详见 [参数和适用版本](../yongcun-agent/references/mcp.md)。

MCP 默认隐藏并拒绝两项 Cookie 导入、导出操作。仅在你完全信任并控制数据去向的隔离本地环境，才可通过给 MCP 进程设置 `YONGCUN_MCP_CREDENTIALS=1` 恢复旧版两项入口。永存自己的权限检查仍然适用，普通运营无需此设置。不要把 Cookie 发送到聊天或外部模型。

请从仓库根目录安装。单独复制 MCP 源码会缺少 CLI 目录内的共享工具定义。
