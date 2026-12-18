import { request } from '../client.mjs'
import { loadConfig } from '../config.mjs'
import { printJson, printKeyValue } from '../format.mjs'
import { flagBool } from '../parse-args.mjs'

const POLL_INTERVAL_MS = 1000
const POLL_TIMEOUT_MS = 120_000

/**
 * @param {import('../client.mjs').YongcunConfig} config
 * @param {string} jobId
 * @param {{ timeoutMs?: number, intervalMs?: number }} [options]
 */
export async function pollJobUntilDone(config, jobId, options = {}) {
  const timeoutMs = options.timeoutMs ?? POLL_TIMEOUT_MS
  const intervalMs = options.intervalMs ?? POLL_INTERVAL_MS
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    const job = /** @type {{ status?: string }} */ (
      await request(config, `/v1/jobs/${encodeURIComponent(jobId)}`)
    )
    const status = job?.status
    if (status === 'completed' || status === 'failed') {
      return job
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }

  throw new Error(`任务 ${jobId} 轮询超时（${timeoutMs / 1000}s）`)
}

/**
 * @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx
 */
export async function runJobs(ctx) {
  const sub = ctx.positional[0]
  if (sub === 'get') {
    await getJob(ctx)
    return
  }
  throw new Error('用法: yongcun jobs get <jobId>')
}

/** @param {{ positional: string[], flags: Record<string, string | boolean> }} ctx */
async function getJob(ctx) {
  const jobId = ctx.positional[1]
  if (!jobId) {
    throw new Error('用法: yongcun jobs get <jobId> [--json]')
  }

  const config = await loadConfig()
  const data = await request(config, `/v1/jobs/${encodeURIComponent(jobId)}`)

  if (flagBool(ctx.flags, 'json')) {
    printJson(data)
    return
  }

  printKeyValue(/** @type {Record<string, unknown>} */ (data))
}
