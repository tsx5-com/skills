# 永存 MCP 1.26.1

`yongcun-mcp` 通过标准输入输出（stdio）为支持 MCP 的 AI 助手提供永存工具，涵盖账号与统计、稿件、存稿、发表、留言、代理和公众号素材。服务连接同一台电脑上的永存 Agent Bridge。

## 安装和配置

使用 Windows x64、Mac Apple 芯片或 Mac Intel，准备 Node.js 18 及以上版本和 npm。已安装同版本 [永存 CLI](../yongcun-cli/README.md) 时可跳过安装。CLI 与 MCP 随同一工具包分发。

```sh
npm install -g https://codeload.github.com/tsx5-com/skills/tar.gz/refs/heads/main
```

打开永存并登录，在「系统设置 → Agent Bridge」启用服务。已有有效配置可直接复用。首次连接时，如果页面有「授权本机助手」，点击并确认「允许连接」，永存会保存当前服务地址和密钥。配套桌面端尚未公开推送。没有按钮且尚无有效配置时，按[旧版手动接入](../yongcun-cli/README.md#旧版手动接入)配置一次。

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

若客户端要求分别填写字段，选择 stdio，名称填写 `yongcun`，命令填写 `yongcun-mcp`，参数留空。配置生效后，先调用 `yongcun_status` 和 `yongcun_capabilities` 核对当前身份和可用功能，再按需调用 `yongcun_list_accounts`，可传 `{"page":1,"pageSize":5}`。

如果客户端找不到全局命令，优先使用 [Skill 启动脚本](../yongcun-agent/references/launcher.md)。可将 `command` 设为可信的 Node.js 绝对路径，`args` 设为 `["<Skill 绝对路径>/scripts/launch.mjs", "--mcp"]`。使用原生 Windows 路径时注意 JSON 中的反斜杠需要转义。

## 密钥与数据

每次调用工具时，MCP 1.26.1 都会重新读取连接配置。默认使用当前系统用户的 `~/.yongcun/config.json`。文件以明文保存地址和密钥，同一用户下能读该文件的程序可共用连接。仅在可信电脑上授权。更新本机授权后无需重启。确认重新生成密钥会让原密钥失效。

| 可选环境变量 | 作用 |
|---|---|
| `YONGCUN_API_KEY` | 从可信的本机凭据管理工具注入，覆盖文件中的密钥。 |
| `YONGCUN_BASE_URL` | 覆盖连接地址，仅允许本机 IPv4 回环地址。与授权地址不同时不复用文件中的密钥。 |

通常不设置上述变量。确需使用不同地址时，应同时显式提供对应密钥。若两项同时提供，MCP 直接使用该组合。不要把密钥写入可共享的 MCP 配置。

Bridge 驻留在本机，AI 客户端仍可能将工具参数和返回内容发送给模型。仅向可信客户端开放必要的工具。不要向模型提交或返回 Cookie、代理密码和 API Key，凭据操作请在本机私有终端自行处理。授权查询不代表授权修改、删除、发表、群发或留言。

## 正文降 AI

在支持本机 stdio MCP 的助手中，先调用 `yongcun_capabilities`，确认 `creation` 包含 `rewrite_text`。需配套客户端支持。主账号或员工账号须有服务权限。

调用 `yongcun_rewrite_text` 预览，参数示例如下。

默认把整篇正文放在同一个 `text` 中，`strategy` 省略或设为 `auto`。保留换行时仍用整篇模式。只有用户明确要求逐段或逐行改写时才选 `segmented`，每篇仍只提交一个任务。

```json
{"title":"窗台的薄荷","text":"我把窗台上那盆薄荷挪到了门口。\n\n过了两天，叶子舒展开了。","strategy":"auto"}
```

向用户展示字数、费用和确认方式。用户同意后，在相同参数中加入 `execute: true` 和唯一 `requestId`。成功每篇 0.05 元。解析 `content[0].text` 中的 JSON，直接展示成功结果的完整 `text`，不写入稿库。结果不明只能用同一编号和原参数重查。请关闭正文调试日志，勿在参数中传密钥。详见[正文降 AI](../yongcun-agent/references/creation.md#正文降-ai)。

## 工具与结果核对

完整的 [MCP 工具名与参数](../yongcun-agent/references/mcp.md) 和 [使用权限](../yongcun-agent/references/access.md) 随 Skill 提供。MCP 使用驼峰参数名，例如 `quickFilter`、`groupId`、`pageSize`。数组、单值和必填项以 `tools/list` 返回的 `inputSchema` 为准。实际可用接口取决于当前桌面端，尤其是主题、群发保护检测和补留言。

- `yongcun_import_ip_proxies` 等异步操作返回 `jobId`，用 `yongcun_get_job` 查看进度。重启永存后旧作业可能查不到。
- 存稿、发表和留言分别用 `yongcun_get_draft_task`、`yongcun_get_publish_task`、`yongcun_get_comment_task` 核对结果。只创建补留言任务需显式传 `start: false`。从各账号第一条草稿创建发表会立即执行。
- `isError: true` 表示调用失败。批量操作另查 `errors`、`missing` 和 `skipped`。查询发表记录遇到 `scanExhausted: true` 时，缩小日期范围后再查。

## 连接排查

- 启动后暂时没有输出通常是服务在等待 stdio 请求。找不到命令时让助手使用启动脚本，确认 Node.js 和工具包均已安装。
- 连接失败先检查永存是否运行、是否登录、服务是否开启。遇到服务停止时无需重新输入密钥。Bridge 报未授权时，再检查本机助手授权。
- CLI 正常而 MCP 失败时，核对两者是否使用同一系统用户，并检查是否保留旧的环境变量。若提示地址不一致，请移除旧的 `YONGCUN_BASE_URL` 或提供与该地址匹配的凭据。更改进程环境变量或升级程序后需重启 MCP，单纯更新本机授权文件无需重启。
- 已连接但无权使用某个功能时，停止该操作。配套新版根据员工在桌面端的功能权限和数据范围提供相应工具。旧版可能限制部分扩展。基础查询按可见范围返回，直接正文降 AI 单独检查服务权限。若 `creation` 不含 `extract`，只说明「当前账号暂不能使用素材提取」，不要切换身份或改用其他接口。

## 扩展工具与授权

先调用 `yongcun_capabilities` 检查当前安装包。1.26.1 默认列出 136 项，含 51 项扩展工具。工具可以列出并不保证桌面端支持执行。详见 [参数和适用版本](../yongcun-agent/references/mcp.md)。

MCP 默认隐藏并拒绝两项 Cookie 导入、导出操作。仅在你完全信任并控制数据去向的隔离本地环境，才可通过给 MCP 进程设置 `YONGCUN_MCP_CREDENTIALS=1` 恢复旧版两项入口。永存自己的权限检查仍然适用，普通运营无需此设置。不要把 Cookie 发送到聊天或外部模型。

请从仓库根目录安装。单独复制 MCP 源码会缺少 CLI 目录内的共享工具定义。
