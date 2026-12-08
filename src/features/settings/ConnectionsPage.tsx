import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Segmented'
import { useMediaQuery } from '@/lib/media'
import { diaMes } from '@/lib/format'
import { dayOf } from '@/core/time/day'
import { useToday } from './profile'
import { MCP_LEVELS } from './mcp-levels'
import type { Connection } from './connections'
import { useConnections, useRevokeConnection, useSetMcpLevel } from './connections'
import { SettingsFrame } from './SettingsFrame'

/**
 * Ajustes › Conexiones (D39, paso M5 de `docs/MCP.md`): las IA que tienen
 * permiso de entrar a la cuenta por MCP, el nivel de cada una y «Quitar
 * acceso». El nivel lo hace cumplir la base (migración 12), no la IA.
 */
export function ConnectionsPage() {
  const escritorio = useMediaQuery('(min-width: 1024px)')
  const conexiones = useConnections()

  return (
    <SettingsFrame active="conexiones">
      <section className="flex flex-col gap-5 lg:max-w-160">
        {!escritorio && (
          <Link to="/settings" className="text-body-sm text-ink-muted hover:text-ink">
            ← Ajustes
          </Link>
        )}
        <div className="flex flex-col gap-1.5">
          <h2 className={escritorio ? 'text-[32px] font-semibold tracking-[-0.025em]' : 'text-title font-semibold'}>
            Conexiones
          </h2>
          <p className="text-body-sm text-ink-muted">
            Las IA (Claude, ChatGPT…) a las que diste permiso para usar tu Lock In. Elige qué puede hacer cada una: lo
            hace cumplir la base, y nunca ve lo de otras personas.
          </p>
        </div>

        {conexiones.isPending && <p className="text-body-sm text-ink-muted">Cargando…</p>}
        {conexiones.isError && (
          <p role="alert" className="text-body-sm text-danger">
            No se pudieron cargar las conexiones. Revisa la conexión y vuelve a abrir esta pantalla.
          </p>
        )}
        {conexiones.data?.length === 0 && (
          <p className="rounded-2xl border border-line bg-surface p-4 text-body-sm text-ink-muted">
            Todavía no conectas ninguna IA. Cuando lo hagas, Lock In te va a preguntar si la dejas entrar y va a aparecer
            aquí.
          </p>
        )}
        {conexiones.data && conexiones.data.length > 0 && (
          <ul className="flex flex-col gap-3">
            {conexiones.data.map((c) => (
              <Conexion key={c.clientId} conexion={c} />
            ))}
          </ul>
        )}
      </section>
    </SettingsFrame>
  )
}

function Conexion({ conexion }: { conexion: Connection }) {
  const { timezone } = useToday()
  const nivel = useSetMcpLevel()
  const quitar = useRevokeConnection()
  const [confirmar, setConfirmar] = useState(false)
  const detalle = MCP_LEVELS.find((l) => l.value === (nivel.variables?.level ?? conexion.level))?.detail

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
      <div>
        <p className="font-medium">{conexion.name || 'IA sin nombre'}</p>
        <p className="text-caption text-ink-faint">
          Conectada el {diaMes(dayOf(new Date(conexion.grantedAt), timezone))}
        </p>
      </div>
      <Segmented
        label={`Qué puede hacer ${conexion.name}`}
        options={MCP_LEVELS}
        value={nivel.isPending && nivel.variables ? nivel.variables.level : conexion.level}
        onChange={(level) => nivel.mutate({ clientId: conexion.clientId, level })}
      />
      <p className="text-caption text-ink-muted">{detalle}</p>
      {nivel.isError && (
        <p role="alert" className="text-body-sm text-danger">
          No se pudo guardar el nivel. Inténtalo de nuevo.
        </p>
      )}
      {quitar.isError && (
        <p role="alert" className="text-body-sm text-danger">
          No se pudo quitar el acceso. Inténtalo de nuevo.
        </p>
      )}
      <Button
        variant="danger"
        onClick={() => (confirmar ? quitar.mutate(conexion.clientId) : setConfirmar(true))}
        disabled={quitar.isPending}
      >
        {quitar.isPending ? 'Quitando…' : confirmar ? `Sí, quitarle el acceso a ${conexion.name}` : 'Quitar acceso'}
      </Button>
    </li>
  )
}
