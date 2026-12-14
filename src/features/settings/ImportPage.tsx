import { useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { IconoAviso, IconoCheck, IconoSubir } from '@/components/ui/icons'
import { showToast } from '@/components/ui/toast'
import { downloadText } from '@/lib/download'
import { useOnline } from '@/lib/online'
import { diaMes, formatMoney } from '@/lib/format'
import { dayOf } from '@/core/time/day'
import { parseCsv } from '@/core/csv/parse'
import { readMovements, readTasks } from '@/core/csv/read'
import type { MovementsResult, TasksResult } from '@/core/csv/read'
import { readSchedule } from '@/core/csv/read-schedule'
import type { ScheduleResult } from '@/core/csv/read-schedule'
import { readRoutines, readWorkouts } from '@/core/csv/read-gym'
import type { NewExercise, RoutinesResult, WorkoutsResult } from '@/core/csv/read-gym'
import { useEnvelopes } from '@/features/money/money'
import { useTaskCategories } from '@/features/tasks/tasks'
import { useSchedule } from '@/features/schedule/schedule'
import { useExercises, useRoutines } from '@/features/gym/gym'
import { usePrefs, useToday } from './profile'
import type { ImportArea, ImportPlan } from './import'
import { planRowCount, useImports, useRunImport, useUndoImport } from './import'
import { templateCsv } from './csv-template'
import { Block } from './SettingsParts'

const AREAS = [
  { value: 'schedule', label: 'Horario', sub: 'Bloques y clases' },
  { value: 'tasks', label: 'Tareas', sub: 'Listas y pendientes' },
  { value: 'routines', label: 'Rutinas', sub: 'Con sus ejercicios' },
  { value: 'workouts', label: 'Sesiones', sub: 'Entrenamientos y series' },
  { value: 'movements', label: 'Plata', sub: 'Gastos e ingresos' },
] as const satisfies readonly { value: ImportArea; label: string; sub: string }[]

const areaLabel = (area: string) => AREAS.find((a) => a.value === area)?.label ?? area

/** Qué columnas pide cada archivo, en la zona para elegir el archivo. */
const COLUMNS_HINT: Record<ImportArea, string> = {
  movements: 'Columnas: fecha, tipo, monto, sobre_origen, sobre_destino, nota, lote',
  tasks: 'Basta la columna titulo; las demás son opcionales',
  schedule: 'Basta la columna ramo; un horario por fila con dia, inicio y fin',
  routines: 'Basta la columna rutina; un ejercicio por fila, en orden',
  workouts: 'Basta la columna inicio; una serie por fila con ejercicio y reps o segundos',
}

/** Lo que lleva primero: horario y sesiones nombran rutinas que ya tienen que existir. */
const AREA_NOTE: Partial<Record<ImportArea, string>> = {
  schedule: 'Si el horario nombra rutinas del Gimnasio, importa primero las rutinas.',
  workouts: 'Si las sesiones nombran rutinas, importa primero las rutinas. Los ejercicios que no tengas se crean.',
  routines: 'Los ejercicios que no tengas se crean, y se quedan aunque deshagas la importación.',
}

const WEEKDAY_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const

/** Cuántos errores se listan; del resto se dice cuántos son. */
const MAX_LISTED = 15

/** Cuántas filas se muestran en la vista previa. */
const PREVIEW_ROWS = 3

type Preview =
  | { area: 'movements'; fileName: string; result: MovementsResult }
  | { area: 'tasks'; fileName: string; result: TasksResult }
  | { area: 'schedule'; fileName: string; result: ScheduleResult }
  | { area: 'routines'; fileName: string; result: RoutinesResult }
  | { area: 'workouts'; fileName: string; result: WorkoutsResult }

function planOf(vista: Preview): ImportPlan {
  const { fileName } = vista
  switch (vista.area) {
    case 'movements':
      return { area: vista.area, fileName, rows: vista.result.rows }
    case 'tasks':
      return { area: vista.area, fileName, rows: vista.result.rows, newCategories: vista.result.newCategories }
    case 'schedule':
      return { area: vista.area, fileName, rows: vista.result.rows }
    case 'routines':
      return { area: vista.area, fileName, rows: vista.result.rows, newExercises: vista.result.newExercises }
    case 'workouts':
      return { area: vista.area, fileName, rows: vista.result.rows, newExercises: vista.result.newExercises }
  }
}

/**
 * Ajustes › Importar (F6, D25): elegir el área, elegir el archivo, ver la
 * vista previa con un error por fila y confirmar. Lee el mismo formato que
 * sale de Exportar (`docs/FORMATO_CSV.md`). Cada importación se puede
 * deshacer entera desde esta misma pantalla.
 */
export function ImportPage() {
  const enLinea = useOnline()
  const prefs = usePrefs()
  const { timezone, today } = useToday()
  const sobres = useEnvelopes()
  const categorias = useTaskCategories()
  const horario = useSchedule()
  const ejercicios = useExercises()
  const rutinas = useRoutines()
  const importar = useRunImport()
  const [area, setArea] = useState<ImportArea | null>(null)
  const [vista, setVista] = useState<Preview | null>(null)
  const [leyendo, setLeyendo] = useState(false)
  const [hecha, setHecha] = useState<{ importId: string; rows: number; area: ImportArea } | null>(null)
  const deshacer = useUndoImport()

  const listo =
    sobres.data !== undefined &&
    categorias.data !== undefined &&
    horario.data !== undefined &&
    ejercicios.data !== undefined &&
    rutinas.data !== undefined

  function cambiarArea(a: ImportArea) {
    setArea(a)
    setVista(null)
    importar.reset()
  }

  async function elegir(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!area || !archivo || !sobres.data || !categorias.data || !horario.data || !ejercicios.data || !rutinas.data) return
    setLeyendo(true)
    importar.reset()
    try {
      const csv = parseCsv(await archivo.text())
      const ctx = { timeZone: timezone, currencyDecimals: prefs.currency_decimals, separator: csv.separator }
      const fileName = archivo.name
      const conRutinas = rutinas.data.routines.map((r) => ({ id: r.id, name: r.name, archived: r.archived_at !== null }))
      const conEjercicios = ejercicios.data.map((e) => ({
        id: e.id,
        name: e.name,
        measure: e.measure,
        archived: e.archived_at !== null,
      }))
      switch (area) {
        case 'movements':
          setVista({
            area,
            fileName,
            result: readMovements(
              csv,
              ctx,
              sobres.data.map((s) => ({ id: s.id, name: s.name, archived: s.archived_at !== null })),
            ),
          })
          break
        case 'tasks':
          setVista({ area, fileName, result: readTasks(csv, ctx, categorias.data, horario.data.blocks, new Date()) })
          break
        case 'schedule':
          setVista({
            area,
            fileName,
            result: readSchedule(csv, ctx, conRutinas, horario.data.blocks.map((b) => b.title), today),
          })
          break
        case 'routines':
          setVista({ area, fileName, result: readRoutines(csv, ctx, conEjercicios, conRutinas) })
          break
        case 'workouts':
          setVista({ area, fileName, result: readWorkouts(csv, ctx, conEjercicios, conRutinas) })
          break
      }
    } finally {
      setLeyendo(false)
    }
  }

  function confirmar() {
    if (!vista) return
    importar.mutate(planOf(vista), {
      onSuccess: (r) => {
        setVista(null)
        setHecha({ ...r, area: vista.area })
      },
    })
  }

  function otra() {
    setHecha(null)
    setArea(null)
    deshacer.reset()
  }

  const errores = vista?.result.errors ?? []
  const filas = vista ? planRowCount(planOf(vista)) : 0
  const puedeElegir = area !== null && listo && enLinea
  const nFilas = (n: number) => plural(n, 'fila', 'filas')

  if (hecha) {
    return (
      <div className="flex flex-col gap-5">
        <div
          role="status"
          className="settings-rise flex flex-col gap-3 rounded-2xl border border-accent-line bg-surface px-5 py-5.5"
        >
          <span className="gym-pop grid size-12 place-items-center rounded-full bg-accent text-2xl text-accent-ink">
            <IconoCheck strokeWidth={2.8} />
          </span>
          <p className="text-xl font-semibold">
            Importaste {nFilas(hecha.rows)} a {areaLabel(hecha.area)}
          </p>
          <p className="text-body-sm text-ink-muted">
            Si algo salió mal, deshazla: se borra solo lo que trajo este archivo. También puedes hacerlo después, desde
            la lista de importaciones.
          </p>
          {deshacer.isError && (
            <p role="alert" className="text-body-sm text-danger">
              No se pudo deshacer. Inténtalo de nuevo.
            </p>
          )}
          <div className="flex gap-2">
            <Button
              className="flex-1"
              disabled={deshacer.isPending}
              onClick={() =>
                deshacer.mutate(hecha.importId, {
                  onSuccess: () => {
                    otra()
                    showToast({ text: 'Importación deshecha' })
                  },
                })
              }
            >
              {deshacer.isPending ? 'Deshaciendo…' : 'Deshacer'}
            </Button>
            <Button className="flex-1" onClick={otra} disabled={deshacer.isPending}>
              Importar otro
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {!enLinea && (
        <p role="status" className="px-1 text-body-sm text-ink-muted">
          Sin conexión. Para importar hace falta la base.
        </p>
      )}

      <Paso numero={1} titulo="¿Qué vas a importar?" estado={area ? 'hecho' : 'actual'}>
        <div role="radiogroup" aria-label="Qué vas a importar" className="grid grid-cols-2 gap-2">
          {AREAS.map((a) => (
            <label
              key={a.value}
              className="flex min-h-15 cursor-pointer flex-col justify-center gap-0.5 rounded-[14px] border-[1.5px] border-line bg-surface px-3.5 py-2.5 outline-offset-2 outline-accent-text transition-colors duration-(--duration-fast) last:col-span-2 has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2"
            >
              <input
                type="radio"
                name="import-area"
                aria-label={a.label}
                checked={area === a.value}
                onChange={() => cambiarArea(a.value)}
                className="sr-only"
              />
              <span className="text-[15px] font-semibold">{a.label}</span>
              <span className="text-caption text-ink-faint">{a.sub}</span>
            </label>
          ))}
        </div>
        {area && AREA_NOTE[area] && <p className="px-1 text-caption text-ink-muted">{AREA_NOTE[area]}</p>}
      </Paso>

      <Paso
        numero={2}
        titulo="Sube el archivo"
        estado={vista ? 'hecho' : area ? 'actual' : 'pendiente'}
        aside={
          area && (
            <button
              type="button"
              onClick={() => downloadText(`lock-in-plantilla-${areaLabel(area).toLowerCase()}.csv`, templateCsv(area), 'text/csv')}
              className="h-8 text-[13px] font-medium text-ink-muted underline underline-offset-3 hover:text-ink"
            >
              Plantilla .csv
            </button>
          )
        }
      >
        {/* El mismo campo sirve para elegir y para cambiar el archivo. */}
        <label
          className={`flex cursor-pointer rounded-xl bg-surface outline-offset-2 outline-accent-text has-focus-visible:outline-2 ${
            vista
              ? 'settings-rise min-h-16 items-center gap-3 border border-line py-2.5 pr-3 pl-3.5'
              : 'min-h-28 flex-col items-center justify-center gap-2 border-[1.5px] border-dashed border-line-strong p-4 text-center hover:border-ink-faint'
          } ${puedeElegir ? '' : 'pointer-events-none'}`}
        >
          {vista ? (
            <>
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-raised font-mono text-[11px] font-semibold text-accent-text"
              >
                CSV
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[15px] font-medium">{vista.fileName}</span>
                <span className="text-caption text-ink-faint">
                  {errores.length > 0
                    ? `${nFilas(errores.length)} con problemas`
                    : filas === 0
                      ? 'El archivo no trae filas.'
                      : filas === 1
                        ? '1 fila lista.'
                        : `${filas} filas listas.`}
                </span>
              </span>
              <span className="shrink-0 rounded-md border border-line px-3 py-2 text-[13px] font-medium text-ink-muted">
                Cambiar
              </span>
            </>
          ) : (
            <>
              <IconoSubir className="text-2xl text-ink-muted" />
              <span className="text-[15px] font-medium">
                {leyendo ? 'Leyendo…' : area ? 'Toca para elegir el .csv' : 'Primero elige qué vas a importar'}
              </span>
              <span className="text-caption text-ink-muted">
                {area ? COLUMNS_HINT[area] : 'Separado por comas o punto y coma'}
              </span>
            </>
          )}
          <input
            type="file"
            aria-label="Archivo CSV"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => void elegir(e)}
            disabled={!puedeElegir}
          />
        </label>
      </Paso>

      {vista && (
        <Paso numero={3} titulo="Revisa antes de importar" estado="actual">
          {errores.length > 0 && (
            <div role="alert" className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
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
          )}

          {errores.length === 0 && filas > 0 && (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface text-body-sm">
              {previewItems(vista, timezone, prefs).map((item) => (
                <li key={item.key} className="flex justify-between gap-3 px-3.5 py-2.5">
                  <span className="truncate">{item.left}</span>
                  <span className="shrink-0 text-ink-faint tabular-nums">{item.right}</span>
                </li>
              ))}
              {vista.result.rows.length > PREVIEW_ROWS && (
                <li className="px-3.5 py-2 text-caption text-ink-faint">y {vista.result.rows.length - PREVIEW_ROWS} más.</li>
              )}
            </ul>
          )}

          {vista.result.warnings.length > 0 && (
            <div className="flex gap-2 px-1 text-[13px] text-warning">
              <IconoAviso className="mt-0.5 shrink-0 text-base" />
              <ul className="flex flex-col gap-1">
                {vista.result.warnings.slice(0, MAX_LISTED).map((w) => (
                  <li key={`${w.line}-${w.message}`}>
                    {w.line > 1 && <span className="tabular-nums">Línea {w.line}: </span>}
                    {w.message}
                  </li>
                ))}
                {vista.result.warnings.length > MAX_LISTED && <li>y {vista.result.warnings.length - MAX_LISTED} más.</li>}
              </ul>
            </div>
          )}

          {errores.length === 0 && filas > 0 && (
            <>
              {vista.area === 'tasks' && vista.result.newCategories.length > 0 && (
                <p className="px-1 text-caption text-ink-muted">
                  Se crean las categorías {vista.result.newCategories.map((c) => `«${c.name}»`).join(', ')}.
                </p>
              )}
              {(vista.area === 'routines' || vista.area === 'workouts') && vista.result.newExercises.length > 0 && (
                <NewExercises list={vista.result.newExercises} />
              )}
              <Button
                variant="primary"
                onClick={confirmar}
                disabled={importar.isPending || !enLinea}
                className="h-14! w-full rounded-[14px]! text-body!"
              >
                {importar.isPending ? 'Importando…' : `Importar ${nFilas(filas)} a ${areaLabel(vista.area)}`}
              </Button>
            </>
          )}
          {importar.isError && (
            <p role="alert" className="px-1 text-body-sm text-danger">
              No se pudo importar y no quedó nada a medias. Revisa la conexión y vuelve a intentarlo.
            </p>
          )}
        </Paso>
      )}

      <Historial />
    </div>
  )
}

