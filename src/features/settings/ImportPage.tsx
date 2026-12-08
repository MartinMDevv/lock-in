import { useState } from 'react'
import type { ChangeEvent } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Segmented'
import { showToast } from '@/components/ui/toast'
import { useMediaQuery } from '@/lib/media'
import { useOnline } from '@/lib/online'
import { diaMes, formatMoney } from '@/lib/format'
import { dayOf } from '@/core/time/day'
import { parseCsv } from '@/core/csv/parse'
import { readMovements, readTasks } from '@/core/csv/read'
import type { MovementsResult, TasksResult } from '@/core/csv/read'
import { useEnvelopes } from '@/features/money/money'
import { useTaskCategories } from '@/features/tasks/tasks'
import { useSchedule } from '@/features/schedule/schedule'
import { usePrefs, useToday } from './profile'
import type { ImportArea } from './import'
import { useImports, useRunImport, useUndoImport } from './import'
import { SettingsFrame } from './SettingsFrame'

const AREAS = [
  { value: 'movements', label: 'Movimientos' },
  { value: 'tasks', label: 'Tareas' },
] as const satisfies readonly { value: ImportArea; label: string }[]

const AREA_LABEL: Record<string, string> = { movements: 'Movimientos', tasks: 'Tareas' }

/** Cuántos errores se listan; del resto se dice cuántos son. */
const MAX_LISTED = 15

type Preview =
  | { area: 'movements'; fileName: string; result: MovementsResult }
  | { area: 'tasks'; fileName: string; result: TasksResult }

/**
 * Ajustes › Importar (F6, D25): elegir el área, elegir el archivo, ver la
 * vista previa con un error por fila y confirmar. Lee el mismo formato que
 * sale de Exportar (`docs/FORMATO_CSV.md`). Cada importación se puede
 * deshacer entera desde esta misma pantalla.
 */
