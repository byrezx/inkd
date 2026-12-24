#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// command: [script, description, leading arguments, target]
const commands = {
  init: ['init', 'Create a publication in a new or current folder', ['init']],
  add: ['init', 'Add a standalone reader, Journal site or Cloudflare hosting', ['add']],
  dev: ['start', 'Run the CMS on this computer'],
  start: ['start', 'Run the CMS on this computer or your own server'],
  owner: ['owner', 'Manage agent access: list, grant, update, rotate, revoke, audit'],
  key: ['key', 'Create a private agent key and print its fingerprint'],
  preview: ['preview', 'Open a private post revision in local Journal'],
  diff: ['diff', 'Compare two revisions of a record'],
  doctor: ['doctor', 'Diagnose configuration, database, server and MCP access'],
  check: ['mcp-check', 'Check an agent connection'],
  mcp: ['stdio', 'MCP server for agents, over stdio'],
  ingest: ['ingest', 'Turn a web page, text, Markdown, CSV or JSON file into a draft'],
  markdown: ['markdown', 'Create a draft from finished Markdown'],
  image: ['image', 'Upload an image'],
  call: ['post', 'Call any MCP tool with a JSON file'],
  example: ['../examples/install', 'Publish the sample template and story'],
  export: ['transfer', 'Back up private content', ['export']],
  import: ['transfer', 'Preview or restore a backup', ['import']],
  keys: ['cloudflare', 'Create the owner files for Cloudflare', ['keys'], 'cloudflare'],
  migrate: ['migrate', 'Update the Cloudflare database', [], 'cloudflare'],
  deploy: ['cloudflare', 'Deploy the CMS to Cloudflare', ['deploy'], 'cloudflare'],
}
const args = process.argv.slice(2)
const name = args.shift()
if (name === '--version' || name === '-v') {
  console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version)
} else if (!name || !Object.hasOwn(commands, name)) {
  const unknown = name && !['help', '--help', '-h'].includes(name)
  if (unknown) console.error('Unknown command ' + name + '\n')
  console.log('Usage: inkd <command> [options]\n')
  for (const [key, [, text]] of Object.entries(commands)) console.log('  ' + key.padEnd(10) + text)
  console.log('\nAdd --remote to use the Cloudflare address from inkd.config.ts.')
  process.exitCode = unknown ? 2 : 0
} else {
  const [script, , leading = [], target] = commands[name]
  const remote = args.indexOf('--remote')
  if (remote >= 0) args.splice(remote, 1)
  try {
    if (script === 'start' && (args.length || remote >= 0))
      throw Error('Use inkd ' + name + ' for the local server. Set the port in inkd.config.ts or PORT.')
    const file = ['ts', 'mts', 'mjs', 'js'].map((ext) => resolve('inkd.config.' + ext)).find(existsSync)
    const addingSite = name === 'add' && args[0] === 'site'
    if (file && (script !== 'init' || addingSite)) {
      const { settings } = await import('../dist/src/config.js')
      const config = (await import(pathToFileURL(file).href)).default
      const values = settings(config, target ?? (remote >= 0 ? 'cloudflare' : 'local'))
      if (addingSite && remote >= 0) args.push('--remote')
      // The listener, owner origin and local MCP client must agree on one port.
      values.INKD_ENGINE_PORT = values.PORT = process.env.INKD_ENGINE_PORT || process.env.PORT || values.PORT
      for (const [key, value] of Object.entries(values)) if (value !== undefined) process.env[key] ??= value
    } else if (remote >= 0) throw Error('--remote needs an inkd.config.ts with a cloudflare section')
    process.argv = [process.argv[0], script, ...leading, ...args]
    await import('../tools/' + script + '.mjs')
  } catch (error) {
    // Stdout belongs to the protocol while serving MCP.
    const issues = error.issues?.map((i) => '  ' + i.path.join('.') + ' ' + i.message).join('\n')
    console.error(issues ? 'Check your Inkd configuration\n' + issues : error.message)
    process.exitCode = 1
  }
}