/** Un paso numerado: lima cuando ya está, tinta el que toca, apagado el que falta. */
function Paso({
  numero,
  titulo,
  estado,
  aside,
  children,
}: {
  numero: number
  titulo: string
  estado: 'hecho' | 'actual' | 'pendiente'
  aside?: ReactNode
  children: ReactNode
}) {
  const color = {
    hecho: 'bg-accent text-accent-ink',
    actual: 'bg-ink text-bg',
    pendiente: 'bg-surface-raised text-ink-faint',
  }[estado]
  return (
    <section
      className={`flex flex-col gap-2.5 transition-opacity duration-200 ${estado === 'pendiente' ? 'opacity-45' : ''} ${
        numero === 3 ? 'settings-rise' : ''
      }`}
    >
      <div className="flex min-h-8 items-center gap-2.5 px-1">
        <span
          aria-hidden="true"
          className={`grid size-6 place-items-center rounded-full text-caption font-semibold transition-colors duration-200 ${color}`}
        >
          {numero}
        </span>
        <h3 className="flex-1 text-[15px] font-semibold">{titulo}</h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

const KIND = { income: 'Ingreso', expense: 'Gasto', transfer: 'Transferencia' } as const

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Las primeras filas de la vista previa, como texto a la izquierda y a la derecha. */
function previewItems(
  vista: Preview,
  timezone: string,
  prefs: Parameters<typeof formatMoney>[1],
): { key: number; left: string; right: string }[] {
  switch (vista.area) {
    case 'movements':
      return vista.result.rows.slice(0, PREVIEW_ROWS).map((m) => ({
        key: m.line,
        left: `${diaMes(dayOf(new Date(m.occurred_at), timezone))} · ${m.note ?? KIND[m.kind]}`,
        right: formatMoney(m.amount_minor, prefs),
      }))
    case 'tasks':
      return vista.result.rows.slice(0, PREVIEW_ROWS).map((t) => ({ key: t.line, left: t.title, right: t.due_on ? diaMes(t.due_on) : '' }))
    case 'schedule':
      return vista.result.rows.slice(0, PREVIEW_ROWS).map((b) => ({
        key: b.line,
        left: b.title,
        right:
          b.slots.length === 0
            ? 'sin horario'
            : b.slots.map((s) => `${WEEKDAY_SHORT[s.weekday] ?? ''} ${s.starts_at}`).join(' · '),
      }))
    case 'routines':
      return vista.result.rows.slice(0, PREVIEW_ROWS).map((r) => ({
        key: r.line,
        left: r.archived ? `${r.name} (archivada)` : r.name,
        right: plural(r.items.length, 'ejercicio', 'ejercicios'),
      }))
    case 'workouts':
      return vista.result.rows.slice(0, PREVIEW_ROWS).map((w) => ({
        key: w.line,
        left: diaMes(dayOf(new Date(w.started_at), timezone)),
        right: plural(w.sets.length, 'serie', 'series'),
      }))
  }
}

function NewExercises({ list }: { list: NewExercise[] }) {
  const max = 8
  return (
    <p className="px-1 text-caption text-ink-muted">
      Se crean los ejercicios {list.slice(0, max).map((e) => `«${e.name}»`).join(', ')}
      {list.length > max ? ` y ${list.length - max} más` : ''}.
    </p>
  )
}

function Historial() {
  const importaciones = useImports()
  if (!importaciones.data || importaciones.data.length === 0) return null
  return (
    <Block title="Importaciones">
      <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
        {importaciones.data.map((i) => (
          <Importacion key={i.id} importacion={i} />
        ))}
      </ul>
    </Block>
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
            {areaLabel(importacion.area)} · {importacion.row_count}{' '}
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
