import { useState } from 'react'
import { IconoAbajo, IconoIA } from '@/components/ui/icons'
import { Button } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Segmented'
import { showToast } from '@/components/ui/toast'
import { diaMes } from '@/lib/format'
import { dayOf } from '@/core/time/day'
import { useToday } from './profile'
import { MCP_LEVELS } from './mcp-levels'
import type { Connection } from './connections'
import { useConnections, useRevokeConnection, useSetMcpLevel } from './connections'
import { Note } from './SettingsParts'

const GUIA = 'https://github.com/MartinMDevv/lock-in/blob/main/docs/MCP.md#mcp-local-en-el-pc-sin-invocaciones'

/**
 * Ajustes › Conexiones (D39, paso M5 de `docs/MCP.md`): las IA que tienen
 * permiso de entrar a la cuenta por MCP, el nivel de cada una y desconectarla.
 * El nivel lo hace cumplir la base (migración 12), no la IA: por eso son los
 * tres niveles que ella conoce y no un interruptor por área.
 */
export function ConnectionsPage() {
  const conexiones = useConnections()

  return (
    <div className="flex flex-col gap-4">
      {conexiones.isPending && <p className="px-1 text-body-sm text-ink-muted">Cargando…</p>}
      {conexiones.isError && (
        <p role="alert" className="px-1 text-body-sm text-danger">
          No se pudieron cargar las conexiones. Revisa la conexión y vuelve a abrir esta pantalla.
        </p>
      )}
      {conexiones.data?.length === 0 && (
        <div className="settings-rise flex flex-col items-center gap-2 rounded-xl border border-dashed border-line-strong px-5 py-7 text-center">
          <p className="text-body font-semibold">Ninguna IA conectada</p>
          <p className="max-w-75 text-body-sm text-ink-muted">
            Conecta una para que lea tu día o anote tareas y gastos por ti. Tú decides qué puede hacer.
          </p>
        </div>
      )}
      {conexiones.data && conexiones.data.length > 0 && (
        <ul className="flex flex-col gap-3">
          {conexiones.data.map((c) => (
            <Conexion key={c.clientId} conexion={c} />
          ))}
        </ul>
      )}

      <details className="group rounded-[14px] border border-dashed border-line-strong">
        <summary className="flex h-13 cursor-pointer list-none items-center justify-center gap-2 rounded-[14px] text-[15px] font-medium [&::-webkit-details-marker]:hidden">
          {conexiones.data?.length ? 'Conectar otra IA' : 'Conectar una IA'}
          <IconoAbajo className="text-lg text-ink-muted transition-[rotate] duration-200 group-open:rotate-180" />
        </summary>
        <p className="px-4 pb-4 text-body-sm text-ink-muted">
          Por ahora se conecta desde un computador, con Claude Code, Codex, Cursor o Claude Desktop. Los pasos están en
          la{' '}
          <a href={GUIA} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">
            guía de conexión
          </a>
          . Al hacerlo, Lock In te pregunta si la dejas entrar y después aparece aquí.
        </p>
      </details>

      <Note>
        Las conexiones nunca ven tu contraseña ni lo de otras personas. Puedes cambiar el permiso o desconectarlas
        cuando quieras.
      </Note>
    </div>
  )
}

function Conexion({ conexion }: { conexion: Connection }) {
  const { timezone } = useToday()
  const nivel = useSetMcpLevel()
  const quitar = useRevokeConnection()
  const [confirmar, setConfirmar] = useState(false)
  const nombre = conexion.name || 'IA sin nombre'
  const actual = nivel.isPending && nivel.variables ? nivel.variables.level : conexion.level

  function desconectar() {
    if (!confirmar) {
      setConfirmar(true)
      return
    }
    quitar.mutate(conexion.clientId, { onSuccess: () => showToast({ text: `Desconectaste ${nombre}` }) })
  }

  return (
    <li className="settings-rise divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex items-center gap-3.5 p-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-surface-raised text-[22px] text-accent-text">
          <IconoIA />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="flex items-center gap-2">
            <span className="truncate text-body font-semibold">{nombre}</span>
            <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-text">
              Conectada
            </span>
          </p>
          <p className="text-[13px] text-ink-faint">Desde el {diaMes(dayOf(new Date(conexion.grantedAt), timezone))}</p>
        </div>
      </div>
      <div className="flex flex-col gap-2.5 p-4">
        <p className="text-[13px] font-semibold text-ink-muted">Qué puede hacer</p>
        <Segmented
          label={`Qué puede hacer ${nombre}`}
          options={MCP_LEVELS}
          value={actual}
          onChange={(level) => nivel.mutate({ clientId: conexion.clientId, level })}
        />
        <p className="text-caption text-ink-muted">{MCP_LEVELS.find((l) => l.value === actual)?.detail}</p>
        {nivel.isError && (
          <p role="alert" className="text-body-sm text-danger">
            No se pudo guardar el nivel. Inténtalo de nuevo.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2 p-4">
        {quitar.isError && (
          <p role="alert" className="text-body-sm text-danger">
            No se pudo desconectar. Inténtalo de nuevo.
          </p>
        )}
        {/* Pide un segundo toque en vez de ofrecer «Deshacer»: al quitar el
            permiso se borran sus llaves, y volver exige conectarla de nuevo. */}
        <Button variant="danger" onClick={desconectar} disabled={quitar.isPending} className="w-full">
          {quitar.isPending ? 'Desconectando…' : confirmar ? `Sí, desconectar ${nombre}` : `Desconectar ${nombre}`}
        </Button>
      </div>
    </li>
  )
}
