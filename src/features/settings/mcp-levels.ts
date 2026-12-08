/**
 * Los tres niveles de permiso de una IA conectada por MCP (D39). La base los
 * hace cumplir (migración 12, `mcp_allows`); esto es cómo se nombran.
 * Sin importar Supabase, para que se prueben sin `.env`.
 */
export const MCP_LEVELS = [
  { value: 'read', label: 'Solo leer', detail: 'Pregunta por tus datos sin cambiar nada.' },
  { value: 'write', label: 'Leer y anotar', detail: 'Además crea gastos, tareas, sesiones y lo demás nuevo.' },
  {
    value: 'full',
    label: 'Control total',
    detail: 'Además edita y borra, como tú en la app. Nunca borra tu cuenta ni exporta.',
  },
] as const

export type McpLevel = (typeof MCP_LEVELS)[number]['value']

/** Sin fila guardada, la base trata a la IA como de solo lectura. */
export const DEFAULT_MCP_LEVEL: McpLevel = 'read'

export function parseMcpLevel(value: string | null | undefined): McpLevel {
  return MCP_LEVELS.find((l) => l.value === value)?.value ?? DEFAULT_MCP_LEVEL
}

export function mcpLevelLabel(level: McpLevel): string {
  return MCP_LEVELS.find((l) => l.value === level)?.label ?? ''
}
