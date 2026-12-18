# 永存 · 稿件与排版

导入前核对分类和来源，先确认保存位置、删除范围或批量修改的稿件清单。不要擅自移除图片元数据。

## 稿件导入（0.7.0）

路径须为**本机绝对路径**（如 `/Users/me/article.zip`）；永存与 Agent 同机，Bridge 直接读盘。**不支持飞书**。

```bash
# --paths：逗号分隔绝对路径（docx/html/md/txt/zip 等）
# --category：可选，已存在分类 ID（categories list）
# --strip-duplicate-title：可选，剔除与标题重复的正文首行
# --strip-image-metadata：可选（1.9.0），剔除正文图片的 AI 元信息（EXIF / XMP / IPTC / C2PA）
# --html-title-source：可选（1.22.0），HTML 标题来源 fileName|titleOrH1（默认 fileName）
# md 可带 YAML front-matter：title / summary（可选）
yongcun manuscripts import-paths --paths /abs/a.docx,/abs/b.zip [--category <id>] [--strip-duplicate-title] [--strip-image-metadata] [--html-title-source fileName|titleOrH1] --json

# --urls：逗号分隔公众号文章链接（自动带入摘要；不自动填原文链接）
yongcun manuscripts import-links --urls https://mp.weixin.qq.com/s/xxx,https://mp.weixin.qq.com/s/yyy [--category <id>] --json
```

同步返回 `{ imported, errors }`；部分失败仍 exit 0。不做分类 CRUD。md front-matter 可带 `title` / `summary`。

| Flag | 说明 |
|------|------|
| `--paths` / `--urls` | 必填（二选一命令）；逗号分隔 |
| `--category` | 可选分类 ID |
| `--strip-duplicate-title` | 仅 import-paths；剔除与标题重复的正文首行 |
| `--strip-image-metadata` | import-paths（1.9.0；set-cover 另见下节）；按容器结构删图片 EXIF / XMP / IPTC / C2PA，压缩数据不重编码；JPEG 保留显示方向 |
| `--html-title-source` | import-paths（1.22.0）；`fileName`（默认，取文件名）或 `titleOrH1`（优先 `<title>` 再 h1，皆无则文件名） |

## 删除本地稿件（1.12.0）

删除永存本地稿件库中的稿件（路径导入、链接导入都算），并删除对应素材目录。须 `--confirm`。单篇用位置参数，多篇用 `--ids`（二者互斥）。与桌面端一致：未完成存稿任务里的对应明细会标为「稿件已删除」。单篇不存在返回 `404`；批量返回 `{ deleted, missing }`。

```bash
yongcun manuscripts delete <稿件ID> --confirm --json
yongcun manuscripts delete --ids m1,m2 --confirm --json
```

## 单篇稿件设封面（0.9.0；正文图片 1.10.0）

`--file` / `--url` / `--body-image` / `--clear` **四选一互斥**；`--file` 须绝对路径且同机可读。成功 `{ coverUrl: string | null }`（clear 时为 `null`）。无批量 API，循环调用即可。

`--body-image <n>`（1.10.0）取正文第 n 张图片（1 起），序号以 `body-images` 输出为准：返回 `{ images: [{ index, kind, src }] }`，`kind` 为 `local`（稿件本地素材，会复制为封面）或 `url`（网络图片，直接作封面 URL）。正文没有图片或 n 越界时返回 `400`。`--strip-image-metadata`（1.10.0）对 `--file` / 本地素材类 `--body-image` 生效，剔除封面图片的 EXIF / XMP / IPTC / C2PA。

```bash
yongcun manuscripts set-cover <稿件ID> --file /abs/cover.jpg --json
yongcun manuscripts set-cover <稿件ID> --url https://example.com/cover.png --json
yongcun manuscripts body-images <稿件ID> --json
yongcun manuscripts set-cover <稿件ID> --body-image 2 --json
yongcun manuscripts set-cover <稿件ID> --clear --json
```

## 单篇稿件设原文链接（1.2.0）

`--url` / `--clear` **二选一互斥**。成功 `{ sourceUrl: string | null }`。无批量 API；链接导入不自动写入。

```bash
yongcun manuscripts set-source-url <稿件ID> --url https://example.com/article --json
yongcun manuscripts set-source-url <稿件ID> --clear --json
yongcun manuscripts list --source-url unset --json
```

## 单篇稿件设摘要（1.7.0）

`--text` / `--clear` **二选一互斥**。成功 `{ summary: string | null }`。摘要最长约 120 字。链接导入自动带入摘要；md front-matter 可带 `title` / `summary`。无批量 API。

```bash
yongcun manuscripts set-summary <稿件ID> --text 短摘要 --json
yongcun manuscripts set-summary <稿件ID> --clear --json
yongcun manuscripts list --summary unset --json
```

## 稿件正文样式 / 排版（1.8.0）

对应桌面端「内容预览」里的排版工具条与稿件列表的「设置样式」批量弹窗。`typography` 读当前排版；`set-typography` 写，单篇用位置参数、批量用 `--ids`（最多 **200** 篇）。

