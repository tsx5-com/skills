import { agentTools, describe, runAgent } from '../agent.mjs'
import { request } from '../client.mjs'
import { loadConfig } from '../config.mjs'

export async function runWorkflow({ positional, flags }) {
  const name = positional[1] ?? 'list'
  const print = data => process.stdout.write(JSON.stringify(data, null, 2) + '\n')
  if (positional.length > 2 || Object.keys(flags).some(f => !['input', 'json', 'help'].includes(f))) {
    throw Error('用法 yongcun agent <工具名> [--input <JSON 或 ->] [--json]')
  }
  if (name === 'list') return print(agentTools.map(({ name, description }) => ({ name, description })))
  if (flags.help) return print(describe(name))
  let input = flags.input ?? '{}'
  if (input === '-') {
    input = ''
    process.stdin.setEncoding('utf8')
    for await (const part of process.stdin) {
      input += part
      if (input.length > 1024 * 1024) throw Error('输入过长')
    }
  }
  let args
  try { args = JSON.parse(input) } catch { throw Error('请通过 --input 传入 JSON 对象或用 --input - 从标准输入读取') }
  const config = await loadConfig()
  const result = await runAgent(name, args, (path, options) => request(config, path, options))
  if (args.format === 'csv' && typeof result.csv === 'string' && !flags.json) process.stdout.write(result.csv)
  else print(result)
}
