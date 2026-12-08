import { describe, expect, it } from 'vitest'
import { mcpLevelLabel, parseMcpLevel } from './mcp-levels'

describe('niveles del MCP', () => {
  it('lee los tres niveles y cae en solo leer con cualquier otra cosa', () => {
    expect(parseMcpLevel('full')).toBe('full')
    expect(parseMcpLevel('write')).toBe('write')
    expect(parseMcpLevel('read')).toBe('read')
    expect(parseMcpLevel('admin')).toBe('read')
    expect(parseMcpLevel(null)).toBe('read')
  })

  it('cada nivel tiene su nombre', () => {
    expect(mcpLevelLabel('full')).toBe('Control total')
  })
})
