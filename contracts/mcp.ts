// Single protocol policy for the Worker, Node engine, stdio bridge and all bundled clients.
export const protocolRevision = '2026-07-28'
export const cmsVersion = '1.1.1' // x-release-please-version

export function serverOptions() {
  return {
    supportedProtocolVersions: [protocolRevision],
    capabilities: {
      tools: { listChanged: false },
      resources: { listChanged: false, subscribe: false },
      prompts: { listChanged: false },
    },
  }
}

export function clientOptions() {
  return {
    supportedProtocolVersions: [protocolRevision],
    versionNegotiation: { mode: { pin: protocolRevision } },
  }
}