**未指定的字段保留各稿件正文现值**，只改字号就只传 `--font-size`；要复刻 UI 批量弹窗的「整套重设」，把七项全部显式传上。取值须为下拉档位之一，否则 `400 VALIDATION_ERROR`（档位外的值写进正文后也会在下次读取时被吸附掉）。**已启用排版主题的稿件不能改手动样式**（`400`，两者互斥；先 `set-theme --clear`）。

| 字段 | CLI flag | body 字段 | 可选值（首项为默认） |
|------|----------|-----------|----------------------|
| 字号 | `--font-size` | `fontSizePx` | 17 / 12 / 14 / 15 / 16 / 18 / 20 / 24 |
| 行间距 | `--line-height` | `lineHeight` | 1.6 / 1 / 1.5 / 1.75 / 2 / 3 / 4 / 5 |
| 字间距 | `--letter-spacing` | `letterSpacingPx` | 0 / 0.5 / 1 / 2 |
| 对齐 | `--align` | `textAlign` | left / center / right / justify |
| 首行缩进 | `--indent` | `indentPx` | 0 / 8 / 16 / 24 / 32 / 40 / 48 |
| 段前距 | `--margin-top` | `marginTopPx` | 同上 |
| 段后距 | `--margin-bottom` | `marginBottomPx` | 同上 |

成功返回 `{ updated: [{ id, typography, contentWordCount }], errors: [{ id, message }] }`。**逐篇累计**：某篇正文为空（`暂无正文内容`）或稿件不存在只进 `errors`，其余照常写入，**别只看 HTTP 200 就当全成功**。

```bash
yongcun manuscripts typography <稿件ID> --json
yongcun manuscripts set-typography <稿件ID> --font-size 18 --json
yongcun manuscripts set-typography --ids m1,m2,m3 --font-size 18 --line-height 1.75 --align justify --json
yongcun manuscripts set-typography --ids m1,m2 --payload-file ./typography.json --json
```

`--payload-file` 就是 `typography` 对象本身：

```json
{
  "fontSizePx": 18,
  "lineHeight": 1.75,
  "letterSpacingPx": 1,
  "textAlign": "justify",
  "indentPx": 16,
  "marginTopPx": 8,
  "marginBottomPx": 8
}
```

## 稿件排版主题（1.15.0）

`themeId` 取自白名单（`classic-*` / `elegant-*` / `concise-*` 共 **30** 个，用 `themes` 取；每项含 `id` / `title` / `themeColor`）。**未知 id 返回 `400`，不会静默清空**；清除须显式 `--clear`（批量 body 为 `themeId: null`）。**设主题后存稿/发表自动按主题渲染**，无需额外操作。`manuscripts list` 新增「主题」列，`list` / `get` 响应含 `themeId`（`null` = 未启用）。

**主题与手动样式互斥**：已设主题的稿件再 `set-typography` 会失败（`该稿件已启用排版主题…`），须先 `set-theme --clear` 再设手动样式。批量上限 **200** 篇。

```bash
yongcun manuscripts themes --json
yongcun manuscripts set-theme <稿件ID> --theme elegant-classic-blue --json
yongcun manuscripts set-theme --ids m1,m2 --theme classic-classic-blue --json
yongcun manuscripts set-theme --ids m1,m2 --clear --json
yongcun manuscripts import-paths --paths /abs/a.html --theme concise-emerald-green --json
```

批量返回 `{ updated: [{ id, themeId }], errors: [{ id, message }] }`，**逐篇累计**，务必检查 `errors`。

## 单篇稿件插入配图（1.3.0，自定义段后 1.17.0，依次散开 1.18.0）

向**正文**插入图片（非封面）。`position`：`article_start`（全部文首）/ `article_end`（全部文末）/ `before_paragraph`（依次段前）/ `after_paragraph`（依次段尾）/ `custom_after_paragraph`（自定义段后，**1.17.0** 起）。custom 时：`--paragraph-index <n>` 必填（插在第 n 段之后，n 超出实际段落数时落到文末）；缺省多张图**全部**插在第 n 段后，`--paragraph-sequential`（**1.18.0**）改为**依次**插到第 n、n+1、n+2…段后（逐张越界各自落到文末）。`--files` / `--urls` / `--payload-file` **三选一**；本地路径须绝对路径且同机可读。成功 `{ contentWordCount: number }`。无批量 API，多篇循环调用。

```bash
yongcun manuscripts insert-images <稿件ID> --position article_start --files /abs/a.jpg,/abs/b.png --json
yongcun manuscripts insert-images <稿件ID> --position before_paragraph --urls https://example.com/a.jpg --json
yongcun manuscripts insert-images <稿件ID> --position custom_after_paragraph --paragraph-index 3 --urls https://example.com/a.jpg --json
yongcun manuscripts insert-images <稿件ID> --position custom_after_paragraph --paragraph-index 3 --paragraph-sequential --urls https://example.com/a.jpg,https://example.com/b.jpg --json
yongcun manuscripts insert-images <稿件ID> --payload-file ./insert-images.json --json
```

`--payload-file` 示例（依次散开）：

```json
{
  "position": "custom_after_paragraph",
  "paragraphIndex": 3,
  "paragraphSequential": true,
  "images": [
    { "source": "local", "filePath": "/abs/a.jpg" },
    { "source": "url", "url": "https://example.com/b.png" }
  ]
}
```
