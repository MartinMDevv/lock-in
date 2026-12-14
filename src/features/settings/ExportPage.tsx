import { useState } from 'react'
import { IconoCheck, IconoDescargar } from '@/components/ui/icons'
import { showToast } from '@/components/ui/toast'
import { dayOf } from '@/core/time/day'
import { diaMes } from '@/lib/format'
import { useOnline } from '@/lib/online'
import { useOutbox } from '@/lib/outbox'
import { EXPORT_AREAS, estimateBytes, exportFileName, useExport, useExportCounts } from './export'
import type { ExportArea, ExportCounts, ExportFormat } from './export'
import { readLastExport } from './last-export'
import { useToday, useUserId } from './profile'
import { Block, Note } from './SettingsParts'

const FORMATOS = [
  { value: 'csv', label: 'CSV', sub: 'Un archivo por área. Se abre en Excel o Sheets y se puede volver a importar.' },
  { value: 'json', label: 'JSON', sub: 'Un solo archivo con todo, también el peso corporal. Es el respaldo completo.' },
] as const satisfies readonly { value: ExportFormat; label: string; sub: string }[]

const cuantos = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-CL')} ${n === 1 ? uno : varios}`

function detalle(area: ExportArea, c: ExportCounts | undefined): string {
  if (area === 'settings') return 'preferencias'
  if (!c) return ''
  switch (area) {
    case 'schedule':
      return cuantos(c.blocks, 'bloque', 'bloques')
    case 'tasks':
      return cuantos(c.tasks, 'tarea', 'tareas')
    case 'gym':
      return cuantos(c.workouts, 'sesión', 'sesiones')
    case 'money':
      return cuantos(c.movements, 'movimiento', 'movimientos')
  }
}

function peso(bytes: number): string {
  const kb = bytes / 1024
  return kb < 1000
    ? `≈ ${Math.max(1, Math.round(kb))} KB`
    : `≈ ${(kb / 1024).toLocaleString('es-CL', { maximumFractionDigits: 1 })} MB`
}

/**
 * Ajustes › Exportar (F6, D25): elegir el formato y las áreas, y descargar.
 * Es un derecho de la persona (Ley 21.719), no un extra: no se cobra nunca
 * (D40).
 */
