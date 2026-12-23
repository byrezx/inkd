#!/usr/bin/env node
// Stdout is exclusively for the protocol. No outbound request before a modern opening.
import { Server } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { connect } from './client.mjs'
import { cmsVersion, serverOptions } from '../dist/contracts/mcp.js'

// Forward only the defined CMS operations. Each leg creates its own protocol envelope.
const methods = {
  'tools/list': 'listTools',
  'tools/call': 'callTool',
  'prompts/list': 'listPrompts',
  'prompts/get': 'getPrompt',
  'resources/list': 'listResources',
  'resources/read': 'readResource',
  'resources/templates/list': 'listResourceTemplates',
}
serveStdio(
  async () => {
    const { client } = await connect()
    const server = new Server(
      { name: 'inkd-stdio', version: cmsVersion },
      { ...serverOptions(), instructions: client.getInstructions() },
    )
    for (const [method, operation] of Object.entries(methods)) {
      server.setRequestHandler(method, ({ params }, { mcpReq }) =>
        client[operation](params, { signal: mcpReq.signal }),
      )
    }
    server.onclose = () => void client.close()
    return server
  },
  { legacy: 'reject', maxSubscriptions: 0 },
)
