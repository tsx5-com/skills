#!/usr/bin/env node

import { runWorkflow } from './commands/agent.mjs'
import { readFileSync } from 'node:fs'
import { YongcunCliError } from './client.mjs'
import { runAccounts } from './commands/accounts.mjs'
import { runAuthSetKey, runAuthStatus } from './commands/auth.mjs'
import { runCategories } from './commands/categories.mjs'
import { runDraftTasks } from './commands/draft-tasks.mjs'
import { runEmployees } from './commands/employees.mjs'
import { runGroups } from './commands/groups.mjs'
import { runIpProxies } from './commands/ip-proxies.mjs'
import { runJobs } from './commands/jobs.mjs'
import { runManuscripts } from './commands/manuscripts.mjs'
import { runProxy } from './commands/proxy.mjs'
import { runCommentTasks } from './commands/comment-tasks.mjs'
import { runPublishTasks } from './commands/publish-tasks.mjs'
import { runTags } from './commands/tags.mjs'
import { EXIT_BUSINESS } from './exit-codes.mjs'
import { parseArgs } from './parse-args.mjs'

const USAGE = `永存 Agent Bridge CLI

用法:
  yongcun agent list
  yongcun agent capabilities
  yongcun agent rewrite_text --input -  （从标准输入读取 JSON，默认仅预览正文降 AI）
  yongcun agent <工具名> [--input <JSON 或 ->] [--json] [--help]
  yongcun auth set-key [--base-url <url>]  （旧版手动配置，新版请在永存内点击「授权本机助手」）
  yongcun auth status [--json]
  yongcun accounts list [--json] [--group <ids>] [--tag <ids>] [--q <text>] [--type <type>] [--quick-filter <filter>] [--remark <values>] [--page <n>] [--page-size <n>]
  yongcun accounts get <id> [--json]
  yongcun accounts cookie <id> [--format header|json] [--json]（须 cookieExport 权限；--format json 输出比特浏览器可导入的 JSON 数组）
  yongcun accounts import-cookie --cookie-file <path> | --cookie '<raw>' --confirm-type self|written_auth [--group <groupId|ungrouped>] [--owner <text>] [--mode direct|managed|custom] [--ip-proxy-id <id>] [--payload-file <json>] [--json]
  yongcun accounts patch <id> [--owner <text>] [--remark1 <text>] [--remark2 <text>] [--json]
  yongcun accounts move-group <id> --group <groupId|ungrouped> [--json]
  yongcun accounts set-tags <id> --tags <id1,id2,...> [--json]
  yongcun accounts bind-proxy --accounts <id1,id2,...> --mode direct|managed|custom [--ip-proxy-id <id>] [--identity-reuse] [--payload-file <json>] [--json]
  yongcun accounts proxy-detect <accountId> [--json]
  yongcun accounts proxy-detect-batch --accounts <id1,id2,...> [--poll] [--json]
  yongcun accounts refresh <id> [--force|--no-force] [--json]
  yongcun accounts refresh-metrics <id> [--force|--no-force] [--json]
  yongcun accounts refresh-metrics-batch [--accounts <id1,id2,...>] [--force|--no-force] [--poll] [--json]
  yongcun accounts detect <id> [--force|--no-force] [--json]
  yongcun accounts detect-batch [--accounts <id1,id2,...>] [--force|--no-force] [--poll] [--json]
  yongcun accounts mass-send-protect-detect <accountId> [--json]
  yongcun accounts mass-send-protect-detect-batch --accounts <id1,id2,...> [--poll] [--json]
  yongcun accounts refresh-unread <id> [--force|--no-force] [--json]
  yongcun accounts refresh-unread-batch [--accounts <id1,id2,...>] [--force|--no-force] [--poll] [--json]
  yongcun accounts mp-drafts <accountId> [--q <text>] [--content-type article|note] [--page <n>] [--page-size <n>] [--json]
  yongcun accounts mp-published <accountId> [--q <text>] [--date-preset today|yesterday|last_7_days] [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--page <n>] [--page-size <n>] [--json]
  yongcun accounts mp-drafts-delete <accountId> <draftId> --confirm [--json]
  yongcun accounts mp-drafts-sync <accountId> <draftId> --targets <id1,id2> [--upload-material] [--json]
  yongcun accounts mp-published-private <accountId> --items-file <json> | --items '<json>' [--json]
  yongcun accounts mp-images <accountId> [--page <n>] [--page-size <n>] [--group <id>] [--json]
  yongcun accounts mp-images-upload <accountId> --file <abs-path> [--json]
  yongcun accounts mp-images-delete <accountId> --ids <n1,n2> --group-ids <g1,g2> --confirm [--json]
  yongcun manuscripts list [--json] [--category <id>] [--q <text>] [--assigned <code>] [--saved <code>] [--cover <code>] [--source-url <code>] [--summary <code>] [--page <n>] [--page-size <n>]
  yongcun manuscripts get <id> [--json] [--include content]
  yongcun manuscripts import-paths --paths <p1,p2,...> [--category <id>] [--theme <themeId>] [--strip-duplicate-title] [--strip-image-metadata] [--html-title-source fileName|titleOrH1] [--json]
  yongcun manuscripts import-links --urls <u1,u2,...> [--category <id>] [--theme <themeId>] [--json]
  yongcun manuscripts body-images <id> [--json]
  yongcun manuscripts set-cover <id> (--file <abs-path>|--url <http(s)-url>|--body-image <n>|--clear) [--strip-image-metadata] [--json]
  yongcun manuscripts set-source-url <id> (--url <http(s)-url>|--clear) [--json]
  yongcun manuscripts set-summary <id> (--text <摘要>|--clear) [--json]
  yongcun manuscripts insert-images <id> [--position article_start|article_end|before_paragraph|after_paragraph|custom_after_paragraph] [--paragraph-index <n>] [--paragraph-sequential] (--files <p1,p2,...>|--urls <u1,u2,...>|--payload-file <json>) [--json]
  yongcun manuscripts typography <id> [--json]
  yongcun manuscripts set-typography (<id>|--ids <id1,id2,...>) [--font-size <n>] [--line-height <n>] [--letter-spacing <n>] [--align left|center|right|justify] [--indent <px>] [--margin-top <px>] [--margin-bottom <px>] [--payload-file <json>] [--json]
  yongcun manuscripts themes [--json]
  yongcun manuscripts set-theme (<id>|--ids <id1,id2,...>) (--theme <themeId>|--clear) [--json]
  yongcun manuscripts delete (<id>|--ids <id1,id2,...>) --confirm [--json]
  yongcun draft-tasks list [--json] [--q <text>] [--status <status>] [--content-type <type>] [--completed <code>] [--publish <code>] [--page <n>] [--page-size <n>]
  yongcun draft-tasks get <id> [--json]
  yongcun draft-tasks create --account <id> --manuscripts <id1,id2,...> [--content-mode article|note] [--layout-mode keep|standard|thin] [--default-cover-image-index <n>] [--payload-file <json>] [--start] [--json]
  yongcun draft-tasks create-split --account <id> --manuscripts <id1,id2,...> [--manuscripts-per-tweet <n>] [--manuscripts-per-tweet-random <min-max>] [--chunk-sizes <n1,n2,...>] [--content-mode article|note] [--layout-mode keep|standard|thin] [--default-cover-image-index <n>] [--payload-file <json>] [--start] [--json]
  yongcun draft-tasks start <id> [--json]
  yongcun draft-tasks cancel <id> [--json]
  yongcun draft-tasks delete <id> --confirm [--json]
  yongcun publish-tasks list [--json] [--q <text>] [--status <status>] [--page <n>] [--page-size <n>]
  yongcun publish-tasks get <id> [--json]
  yongcun publish-tasks from-batch-draft --tasks <id1,id2,...> [--schedule-date <label> --schedule-hour <h> --schedule-minute <m>] [--no-mass-send-notify] [--comment-entries '<json>'] [--start] [--json]
  yongcun publish-tasks from-drafts --drafts '<json>' | --drafts-file <path> [--schedule-date <label> --schedule-hour <h> --schedule-minute <m>] [--no-mass-send-notify] [--comment-entries '<json>'] [--start] [--json]
  yongcun publish-tasks from-first-drafts --accounts <id1,id2,...> --draft-type article|sticker [--no-mass-send-notify] [--comment-entries '<json>'] [--json]
  yongcun publish-tasks start <id> [--json]
  yongcun publish-tasks start-batch --ids <id1,id2,...> [--json]
  yongcun publish-tasks start-all-pending [--json]
  yongcun comment-tasks list [--json] [--q <text>] [--status <status>] [--page <n>] [--page-size <n>]
  yongcun comment-tasks get <id> [--json]
  yongcun comment-tasks create --source publish_tasks|draft_tasks|mp_published --comment-entries '<json>' (--tasks <id1,id2,...> | --account <id> --posts '<json>') [--no-start] [--json]
  yongcun groups list [--json] [--q <text>] [--page <n>] [--page-size <n>]
  yongcun groups get <id> [--json]
  yongcun groups create --name <name> [--description <text>] [--color <color>] [--sort <n>] [--json]
  yongcun groups update <id> [--name <name>] [--description <text>] [--color <color>] [--sort <n>] [--json]
  yongcun groups delete <id> --confirm [--json]
  yongcun tags list [--json] [--q <text>] [--page <n>] [--page-size <n>]
  yongcun tags get <id> [--json]
  yongcun tags create --name <name> [--color <color>] [--sort <n>] [--json]
  yongcun tags update <id> [--name <name>] [--color <color>] [--sort <n>] [--json]
  yongcun tags delete <id> --confirm [--json]
  yongcun ip-proxies list [--json] [--q <text>] [--status <status>] [--group <ids>] [--page <n>] [--page-size <n>]
  yongcun ip-proxies get <id> [--json]
  yongcun ip-proxies create --host <host> --port <n> --type socks5|https|http [--label <text>] [--region <text>] [--username <u>] [--password <p>] [--group <id>] [--json]
  yongcun ip-proxies update <id> [--host <host>] [--port <n>] [--type ...] [--label <text>] ... [--json]
  yongcun ip-proxies delete <id> --confirm [--json]
  yongcun ip-proxies batch-create --file <json> [--json]
  yongcun ip-proxies move-group --ids <id1,id2,...> --group <groupId|ungrouped> [--json]
  yongcun ip-proxies test <id> [--json]
  yongcun ip-proxies import --file <xlsx> [--group <id>] [--json]
  yongcun proxy test --host <host> --port <n> --type socks5|https|http [--username <u>] [--password <p>] [--json]
  yongcun jobs get <jobId> [--json]
  yongcun categories list [--json] [--q <text>] [--page <n>] [--page-size <n>]
  yongcun categories get <id> [--json]
  yongcun employees list [--json] [--q <text>] [--page <n>] [--page-size <n>]
  yongcun employees get <id> [--json]

退出码: 0 成功 | 1 业务/参数 | 2 鉴权 | 3 连接失败

安装: npm install -g https://codeload.github.com/tsx5-com/skills/tar.gz/refs/heads/main
文档: https://github.com/tsx5-com/skills
`

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
async function dispatch(ctx) {
  const [domain, action] = ctx.positional

  if (ctx.flags.version === true) {
    console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version)
    return
  }

  if (domain === 'agent') return runWorkflow(ctx)

  if (!domain || ctx.flags.help === true) {
    process.stdout.write(USAGE)
    return
  }

  if (domain === 'auth') {
    if (action === 'set-key') {
      await runAuthSetKey(ctx)
      return
    }
    if (action === 'status') {
      await runAuthStatus(ctx)
      return
    }
    throw new Error('用法: yongcun auth set-key|status')
  }

  if (domain === 'accounts') {
    await runAccounts({ positional: ctx.positional.slice(1), flags: ctx.flags })
    return
  }

  if (domain === 'manuscripts') {
    await runManuscripts({ positional: ctx.positional.slice(1), flags: ctx.flags })
    return
  }

  if (domain === 'draft-tasks') {
    await runDraftTasks({ positional: ctx.positional.slice(1), flags: ctx.flags })
    return
  }

  if (domain === 'publish-tasks') {
    await runPublishTasks({ positional: ctx.positional.slice(1), flags: ctx.flags })
    return
  }

  if (domain === 'comment-tasks') {
    await runCommentTasks({ positional: ctx.positional.slice(1), flags: ctx.flags })
    return
  }

  if (domain === 'groups') {
    await runGroups({ positional: ctx.positional.slice(1), flags: ctx.flags })
    return
  }

  if (domain === 'tags') {
    await runTags({ positional: ctx.positional.slice(1), flags: ctx.flags })
    return
  }

  if (domain === 'ip-proxies') {
    await runIpProxies({ positional: ctx.positional.slice(1), flags: ctx.flags })
    return
  }

  if (domain === 'proxy') {
    await runProxy({ positional: ctx.positional.slice(1), flags: ctx.flags })
    return
  }

  if (domain === 'jobs') {
    await runJobs({ positional: ctx.positional.slice(1), flags: ctx.flags })
    return
  }

  if (domain === 'categories') {
    await runCategories({ positional: ctx.positional.slice(1), flags: ctx.flags })
    return
  }

  if (domain === 'employees') {
    await runEmployees({ positional: ctx.positional.slice(1), flags: ctx.flags })
    return
  }

  process.stderr.write(`未知命令: ${domain}\n\n`)
  process.stdout.write(USAGE)
  process.exit(EXIT_BUSINESS)
}

async function main() {
  const ctx = parseArgs(process.argv.slice(2))
  try {
    await dispatch(ctx)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    process.stderr.write(`错误: ${message}\n`)
    const exitCode =
      error instanceof YongcunCliError && typeof error.exitCode === 'number'
        ? error.exitCode
        : EXIT_BUSINESS
    process.exit(exitCode)
  }
}

await main()
