# 永存 · 存稿、发表和留言

创建、执行、定时、群发和留言须分别符合用户授权。`from-first-drafts` 创建即执行，`comment-tasks create` 默认执行。用户只要求准备时，禁止自动发表、留言、清稿或添加原创声明。检查参数文件中的 `start`、`followUpPublishSchedule` 和 `autoClearAfterSave`。

## 存稿、发表和补留言

复杂存稿配置优先 `--payload-file`（JSON 对齐 create body，可含 `start`；**payload 覆盖同名 CLI flags**）。作者/原创/留言/赞赏/广告等见下方「存稿 create body」，**勿**用顶层 `author`/`isOriginal`。启动后 异步执行，**须轮询 GET** 直至终态。

```bash
# 创建存稿（可选 --start；默认 contentMode=article 图文）
# 贴图模式：--content-mode note（亦接受 sticker 别名）；或 payload 内 "contentMode":"note"
# 一键排版（1.16.0）：--layout-mode standard|thin 存稿成功后后台执行官方一键排版；缺省 keep 保持原排版；贴图强制 keep
# 缺省封面（1.20.0）：--default-cover-image-index 3 未设封面的稿件取正文第 3 张图作封面；缺省 1=首图；文中取不到则不设封面
yongcun draft-tasks create --account <账号ID> --manuscripts m1,m2 [--content-mode article|note] [--layout-mode keep|standard|thin] [--default-cover-image-index <n>] [--payload-file ./draft.json] [--start] --json
yongcun draft-tasks create --account <账号ID> --manuscripts m1 --content-mode note --start --json
# 按篇数拆成多条存稿（1.13.0；create 仍是单任务、不拆分）
# 三选一互斥：--manuscripts-per-tweet | --manuscripts-per-tweet-random | --chunk-sizes；都不传 → 默认固定 min(8, 稿件数)
yongcun draft-tasks create-split --account <账号ID> --manuscripts m1,m2,... \
  [--manuscripts-per-tweet <1-8>] \
  [--manuscripts-per-tweet-random <min-max>] \
  [--chunk-sizes 1,4,5] \
  [--content-mode article|note] [--layout-mode keep|standard|thin] [--default-cover-image-index <n>] [--payload-file ./draft.json] [--start] --json
yongcun draft-tasks start <任务ID> --json
yongcun draft-tasks cancel <任务ID> --json
yongcun draft-tasks delete <任务ID> --confirm --json   # 删除须 --confirm
yongcun draft-tasks get <任务ID> --json                # 轮询 status

# 从已完成存稿创建发表（可选定时 + --start）
yongcun publish-tasks from-batch-draft --tasks d1,d2 \
  [--schedule-date <label> --schedule-hour <h> --schedule-minute <m>] [--no-mass-send-notify] [--comment-entries '<json>'] [--start] --json

# 从远端草稿箱指定草稿创建发表（1.1.0）
# drafts 元素：{ accountId, platformDraftId, draftTitle }；--drafts 与 --drafts-file 互斥
# 默认只建任务；须 --start 才入队执行
yongcun publish-tasks from-drafts --drafts '[{"accountId":"a1","platformDraftId":"d1","draftTitle":"标题"}]' [--no-mass-send-notify] [--comment-entries '<json>'] [--start] --json
yongcun publish-tasks from-drafts --drafts-file ./drafts.json \
  [--schedule-date 今天 --schedule-hour 08 --schedule-minute 00] [--no-mass-send-notify] [--start] --json

# 各账号远端草稿箱「首条」创建发表（1.1.0；创建后自动执行，无 --start / 无 schedule）
# --draft-type: article=图文，sticker=贴图（对齐 UI 今日首条）
yongcun publish-tasks from-first-drafts --accounts a1,a2 --draft-type article [--no-mass-send-notify] [--comment-entries '<json>'] --json

# 发表后留言（1.21.0，三个 create 均支持；不可与定时同传）
# 每条各创建一个留言任务，≤10 条、内容非空且不重复；electEnabled/topEnabled 缺省 false
yongcun publish-tasks from-drafts --drafts '[{"accountId":"a1","platformDraftId":"d1"}]' \
  --comment-entries '[{"content":"本文附有勘误表。"},{"content":"资料链接见文末。","electEnabled":true,"topEnabled":true}]' --start --json

yongcun publish-tasks start <任务ID> --json
yongcun publish-tasks start-batch --ids p1,p2 --json
yongcun publish-tasks start-all-pending --json
yongcun publish-tasks get <任务ID> --json              # 轮询 status

# 已发表补留言（1.23.0；三种 source；默认执行，--no-start 只建）
# comment-entries 规则同 1.21.0；不可留言篇目跳过（skipped），全跳过 → 400
# 与发表 create 的 --comment-entries（1.21.0）不同：本命令对已发表内容补建留言
yongcun comment-tasks create --source publish_tasks --tasks id1,id2 \
  --comment-entries '[{"content":"本文附有勘误表。"},{"content":"资料链接见文末。","electEnabled":true,"topEnabled":true}]' --json
yongcun comment-tasks create --source draft_tasks --tasks id1,id2 \
  --comment-entries '[{"content":"欢迎反馈。"}]' --json
# posts 先 accounts mp-published 再传选中行（须含 msgid/appmsgid/itemidx/title/contentUrl/commentEnabled/isDeleted）
yongcun comment-tasks create --source mp_published --account <账号ID> \
  --posts '[{"msgid":"m1","appmsgid":123,"itemidx":1,"title":"标题","contentUrl":"https://mp.weixin.qq.com/s/xxx","commentEnabled":true,"isDeleted":false}]' \
  --comment-entries '[{"content":"欢迎反馈。"}]' --json
yongcun comment-tasks create --source publish_tasks --tasks id1 --comment-entries '[{"content":"只建任务"}]' --no-start --json
yongcun comment-tasks list [--q <关键词>] [--status <状态>] [--page <n>] [--page-size <n>] --json
yongcun comment-tasks get <留言任务ID> --json              # 轮询 status
```

