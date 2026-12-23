import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { clientOptions, cmsVersion } from '../dist/contracts/mcp.js'
import { credential } from './credentials.mjs'

const origin = 'http://127.0.0.1:' + Number(process.env.INKD_ENGINE_PORT || process.env.PORT || 8791)
export const endpoint = new URL(process.env.INKD_ENDPOINT || origin + '/mcp')

function newClient(name) {
  return new Client({ name, version: cmsVersion }, clientOptions())
}

export function requireSecure(url) {
  if (
    url.username ||
    url.password ||
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)))
  )
    throw Error('Use HTTPS for a remote endpoint and keep credentials out of the URL')
}

export async function connectHttp(url, token, name = 'inkd-cli') {
  if (!token) throw new Error('Missing token. Set INKD_TOKEN_FILE or configure an MCP client secret.')
  requireSecure(url)
  const client = newClient(name)
  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: { redirect: 'error', headers: { Authorization: 'Bearer ' + token } },
  })
  try {
    await client.connect(transport)
  } catch (error) {
    await client.close().catch(() => {})
    throw error
  }
  async function call(tool, args = {}) {
    const result = await client.callTool({ name: 'inkd_' + tool, arguments: args })
    if (result.isError)
      throw Error(result.content.find((block) => block.type === 'text')?.text || 'Tool failed')
    if (!result.structuredContent || !Object.hasOwn(result.structuredContent, 'data'))
      throw Error('Invalid Inkd tool response. Check the engine version.')
    return result.structuredContent.data
  }
  return { client, call }
}

export async function connect(token = credential()) {
  return connectHttp(endpoint, token)
}

async function session() {
  const silent = new Writable({
    write(chunk, enc, cb) {
      cb()
    },
  })
  const terminal = !!process.stdin.isTTY
  const lines = createInterface({ input: process.stdin, output: silent, terminal, historySize: 0 })
  if (terminal) process.stderr.write('Owner session token (hidden) › ')
  try {
    for await (const line of lines) return line.trim()
  } finally {
    lines.close()
    if (terminal) process.stderr.write('\n')
  }
}
export async function ownerToken() {
  const token = await session()
  if (!/^inkd_owner_[A-Za-z0-9_-]{43}$/.test(token || ''))
    throw Error('Sign in with your passkey and copy the owner token first.')
  return token
}
export async function connectOwner() {
  return connect(await ownerToken())
}
