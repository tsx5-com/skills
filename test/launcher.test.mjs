import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cp, copyFile, link, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const win = process.platform === 'win32'
const root = fileURLToPath(new URL('../', import.meta.url))
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const runtime = win ? 'node.exe' : 'bin/node'
const modules = win ? 'node_modules' : 'lib/node_modules'
const launch = win ? 'yongcun.cmd' : 'yongcun.sh'

async function fixture(t) {
  const base = await mkdtemp(join(tmpdir(), 'yc launch-'))
  t.after(() => rm(base, { recursive: true, force: true, maxRetries: 3 }))
  const home = join(base, 'mock home')
  const cwd = join(base, 'project')
  const scripts = join(home, 'skills', 'yongcun-agent', 'scripts')
  const env = { HOME: home, USERPROFILE: home, PATH: '', TMP: base, TEMP: base, TMPDIR: base }
  if (win) Object.assign(env, {
    SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec, APPDATA: home,
    ProgramFiles: home, LOCALAPPDATA: home, PATHEXT: '.EXE;.CMD'
  })
  await cp(join(root, 'yongcun-agent/scripts'), scripts, { recursive: true })
  await mkdir(cwd)
  function run(args, input = '', dir = scripts) {
    const entry = join(dir, launch)
    const child = win
      ? spawnSync(env.ComSpec, ['/d', '/s', '/c', '""' + entry + '" ' + args.map(a => '"' + a + '"').join(' ') + '"'],
        { cwd, env, input, windowsVerbatimArguments: true, timeout: 15000, encoding: 'utf8' })
      : spawnSync('/bin/sh', [entry, ...args], { cwd, env, input, timeout: 15000, encoding: 'utf8' })
    if (child.error) throw child.error
    return child
  }
  async function install(dir, marker) {
    const dest = join(dir, modules, '@yongcun/agent')
    await mkdir(dest, { recursive: true })
    await writeFile(join(dest, 'package.json'), JSON.stringify({ name: pkg.name, bin: pkg.bin }))
    for (const [key, path] of Object.entries(pkg.bin)) {
      await mkdir(dirname(join(dest, path)), { recursive: true })
      await writeFile(join(dest, path), `
        import {readFileSync} from 'node:fs'
        process.stdout.write(JSON.stringify([${JSON.stringify(marker)}, '${key}', process.argv.slice(2), readFileSync(0, 'utf8')]))
        process.exitCode = 23
      `)
    }
    return dest
  }
  async function addNode(prefix) {
    const file = join(prefix, runtime)
    await mkdir(dirname(file), { recursive: true })
    try { await link(process.execPath, file) } catch { await copyFile(process.execPath, file) }
  }
  const wb = join(home, '.workbuddy/binaries/node/platforms', process.platform + '-' + process.arch, 'versions')
  return { home, cwd, env, wb, run, install, addNode }
}

test('Skill only, WorkBuddy private node, latest complete numeric release, argv and MCP stdio', async t => {
  const { wb, run, install, addNode } = await fixture(t)
  for (const v of ['22.9.8-6', '22.10.0-3', '22.10.0-11', '22.11.0-1', '999.0.0-extra']) {
    const dir = join(wb, v)
    await addNode(dir)
    if (v !== '22.11.0-1') await install(dir, v)
  }
  for (const mcp of [false, true]) {
    const args = ['agent', 'two words', '--input', '-']
    const input = '{"text":"示例 & | \u003c测试\u003e"}\n'
    const r = run(mcp ? ['--mcp', ...args] : args, input)
    assert.equal(r.status, 23, r.stderr)
    assert.equal(r.stderr, '')
    assert.deepEqual(JSON.parse(r.stdout), ['22.10.0-11', mcp ? 'yongcun-mcp' : 'yongcun', args, input])
  }
})

test('Source bundle runs the real CLI and MCP without a global command', async t => {
  const { run, addNode, wb } = await fixture(t)
  await addNode(join(wb, '22.9.0-1'))
  const scripts = join(root, 'yongcun-agent/scripts')
  const cli = run(['--version'], '', scripts)
  assert.equal(cli.status, 0, cli.stderr)
  assert.equal(cli.stdout.trim(), pkg.version)
  const mcp = run(['--mcp'], '{"jsonrpc":"2.0","method":"initialize","id":1,"params":{}}\n', scripts)
  assert.equal(mcp.status, 0, mcp.stderr)
  assert.equal(JSON.parse(mcp.stdout).result.serverInfo.name, 'yongcun-mcp')
})

test('Shell launcher ignores cwd commands and project packages, accepts a real npm prefix', async t => {
  const { wb, cwd, home, run, env, install, addNode } = await fixture(t)
  await addNode(join(wb, '22.9.0-1'))
  await install(cwd, 'never load a project package')
  const bin = win ? cwd : join(cwd, 'bin')
  await mkdir(bin, { recursive: true })
  await writeFile(join(bin, win ? 'yongcun.cmd' : 'yongcun'), win ? '@exit /b 33' : '#!/bin/sh\nexit 33\n', { mode: 0o755 })
  env.PATH = ['.', 'bin', bin].join(delimiter)
  const missing = run(['--version'])
  assert.equal(missing.status, 127, missing.stderr)
  assert.match(missing.stderr, /@yongcun\/agent/)
  const npm = join(home, 'npm prefix')
  await install(npm, 'global')
  env.PATH += delimiter + (win ? npm : join(npm, 'bin'))
  const result = run(['--version'])
  assert.equal(result.status, 23, result.stderr)
  assert.equal(JSON.parse(result.stdout)[0], 'global')
})

test('Malformed package metadata and foreign PATH entries never override a valid installation', async t => {
  const { home, cwd, env, wb, run, install, addNode } = await fixture(t)
  const bad = join(wb, '22.9.0-1')
  await addNode(bad)
  await writeFile(join(await install(bad, 'malformed'), 'package.json'), '{"name":"other"}')
  const foreign = join(dirname(home), 'untrusted')
  const nested = join(cwd, 'nested')
  const real = join(home, 'global')
  for (const dir of [foreign, nested, real]) await install(dir, dir)
  env.PATH = [foreign, nested, real].map(dir => win ? dir : join(dir, 'bin')).join(delimiter)
  const result = run(['--version'])
  assert.equal(result.status, 23, result.stderr)
  assert.equal(JSON.parse(result.stdout)[0], real)
})
