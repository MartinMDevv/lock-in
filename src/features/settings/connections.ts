import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useUserId } from './profile'
import { parseMcpLevel } from './mcp-levels'
import type { McpLevel } from './mcp-levels'

/**
 * Las IA conectadas por MCP (D39) y su nivel.
 *
 * Dos fuentes: Supabase Auth sabe qué IA tienen permiso (`listGrants`) y
 * la tabla `mcp_grants` guarda el nivel que eligió la persona para cada una.
 * Se juntan por el id del cliente.
 */

export interface Connection {
  clientId: string
  name: string
  grantedAt: string
  level: McpLevel
}

const connectionsKey = (userId: string) => ['mcp-connections', userId] as const

export function useConnections() {
  const userId = useUserId()
  return useQuery({
    queryKey: connectionsKey(userId),
    enabled: userId !== '',
    queryFn: async (): Promise<Connection[]> => {
      const [permisos, niveles] = await Promise.all([
        supabase.auth.oauth.listGrants(),
        supabase.from('mcp_grants').select('client_id, level'),
      ])
      if (permisos.error) throw permisos.error
      if (niveles.error) throw niveles.error
      const nivel = new Map(niveles.data.map((n) => [n.client_id, parseMcpLevel(n.level)]))
      return permisos.data.map((g) => ({
        clientId: g.client.id,
        name: g.client.name,
        grantedAt: g.granted_at,
        level: nivel.get(g.client.id) ?? parseMcpLevel(null),
      }))
    },
  })
}

/** Guarda el nivel de una IA. Lo usan la pantalla de permiso y Ajustes › Conexiones. */
export async function saveMcpLevel(userId: string, clientId: string, level: McpLevel) {
  const { error } = await supabase
    .from('mcp_grants')
    .upsert({ user_id: userId, client_id: clientId, level }, { onConflict: 'user_id,client_id' })
  if (error) throw error
}

export function useSetMcpLevel() {
  const userId = useUserId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ clientId, level }: { clientId: string; level: McpLevel }) => saveMcpLevel(userId, clientId, level),
    onSettled: () => qc.invalidateQueries({ queryKey: connectionsKey(userId) }),
  })
}

/** Quita el acceso: Supabase borra sus refresh tokens y acá se olvida su nivel. */
export function useRevokeConnection() {
  const userId = useUserId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (clientId: string) => {
      const { error } = await supabase.auth.oauth.revokeGrant({ clientId })
      if (error) throw error
      const borrar = await supabase.from('mcp_grants').delete().eq('client_id', clientId)
      if (borrar.error) throw borrar.error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: connectionsKey(userId) }),
  })
}
