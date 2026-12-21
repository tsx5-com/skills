import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const win = process.platform === 'win32'
const mcp = process.argv[2] === '--mcp'
const binary = mcp ? 'yongcun-mcp' : 'yongcun'
const script = `yongcun-${mcp ? 'mcp' : 'cli'}/src/index.mjs`
const argv = process.argv.slice(mcp ? 3 : 2)
const home = homedir()

function inside(base, path) {
  const rel = relative(base, path)
  return rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel)
}

function findPackage(root, node = process.execPath) {
  try {
    const file = realpathSync(join(root, script))
    if (!inside(realpathSync(root), file) || !statSync(file).isFile() || !statSync(node).isFile()) return
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    if (pkg.name !== '@yongcun/agent' || pkg.bin?.[binary] !== script) return
    return { file, node }
  } catch { /* Not an installed Yongcun bundle. */ }
}

function fromWorkBuddy() {
  const dir = join(home, '.workbuddy/binaries/node/platforms', process.platform + '-' + process.arch, 'versions')
  let dirs
  try { dirs = readdirSync(dir, { withFileTypes: true }) } catch { return }
  // WorkBuddy keeps installations per runtime. Use the newest complete pair, not just the newest node.
  const versions = dirs.filter(d => d.isDirectory() && /^\d+\.\d+\.\d+(?:-\d+)?$/.test(d.name) && parseInt(d.name, 10) >= 18)
    .sort((a, b) => b.name.localeCompare(a.name, 'en', { numeric: true }))
  for (const version of versions) {
    const prefix = join(dir, version.name)
    const nodes = win ? ['node.exe', 'bin/node.exe'] : ['bin/node']
    for (const rel of nodes) {
      for (const modules of win ? ['node_modules', 'lib/node_modules'] : ['lib/node_modules']) {
        const found = findPackage(join(prefix, modules, '@yongcun/agent'), join(prefix, rel))
        if (found) return found
      }
    }
  }
}

function fromNpm() {
  const dirs = new Set([dirname(process.execPath)])
  if (win && process.env.APPDATA) dirs.add(join(process.env.APPDATA, 'npm'))
  if (!win) dirs.add('/opt/homebrew/bin').add('/usr/local/bin').add('/usr/bin').add(join(home, '.npm-global/bin'))
  const cwd = realpathSync(process.cwd())
  const user = realpathSync(home)
  for (const dir of new Set([...dirs, ...(process.env.PATH || '').split(delimiter)])) {
    // Do not execute PATH wrappers or load a local project's node_modules.
    if (!isAbsolute(dir) || /^[/\\]{2}/.test(dir) || /(?:^|[/\\])(?:\.\.?|node_modules)(?:[/\\]|$)/i.test(dir)) continue
    if (!win && !dir.endsWith('/bin')) continue
    const prefix = win ? dir : dirname(dir)
    const root = join(prefix, win ? 'node_modules' : 'lib/node_modules', '@yongcun/agent')
    try {
      const target = realpathSync(root)
      if (!dirs.has(dir) && (!inside(user, target) || inside(cwd, target))) continue
      if (!inside(realpathSync(prefix), target)) continue
      const stat = statSync(target)
      if (!win && ((stat.mode & 0o022) || ![0, process.getuid()].includes(stat.uid))) continue
      const pkg = findPackage(root)
      if (pkg) return pkg
    } catch { /* Not a global installation. */ }
  }
}

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const match = findPackage(source) || fromWorkBuddy() || fromNpm()
if (!match) {
  console.error('未找到永存 CLI / MCP。请安装官方 @yongcun/agent 工具包后重试，无需重新填写密钥。')
  process.exit(127)
}
if (realpathSync(process.execPath) === realpathSync(match.node)) {
  if (parseInt(process.versions.node, 10) < 18) {
    console.error('请使用 Node.js 18 或更高版本。')
    process.exit(127)
  }
  process.argv = [process.execPath, match.file, ...argv]
  await import(pathToFileURL(match.file))
} else {
  const result = spawnSync(match.node, [match.file, ...argv], { stdio: 'inherit', windowsHide: true })
  if (result.error) console.error('无法启动 WorkBuddy 的 Node.js，请检查安装。')
  process.exitCode = result.status ?? 1
}
