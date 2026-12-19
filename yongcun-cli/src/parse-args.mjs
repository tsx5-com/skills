/**
 * 轻量 argv 解析：支持 `--flag`、`--flag value`、`-h`/`--help`。
 * @param {string[]} argv
 */
export function parseArgs(argv) {
  /** @type {string[]} */
  const positional = []
  /** @type {Record<string, string | boolean>} */
  const flags = {}

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      flags.help = true
      continue
    }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=')
      if (eq !== -1) {
        const key = arg.slice(2, eq)
        flags[key] = arg.slice(eq + 1)
        continue
      }
      const key = arg.slice(2)
      const next = argv[i + 1]
      if (next !== undefined && (!next.startsWith('-') || key === 'input' && next === '-')) {
        flags[key] = next
        i += 1
      } else {
        flags[key] = true
      }
      continue
    }
    positional.push(arg)
  }

  return { positional, flags }
}

/** @param {Record<string, string | boolean>} flags */
export function flagBool(flags, name) {
  return flags[name] === true
}

/** @param {Record<string, string | boolean>} flags */
export function flagString(flags, name) {
  const value = flags[name]
  return typeof value === 'string' ? value : undefined
}

/** @param {Record<string, string | boolean>} flags */
export function flagInt(flags, name) {
  const value = flagString(flags, name)
  if (value === undefined) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

/** @param {unknown} value */
export function paginationQuery(value) {
  return {
    page: flagInt(value.flags, 'page'),
    pageSize: flagInt(value.flags, 'page-size') ?? flagInt(value.flags, 'pageSize')
  }
}
