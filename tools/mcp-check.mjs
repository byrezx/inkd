// Read-only connection check for a configured agent. No prompts, article content or secrets in logs.
import { SdkErrorCode } from '@modelcontextprotocol/client'
import { protocolRevision } from '../dist/contracts/mcp.js'
import { connect } from './client.mjs'

let session
try {
  session = await connect()
  const { client } = session
  if (client.getNegotiatedProtocolVersion() !== protocolRevision || client.getProtocolEra() !== 'modern')
    throw Error('Unexpected protocol revision')
  const [{ tools }, { prompts }, { resources }] = await Promise.all([
    client.listTools(),
    client.listPrompts(),
    client.listResources(),
  ])
  if (
    !tools.some((t) => t.name === 'inkd_schema' && t.outputSchema?.properties?.data) ||
    !prompts.some((p) => p.name === 'inkd_workflow') ||
    !resources.some((r) => r.uri === 'inkd://workspace/AGENTS.md')
  )
    throw Error('Unexpected server catalog')
  console.log('Connected with MCP', protocolRevision)
  console.log('Tools', tools.length, '· Prompts', prompts.length, '· Resources', resources.length)
} catch (e) {
  console.error(
    e.status === 401
      ? 'Access expired or unauthorized. Check the assigned key.'
      : e.status === 403
        ? 'The engine refused the request. Check its host and origin.'
        : e.code === SdkErrorCode.EraNegotiationFailed
          ? 'Server must support MCP ' + protocolRevision
          : 'Could not verify Inkd. Check INKD_ENDPOINT and INKD_TOKEN_FILE.',
  )
  process.exitCode = 1
} finally {
  await session?.client.close()
}