export function ImportPage() {
  const escritorio = useMediaQuery('(min-width: 1024px)')
  const enLinea = useOnline()
  const prefs = usePrefs()
  const { timezone } = useToday()
  const sobres = useEnvelopes()
  const categorias = useTaskCategories()
  const horario = useSchedule()
  const importar = useRunImport()
  const [area, setArea] = useState<ImportArea>('movements')
  const [vista, setVista] = useState<Preview | null>(null)
  const [leyendo, setLeyendo] = useState(false)

  const listo = sobres.data !== undefined && categorias.data !== undefined && horario.data !== undefined

  function cambiarArea(a: ImportArea) {
    setArea(a)
    setVista(null)
    importar.reset()
  }

  async function elegir(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo || !sobres.data || !categorias.data || !horario.data) return
    setLeyendo(true)
    importar.reset()
    try {
      const csv = parseCsv(await archivo.text())
      const ctx = { timeZone: timezone, currencyDecimals: prefs.currency_decimals, separator: csv.separator }
      setVista(
        area === 'movements'
          ? {
              area,
              fileName: archivo.name,
              result: readMovements(
                csv,
                ctx,
                sobres.data.map((s) => ({ id: s.id, name: s.name, archived: s.archived_at !== null })),
              ),
            }
          : {
              area,
              fileName: archivo.name,
              result: readTasks(csv, ctx, categorias.data, horario.data.blocks, new Date()),
            },
      )
    } finally {
      setLeyendo(false)
    }
  }

  function confirmar() {
    if (!vista) return
    const plan =
      vista.area === 'movements'
        ? { area: vista.area, fileName: vista.fileName, rows: vista.result.rows }
        : { area: vista.area, fileName: vista.fileName, rows: vista.result.rows, newCategories: vista.result.newCategories }
    importar.mutate(plan, {
      onSuccess: (n) => {
        setVista(null)
        showToast({ text: n === 1 ? '1 fila importada' : `${n} filas importadas` })
      },
    })
  }

  const errores = vista?.result.errors ?? []
  const filas = vista?.result.rows.length ?? 0

  return (
    <SettingsFrame active="importar">
      <section className="flex flex-col gap-5 lg:max-w-160">
        {!escritorio && (
          <Link to="/settings" className="text-body-sm text-ink-muted hover:text-ink">
            ← Ajustes
          </Link>
        )}
        <div className="flex flex-col gap-1.5">
          <h2 className={escritorio ? 'text-[32px] font-semibold tracking-[-0.025em]' : 'text-title font-semibold'}>
            Importar
          </h2>
          <p className="text-body-sm text-ink-muted">
            Carga un CSV con el mismo formato que sale de{' '}
            <Link to="/settings/export" className="underline underline-offset-2 hover:text-ink">
              Exportar
            </Link>
            . Antes de guardar ves cada fila, y después lo puedes deshacer entero.
          </p>
        </div>

        {!enLinea && (
          <p role="status" className="text-body-sm text-ink-muted">
            Sin conexión. Para importar hace falta la base.
          </p>
        )}

        <Segmented label="Qué vas a importar" options={AREAS} value={area} onChange={cambiarArea} />

        <label
          className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border border-dashed border-line-strong bg-surface p-6 text-center hover:border-ink-faint ${!listo || !enLinea ? 'pointer-events-none opacity-50' : ''}`}
        >
          <span className="text-body-sm font-medium">{leyendo ? 'Leyendo…' : 'Elegir archivo CSV'}</span>
          <span className="text-caption text-ink-faint">
            {area === 'movements'
              ? 'Columnas: fecha, tipo, monto, sobre_origen, sobre_destino, nota, lote'
              : 'Basta la columna titulo; las demás son opcionales'}
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => void elegir(e)}
            disabled={!listo || !enLinea}
          />
        </label>

        {vista && (
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
            <p className="font-medium">{vista.fileName}</p>

            {errores.length > 0 ? (
              <div role="alert" className="flex flex-col gap-2">
                <p className="text-body-sm text-danger">
                  {errores.length === 1 ? 'Hay 1 fila con problemas' : `Hay ${errores.length} filas con problemas`}.
                  Corrígelas en el archivo y vuelve a elegirlo: no se guarda nada hasta que esté todo bien.
                </p>
                <ul className="flex flex-col gap-1 text-body-sm">
                  {errores.slice(0, MAX_LISTED).map((e) => (
                    <li key={e.line}>
                      <span className="text-ink-faint tabular-nums">Línea {e.line}: </span>
                      {e.message}
                    </li>
                  ))}
                </ul>
                {errores.length > MAX_LISTED && (
                  <p className="text-caption text-ink-faint">y {errores.length - MAX_LISTED} más.</p>
                )}
                {vista.area === 'movements' && vista.result.missingEnvelopes.length > 0 && (
                  <p className="text-body-sm text-ink-muted">
                    Crea primero en Plata {vista.result.missingEnvelopes.length === 1 ? 'el sobre' : 'los sobres'}{' '}
                    {vista.result.missingEnvelopes.map((n) => `«${n}»`).join(', ')}, o cambia el nombre en el archivo.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-body-sm">
                {filas === 0 ? 'El archivo no trae filas.' : filas === 1 ? '1 fila lista.' : `${filas} filas listas.`}
              </p>
            )}

            {vista.result.warnings.length > 0 && (
              <ul className="flex flex-col gap-1 text-caption text-ink-muted">
                {vista.result.warnings.slice(0, MAX_LISTED).map((w) => (
                  <li key={`${w.line}-${w.message}`}>
                    {w.line > 1 && <span className="tabular-nums">Línea {w.line}: </span>}
                    {w.message}
                  </li>
                ))}
              </ul>
            )}

            {errores.length === 0 && filas > 0 && (
              <>
                <ul className="divide-y divide-line text-body-sm">
                  {vista.area === 'movements'
                    ? vista.result.rows.slice(0, 5).map((m) => (
                        <li key={m.line} className="flex justify-between gap-3 py-1.5">
                          <span className="truncate">
                            {diaMes(dayOf(new Date(m.occurred_at), timezone))} · {m.note ?? KIND[m.kind]}
                          </span>
                          <span className="tabular-nums">{formatMoney(m.amount_minor, prefs)}</span>
                        </li>
                      ))
                    : vista.result.rows.slice(0, 5).map((t) => (
                        <li key={t.line} className="flex justify-between gap-3 py-1.5">
                          <span className="truncate">{t.title}</span>
                          <span className="shrink-0 text-ink-faint">{t.due_on ? diaMes(t.due_on) : ''}</span>
                        </li>
                      ))}
                </ul>
                {filas > 5 && <p className="text-caption text-ink-faint">y {filas - 5} más.</p>}
                {vista.area === 'tasks' && vista.result.newCategories.length > 0 && (
                  <p className="text-caption text-ink-muted">
                    Se crean las categorías {vista.result.newCategories.map((c) => `«${c.name}»`).join(', ')}.
                  </p>
                )}
                <Button variant="primary" onClick={confirmar} disabled={importar.isPending || !enLinea}>
                  {importar.isPending ? 'Importando…' : filas === 1 ? 'Importar 1 fila' : `Importar ${filas} filas`}
                </Button>
              </>
            )}
            {importar.isError && (
              <p role="alert" className="text-body-sm text-danger">
                No se pudo importar y no quedó nada a medias. Revisa la conexión y vuelve a intentarlo.
              </p>
            )}
          </div>
        )}

        <Historial />
      </section>
    </SettingsFrame>
  )
}

const KIND = { income: 'Ingreso', expense: 'Gasto', transfer: 'Transferencia' } as const

function Historial() {
  const importaciones = useImports()
  if (!importaciones.data || importaciones.data.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-body-sm font-medium text-ink-muted">Importaciones</h3>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {importaciones.data.map((i) => (
          <Importacion key={i.id} importacion={i} />
        ))}
      </ul>
    </div>
  )
}

function Importacion({
  importacion,
}: {
  importacion: { id: string; area: string; file_name: string; row_count: number; created_at: string }
}) {
  const { timezone } = useToday()
  const deshacer = useUndoImport()
  const [confirmar, setConfirmar] = useState(false)
  return (
    <li className="flex flex-col gap-2 p-4">
      <div className="flex items-center gap-3">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-body-sm font-medium">{importacion.file_name}</span>
          <span className="text-caption text-ink-faint">
            {AREA_LABEL[importacion.area] ?? importacion.area} · {importacion.row_count}{' '}
            {importacion.row_count === 1 ? 'fila' : 'filas'} · {diaMes(dayOf(new Date(importacion.created_at), timezone))}
          </span>
        </span>
        <Button
          variant="danger"
          className="shrink-0"
          onClick={() =>
            confirmar
              ? deshacer.mutate(importacion.id, { onSuccess: () => showToast({ text: 'Importación deshecha' }) })
              : setConfirmar(true)
          }
          disabled={deshacer.isPending}
        >
          {deshacer.isPending ? 'Deshaciendo…' : confirmar ? 'Sí, deshacer' : 'Deshacer'}
        </Button>
      </div>
      {confirmar && !deshacer.isPending && (
        <p className="text-caption text-ink-muted">
          Se borra lo que trajo este archivo (aunque lo hayas editado después). Lo que anotaste a mano no se toca.
        </p>
      )}
      {deshacer.isError && (
        <p role="alert" className="text-body-sm text-danger">
          No se pudo deshacer. Inténtalo de nuevo.
        </p>
      )}
    </li>
  )
}