export function ExportPage() {
  const enLinea = useOnline()
  const exportar = useExport()
  const conteos = useExportCounts().data
  const { today, timezone } = useToday()
  const userId = useUserId()
  const sinEnviar = useOutbox().reduce((n, e) => n + e.rows.length, 0)
  const [formato, setFormato] = useState<ExportFormat>('csv')
  const [elegidas, setElegidas] = useState<ReadonlySet<ExportArea>>(() => new Set(EXPORT_AREAS.map((a) => a.id)))

  // Siempre en el orden de la lista, no en el que se tocaron.
  const areas = EXPORT_AREAS.map((a) => a.id).filter((id) => elegidas.has(id))
  const ultimo = readLastExport(userId)
  const diaUltimo = ultimo && dayOf(ultimo, timezone)

  function alternar(id: ExportArea) {
    const nuevas = new Set(elegidas)
    if (!nuevas.delete(id)) nuevas.add(id)
    setElegidas(nuevas)
  }

  return (
    <div className="flex flex-col gap-5">
      {!enLinea && (
        <p role="status" className="px-1 text-body-sm text-ink-muted">
          Sin conexión. Para exportar hace falta traer los datos desde la base.
        </p>
      )}
      {sinEnviar > 0 && (
        <p role="status" className="px-1 text-body-sm text-ink-muted">
          {sinEnviar === 1 ? 'Hay 1 cosa anotada' : `Hay ${sinEnviar} cosas anotadas`} sin señal que todavía no{' '}
          {sinEnviar === 1 ? 'llega' : 'llegan'} a la base: no {sinEnviar === 1 ? 'va' : 'van'} en la exportación hasta
          que se {sinEnviar === 1 ? 'envíe' : 'envíen'}.
        </p>
      )}

      <Block title="Formato">
        <div role="radiogroup" aria-label="Formato" className="grid grid-cols-2 gap-2">
          {FORMATOS.map((f) => (
            <label
              key={f.value}
              className="flex min-h-19 cursor-pointer flex-col gap-1 rounded-[14px] border-[1.5px] border-line bg-surface px-3.5 py-3 outline-offset-2 outline-accent-text transition-colors duration-(--duration-fast) has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2"
            >
              <input
                type="radio"
                name="export-format"
                aria-label={f.label}
                checked={formato === f.value}
                onChange={() => setFormato(f.value)}
                className="sr-only"
              />
              <span className="text-[15px] font-semibold">{f.label}</span>
              <span className="text-caption text-ink-faint">{f.sub}</span>
            </label>
          ))}
        </div>
      </Block>

      <Block title="Qué incluir">
        <div className="divide-y divide-line rounded-xl border border-line bg-surface">
          {EXPORT_AREAS.map((a) => (
            <label
              key={a.id}
              className="group flex min-h-13.5 cursor-pointer items-center gap-3 px-4 -outline-offset-2 outline-accent-text has-focus-visible:outline-2"
            >
              <input
                type="checkbox"
                aria-label={a.label}
                checked={elegidas.has(a.id)}
                onChange={() => alternar(a.id)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className="grid size-5.5 shrink-0 place-items-center rounded-[7px] border-[1.5px] border-line-strong text-[13px] text-transparent transition-colors duration-(--duration-fast) group-has-checked:border-accent group-has-checked:bg-accent group-has-checked:text-accent-ink"
              >
                <IconoCheck strokeWidth={3} />
              </span>
              <span className="flex-1 text-body">{a.label}</span>
              <span className="text-[13px] text-ink-faint">{detalle(a.id, conteos)}</span>
            </label>
          ))}
        </div>
      </Block>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 px-1 text-[13px] text-ink-muted">
          <span>
            {areas.length === 0
              ? 'Elige al menos un área'
              : `${areas.length} de ${EXPORT_AREAS.length} áreas${conteos ? ` · ${peso(estimateBytes(formato, areas, conteos))}` : ''}`}
          </span>
          <span className="text-ink-faint">
            Último: {diaUltimo ? (diaUltimo === today ? 'hoy' : diaMes(diaUltimo)) : 'nunca'}
          </span>
        </div>
        <button
          type="button"
          disabled={!enLinea || areas.length === 0 || exportar.isPending}
          onClick={() =>
            exportar.mutate({ format: formato, areas }, { onSuccess: (nombre) => showToast({ text: `Se descargó ${nombre}` }) })
          }
          className="flex h-14 items-center justify-center gap-2 rounded-[14px] bg-accent text-body font-semibold text-accent-ink transition-[scale,filter] duration-(--duration-fast) hover:brightness-106 active:scale-(--press-scale) disabled:pointer-events-none disabled:opacity-45"
        >
          <IconoDescargar className="text-lg" strokeWidth={2.2} />
          {exportar.isPending ? 'Preparando…' : `Descargar ${exportFileName(formato, areas)}`}
        </button>
        {exportar.isError && (
          <p role="alert" className="px-1 text-body-sm text-danger">
            No se pudo exportar. Revisa la conexión y vuelve a intentarlo.
          </p>
        )}
      </div>

      {/* El CSV va con comas (el estándar que leen Sheets, las IA y la importación).
          El Excel en español espera «;» y, abierto con doble clic, deja todo en
          una columna: por eso la ruta que sí funciona va a la vista. */}
      {formato === 'csv' && (
        <Note>
          ¿Excel te muestra todo en una sola columna? Ábrelo desde Excel con Datos › Obtener datos › Desde texto/CSV:
          reconoce las comas y las tildes. En Google Sheets se abre directo.
        </Note>
      )}
    </div>
  )
}