| 命令 | Flag | 说明 |
|------|------|------|
| `draft-tasks create` | `--account` `--manuscripts` | 必填；稿件 ID 逗号分隔（映射 body `accountId` / `manuscriptIds`） |
| | `--content-mode` | 可选；`article`（默认图文）\| `note`（贴图；亦接受 `sticker`→note） |
| | `--layout-mode` | 可选（1.16.0）；`keep`（默认保持原排版）\| `standard`（官方标准排版）\| `thin`（官方简约排版）；贴图强制 `keep`；排版失败不影响存稿 |
| | `--default-cover-image-index` | 可选（1.20.0）；>= 1 整数，稿件未设封面时取正文第 N 张图作封面（缺省 1=首图）；文中取不到则不设封面 |
| | `--payload-file` | 可选；完整 create body JSON，**覆盖**同名 flags；见下方「存稿 create body」 |
| | `--start` | 可选；`true` 时创建后立即启动 |
| `draft-tasks create-split` | `--account` `--manuscripts` | 必填；同 create。路由 `POST /v1/batch-draft-tasks/create-split` |
| | `--manuscripts-per-tweet` | 可选；固定每条推文篇数 1–8（body `manuscriptsPerTweet`） |
| | `--manuscripts-per-tweet-random` | 可选；`min-max`（如 `1-8`）→ body `randomMin`/`randomMax` |
| | `--chunk-sizes` | 可选；逗号分隔正整数（如 `1,4,5`）→ body `chunkSizes`；总和须等于稿件数 |
| | `--content-mode` `--layout-mode` `--default-cover-image-index` `--payload-file` `--start` | 同 create；切分三 flag **互斥**（CLI/Bridge 双拦）；都不传 → 默认固定 `min(8, 稿件数)` |
| `draft-tasks delete` | `--confirm` | 必填 |
| `from-batch-draft` | `--tasks` | 存稿任务 ID 列表（body：`batchDraftTaskIds`） |
| | `--schedule-date` `--schedule-hour` `--schedule-minute` | 须**三者同时**才定时；映射 `schedule: { dateLabel, hour, minute }`；否则立即模式。**时分写两位**（`08` / `00`，单位数会被自动补零）；`--schedule-date` 只认 `今天` \| `明天` \| `X月X日`（未来 7 天内），且时刻须**至少在 5 分钟之后** |
| | `--start` | 可选；默认只建任务 |
| `from-drafts` | `--drafts` \| `--drafts-file` | 互斥；JSON 数组非空；元素：`{ accountId, platformDraftId, draftTitle }` |
| | schedule 三件套、`--start` | 同 from-batch-draft |
| `from-first-drafts` | `--accounts` `--draft-type` | 必填；`article` \| `sticker`；**自动执行**（无 `--start` / 无 schedule） |
| | `--no-mass-send-notify` | 可选；映射 body `massSendNotify: false`，本次发表不推送订阅通知；不传即默认开启 |
| | `--comment-entries` | 可选（1.21.0，三个 create 均支持）；JSON 数组 `[{content, electEnabled?, topEnabled?}]`，发表成功后每条各创建一个留言任务；≤10 条、内容非空且不重复；`electEnabled`/`topEnabled` 缺省 false；**不可与 schedule 同传**（定时发表不支持发表后留言，CLI/Bridge 双拦） |
| `start-batch` | `--ids` | 发表任务 ID 列表 |
| `comment-tasks create` | `--source` | 必填（1.23.0）；`publish_tasks` \| `draft_tasks` \| `mp_published` |
| | `--comment-entries` | 必填；JSON 数组同 1.21.0（≤10、非空不重复）；每条各建一个留言任务，共享同一批篇目 |
| | `--tasks` | `publish_tasks` / `draft_tasks` 必填；逗号分隔任务 ID（映射 `publishTaskIds` / `batchDraftTaskIds`） |
| | `--account` `--posts` | `mp_published` 必填；`--posts` 为非空 JSON 数组（先 `accounts mp-published` 再传选中行） |
| | `--no-start` | 可选；默认执行，传则只建任务（body `start: false`） |
| `comment-tasks list` | `--q` `--status` `--page` `--page-size` | 可选筛选/分页 |
| `comment-tasks get` | 位置参数 `<id>` | 留言任务详情；创建后轮询进度 |

