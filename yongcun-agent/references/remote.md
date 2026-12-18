# 永存 · 公众号草稿箱、发表记录与素材库

先查询目标账号和资源，只有获得用户明确授权才改动远端。区分仅查询和另存、修改可见性、删除等操作。

## 公众号远端草稿箱 / 已发表 / 素材库

实时查询/操作微信公众平台，**非**永存本地任务表。须**目标账号在线**且已登录公众平台。草稿另存为**全同步**，可能较久。

```bash
# ， 读 ，
yongcun accounts list --quick-filter online --json          # 先找在线账号
yongcun accounts mp-drafts <账号ID> --q 关键词 --json
yongcun accounts mp-drafts <账号ID> --content-type note --json   # 贴图草稿
yongcun accounts mp-published <账号ID> --date-preset today --json
yongcun accounts mp-published <账号ID> --from 2026-07-01 --to 2026-07-17 --json
yongcun accounts mp-images <账号ID> [--group <id>] [--page n] [--page-size n] --json

# ， 写 ，
yongcun accounts mp-drafts-delete <账号ID> <draftId> --confirm --json
# --targets：另存目标账号 ID；--upload-material：同步时上传到目标素材库
yongcun accounts mp-drafts-sync <账号ID> <draftId> --targets id1,id2 [--upload-material] --json
# privateType: 1=仅自己可见，0=取消；--items 与 --items-file 互斥
yongcun accounts mp-published-private <账号ID> --items '[{"appmsgid":123,"itemidx":1,"privateType":1}]' --json
yongcun accounts mp-published-private <账号ID> --items-file ./private.json --json
yongcun accounts mp-images-upload <账号ID> --file /abs/image.jpg --json   # 须绝对路径、同机
# --ids 与 --group-ids 等长对应；须 --confirm
yongcun accounts mp-images-delete <账号ID> --ids 1,2 --group-ids 0,0 --confirm --json
```

### `accounts mp-drafts`（读）

| Flag | 取值 |
|------|------|
| `--q` | 关键词（透传微信草稿搜索） |
| `--content-type` | `article`（默认）\| `note` |
| `--page` / `--page-size` | 分页（pageSize 上限 20） |

### `accounts mp-published`（读）

| Flag | 取值 |
|------|------|
| `--q` | 关键词 |
| `--date-preset` | `today` \| `yesterday` \| `last_7_days` |
| `--from` / `--to` | `YYYY-MM-DD`，须成对；与 `--date-preset` **互斥** |
| `--page` / `--page-size` | 分页（pageSize 上限 20） |

**`scanExhausted`：** 带日期条件时 Bridge **有界跨页扫描**（最多 10 页）。若 `scanExhausted: true`，区间结果**可能不完整**，应缩小日期范围或告知用户。自然日按**永存桌面端本地时区**。

### 写操作参数

| 命令 | Flag | 说明 |
|------|------|------|
| `mp-drafts-delete` | `--confirm` | 必填 |
| `mp-drafts-sync` | `--targets` | 必填；目标账号 ID 逗号分隔 |
| | `--upload-material` | 可选；默认 false |
| `mp-published-private` | `--items` \| `--items-file` | 互斥；元素含 `appmsgid`、`itemidx`、`privateType`（0\|1） |
| `mp-images` | `--group` `--page` `--page-size` | 可选；pageSize 上限 20 |
| `mp-images-upload` | `--file` | 必填；本机**绝对路径** |
| `mp-images-delete` | `--ids` `--group-ids` `--confirm` | 均必填；两列表等长对应 |
