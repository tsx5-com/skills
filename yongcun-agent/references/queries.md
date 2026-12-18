# 永存 · 查询与过滤

优先加 `--json`。分页使用 `--page`、`--page-size`。列表为空时先核对账号、筛选条件和权限。

## 基础查询

```bash
yongcun auth status --json
yongcun accounts list --json
yongcun accounts get <账号ID> --json
yongcun manuscripts list --json
yongcun manuscripts get <稿件ID> --json --include content
yongcun draft-tasks list --json
yongcun draft-tasks get <任务ID> --json
yongcun publish-tasks list --json
yongcun publish-tasks get <任务ID> --json
```

## 分组、标签、代理、分类与员工

```bash
yongcun groups list --json
yongcun groups get <分组ID> --json
yongcun tags list --json
yongcun tags get <标签ID> --json
yongcun ip-proxies list --json
yongcun ip-proxies get <代理ID> --json
yongcun categories list --json
yongcun categories get <分类ID> --json
yongcun employees list --json    # 仅主账号
yongcun employees get <员工ID> --json
```

## 列表过滤（英文码，与桌面端一致）

多选 ID 用**逗号分隔**（CLI 用 `--group a,b`；HTTP 用 `groupId=a,b`）。省略或空 = 不限。

## 账号 `accounts list`

| Flag | 取值 |
|------|------|
| `--group` | 分组 id；特殊值 `ungrouped`（未分组） |
| `--tag` | 标签 id；特殊值 `untagged`（未打标） |
| `--type` | `all` \| `official` \| `mini_program` |
| `--quick-filter` | `all` \| `online` \| `offline` \| `renewedToday` \| `notRenewedToday` \| `needsAttention` \| `withIp` \| `direct` |
| `--remark` | 备注筛选项字面值（逗号多选） |
| `--q` | 搜索 name/wxid/owner/remark |

```bash
yongcun accounts list --quick-filter online --group g1,g2 --json
yongcun accounts list --tag untagged --quick-filter needsAttention --json
```

## 稿件 `manuscripts list`

| Flag | 取值 |
|------|------|
| `--category` | 分类 id；特殊值 `uncategorized` |
| `--assigned` | `all` \| `assigned` \| `unassigned` |
| `--saved` | `all` \| `saved` \| `unsaved` |
| `--cover` | `all` \| `set` \| `unset` |
| `--source-url` | `all` \| `set` \| `unset` |
| `--summary` | `all` \| `set` \| `unset` |
| `--q` | 搜索 title / sourceFileName |

```bash
yongcun manuscripts list --assigned unassigned --cover unset --source-url unset --summary unset --json
```

## 存稿任务 `draft-tasks list`

| Flag | 取值 |
|------|------|
| `--status` | `all` \| `pending` \| `running` \| `completed` \| `failed`（`completed` **含** `partial_completed`） |
| `--content-type` | `all` \| `article` \| `note` |
| `--completed` | `all` \| `today` \| `yesterday` \| `last_3_days` |
| `--publish` | `all` \| `published` \| `unpublished` |
| `--q` | 搜索账号名 |

```bash
yongcun draft-tasks list --status completed --completed today --json
```

## 发表任务 `publish-tasks list`

| Flag | 取值 |
|------|------|
| `--status` | `all` \| `pending` \| `running` \| `failed` \| `published` \| `scheduled`（`scheduled` = UI「已定时」） |
| `--q` | 搜索账号名 |

```bash
yongcun publish-tasks list --status scheduled --json
```

## 代理 IP `ip-proxies list`

| Flag | 取值 |
|------|------|
| `--status` | `all` \| `healthy` \| `slow` \| `failed` |
| `--group` | 分组 id（逗号多选）；特殊值 `ungrouped` |
| `--q` | 搜索 label/host/username/remark/绑定账号名 |

## 留言任务

```bash
yongcun comment-tasks list --page 1 --page-size 10 --json
yongcun comment-tasks get <留言任务ID> --json
```

列表可按 `--q`、`--status` 过滤。补留言功能取决于当前桌面端提供的接口。