### 存稿 create body（`--payload-file` / MCP `yongcun_create_batch_draft_task`）

Bridge **严格拒绝未知顶层键**（`VALIDATION_ERROR: 未知字段：...`）。允许字段仅下表；**禁止**顶层 `author` / `copyrightType` / `copyright_type` / `isOriginal` / `is_original` / `manualAuthor`（作者与原创必须放在 `originalityConfig` 内）。

| 字段 | 类型 | 省略时默认 | 说明 |
|------|------|------------|------|
| `accountId` | string | —（必填） | 目标账号 ID |
| `manuscriptIds` | string[] | —（必填，非空） | 稿件 ID |
| `contentMode` | `article` \| `note` | `article` | 图文 / 贴图 |
| `mergeMode` | `merge` \| `separate` | 按稿件数与 contentMode 推导 | 合并成一条推文 / 各篇分开；贴图强制 separate |
| `uploadMode` | `cdn` \| `material` | 图文默认 `cdn`；贴图强制 `material` | 图片上传通道 |
| `layoutMode` | `keep` \| `standard` \| `thin` | `keep` | 存稿成功后后台一键排版的样式（1.16.0，与 UI 存稿弹窗「一键排版」同链路）；贴图强制 `keep`；排版失败不影响存稿结果 |
| `defaultCoverImageIndex` | number ≥ 1 | `1` | 缺省封面取正文第几张图（1.20.0，与 UI 存稿弹窗「缺省封面」同链路）；稿件未单独设封面时生效，文中取不到则不设封面；已单独设封面的稿件不受影响 |
| `manuscriptsPerTweet` | number 1–8 | merge 时≈稿件数，separate 时为 1 | 单任务内「一篇推文几篇稿」；**create 不会据此拆成多条任务**（要拆用 create-split） |
| `imageDedupEnabled` | boolean | `false` | 图片去重 |
| `noteEmptyTitleEnabled` | boolean | `false` | 贴图允许空标题 |
| `autoClearAfterSave` | boolean | `false` | 存稿成功后从本地稿库清稿 |
| `commentConfig` | object | 见下（默认开留言） | 留言 |
| `originalityConfig` | object | **未声明原创**（与 UI 默认常不同） | 原创声明 + 作者 |
| `rewardConfig` | object | `{ enabled: false }` | 赞赏；图文须已声明原创才生效，贴图可直接开 |
| `claimSourceConfig` | object | `{ claimSourceType: 0 }` | 创作来源声明 |
| `adConfig` | object | 见下 | 文中/留言区/关键词广告 |
| `followUpPublishSchedule` | `{ dateLabel, hour, minute }` \| `null` | `null` | 存稿完成后跟进定时发表（与 UI 一致）；取值约束同上方 schedule 三件套 |
| `start` | boolean | `false` | 仅 create 请求；创建后立即启动 |

