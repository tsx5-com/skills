# 变更记录

## 1.23.0

- 新增永存 CLI、Agent Skill 和 MCP 服务，共用本机永存连接配置。
- CLI 和 MCP 可以一次安装。支持 Windows、Mac Apple 芯片和 Mac Intel 的本机接入流程。
- MCP 支持逐行 JSON 消息，并保留旧版长度头消息兼容。
- 输入 API Key 时隐藏字符。仅连接本机回环地址，拒绝跟随重定向。
