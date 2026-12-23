// MCP and the CLI check the input without loading the HTML and Markdown parsers.
export const formats = ['html', 'markdown', 'csv', 'json', 'text'] as const
export type Format = (typeof formats)[number]
export const maxSourceBytes = 900_000