### 存稿 create-split（1.13.0；`yongcun_create_split_batch_draft_tasks`）

路由：`POST /v1/batch-draft-tasks/create-split`。其余配置字段与上方「存稿 create body」相同（`originalityConfig` 等），另加切分三选一：

| 切分方式 | body 字段 | CLI flag | 说明 |
|----------|-----------|----------|------|
| 固定 | `manuscriptsPerTweet` | `--manuscripts-per-tweet` | 整数 1～`min(8, 稿件数)` |
| 随机 | `randomMin` + `randomMax` | `--manuscripts-per-tweet-random min-max` | 与桌面合并存稿弹窗同一算法；末条在剩余篇数 `≤ max` 时可少于 min |
| 锁定 | `chunkSizes` | `--chunk-sizes` | 正整数数组，总和必须等于稿件数 |

- **三选一互斥**：同时指定两种及以上 → `400 VALIDATION_ERROR`
- **都不传**：默认固定 `manuscriptsPerTweet = min(8, 稿件数)`
- **贴图**（`contentMode: note`）：强制每条 1 篇；随机、非全 1 的 `chunkSizes`、或固定 >1 → 校验失败
- **响应**：`{ created: AgentBatchDraftTaskDto[], chunkSizes: number[] }`
- **mergeMode**：create-split 下每条任务的 `mergeMode` 由 planner 按该 chunk 推导（与桌面一致）；**不要**依赖顶层 `mergeMode` 控制拆分
- **单任务入口**：`draft-tasks create` / `yongcun_create_batch_draft_task` 仍创建**单条**任务，**不会**按 `manuscriptsPerTweet` 拆推文

**`originalityConfig`（作者 / 原创）：**

| 字段 | 类型 | 说明 |
|------|------|------|
| `declareOriginal` | boolean | `true`=声明原创 |
| `useAccountName` | boolean | `true`=作者用账号名；`false`=用 `manualAuthor` |
| `manualAuthor` | string | 手动作者，最多 **8** 字（多余截断） |
| `allowFastReprint` | boolean | 允许快速转载（仅声明原创时有意义） |

**`claimSourceConfig`：** `claimSourceType` 为 `0`–`6`：`0` 无需声明；`1` 内容由AI生成；`2` 素材来源官方媒体/网络新闻；`3` 内容剧情演绎，仅供娱乐；`4` 个人观点，仅供参考；`5` 健康医疗分享，仅供参考；`6` 投资观点，仅供参考。

**`commentConfig`：**

| 字段 | 说明 |
|------|------|
| `needOpenComment` | 是否开留言（默认 `true`） |
| `onlyFansCanComment` / `onlyFansDaysCanComment` | 受众：二者不可同时为 `true`；均为 `false`=所有人 |
| `autoElectComment` | 留言自动精选公开 |

**`rewardConfig`：** `{ enabled: boolean }`。

**`adConfig`：**

| 字段 | 说明 |
|------|------|
| `insertAdMode` | `0`=不插文中广告；`2`=智能插入 |
| `openCommentAd` / `openKeywordAd` | 留言区 / 关键词广告（默认多为 `true`） |
| `categoriesList` | 文中广告类目 ID 字符串数组（`insertAdMode=2` 时有效；非法 ID 会被滤掉） |

payload 示例（声明原创 + 手动作者 + 创作来源）：

```json
{
  "accountId": "acc_xxx",
  "manuscriptIds": ["ms_1", "ms_2"],
  "contentMode": "article",
  "originalityConfig": {
    "declareOriginal": true,
    "useAccountName": false,
    "manualAuthor": "张三",
    "allowFastReprint": true
  },
  "claimSourceConfig": { "claimSourceType": 0 },
  "commentConfig": {
    "needOpenComment": true,
    "onlyFansCanComment": false,
    "onlyFansDaysCanComment": false,
    "autoElectComment": false
  },
  "rewardConfig": { "enabled": false },
  "start": true
}
```

```bash
yongcun draft-tasks create --payload-file /abs/draft.json --json
# 或与 flags 混用（payload 覆盖同名键）：
yongcun draft-tasks create --account acc_xxx --manuscripts ms_1 --payload-file /abs/draft.json --start --json
```

员工仅可操作**可见账号**下任务；不可见 → `404 NOT_FOUND`。账号离线/非公众号不可存稿 → `503 ACCOUNT_NOT_READY`。
