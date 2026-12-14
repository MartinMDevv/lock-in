import { useMutation, useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { downloadBlob, downloadText, withBom } from '@/lib/download'
import { dayOf } from '@/core/time/day'
import { encodeCsv } from '@/core/csv/csv'
import {
  movementsCsv,
  routinesCsv,
  scheduleCsv,
  settingsCsv,
  tasksCsv,
  workoutsCsv,
} from '@/core/csv/format'
import type { CsvContext, CsvTable } from '@/core/csv/format'
import { zipFiles } from '@/core/zip/zip'
import { saveLastExport } from './last-export'
import { usePrefs, useUserId } from './profile'

/**
 * Exportar (D25): las áreas elegidas en CSV, con el formato que lee la
 * importación, o en un solo JSON. Lo pide el navegador con la sesión de la persona,
 * así que RLS garantiza que solo sale lo suyo.
 */

/** La versión del JSON. Sube si cambia su forma, igual que la del CSV. */
const JSON_FORMAT_VERSION = 1

/** Supabase entrega hasta 1.000 filas por llamada. */
const PAGE = 1000

/** Pide una tabla completa de a 1.000 filas. El orden por `id` hace que las páginas no se pisen. */
async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const all: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) throw error
    all.push(...(data ?? []))
    if ((data ?? []).length < PAGE) return all
  }
}

/** Todo lo de la cuenta, en una foto. Las 15 tablas se piden a la vez. */
async function fetchEverything() {
  const [
    profiles,
    envelopes,
    movements,
    period_closures,
    task_categories,
    tasks,
    schedule_blocks,
    schedule_slots,
    exercises,
    routines,
    routine_exercises,
    workouts,
    workout_sets,
    body_measurements,
    imports,
  ] = await Promise.all([
    fetchAll((a, b) => supabase.from('profiles').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('envelopes').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('movements').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('period_closures').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('task_categories').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('tasks').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('schedule_blocks').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('schedule_slots').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('exercises').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('routines').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('routine_exercises').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('workouts').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('workout_sets').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('body_measurements').select('*').order('id').range(a, b)),
    fetchAll((a, b) => supabase.from('imports').select('*').order('id').range(a, b)),
  ])
  return {
    profiles,
    envelopes,
    movements,
    period_closures,
    task_categories,
    tasks,
    schedule_blocks,
    schedule_slots,
    exercises,
    routines,
    routine_exercises,
    workouts,
    workout_sets,
    body_measurements,
    imports,
  }
}

type Everything = Awaited<ReturnType<typeof fetchEverything>>

/** Las áreas que se pueden elegir, en el orden de la app. */
export const EXPORT_AREAS = [
  { id: 'schedule', label: 'Horario' },
  { id: 'tasks', label: 'Tareas' },
  { id: 'gym', label: 'Gimnasio' },
  { id: 'money', label: 'Plata' },
  { id: 'settings', label: 'Ajustes' },
] as const

export type ExportArea = (typeof EXPORT_AREAS)[number]['id']
export type ExportFormat = 'csv' | 'json'

/** Qué tablas lleva cada área en el JSON. Entre las cinco están las 15. */
const TABLES: Record<ExportArea, readonly (keyof Everything)[]> = {
  schedule: ['schedule_blocks', 'schedule_slots'],
  tasks: ['task_categories', 'tasks'],
  gym: ['exercises', 'routines', 'routine_exercises', 'workouts', 'workout_sets', 'body_measurements'],
  money: ['envelopes', 'movements', 'period_closures'],
  settings: ['profiles', 'imports'],
}

/** Los CSV de un área, con el nombre de archivo que llevan. Gimnasio son dos. */
function csvFiles(area: ExportArea, d: Everything, ctx: CsvContext): { file: string; table: CsvTable }[] {
  switch (area) {
    case 'schedule':
      return [{ file: 'horario', table: scheduleCsv(d.schedule_blocks, d.schedule_slots, d.routines) }]
    case 'tasks':
      return [{ file: 'tareas', table: tasksCsv(d.tasks, d.task_categories, d.schedule_blocks, ctx) }]
    case 'gym':
      return [
        { file: 'rutinas', table: routinesCsv(d.routines, d.routine_exercises, d.exercises) },
        { file: 'sesiones', table: workoutsCsv(d.workouts, d.workout_sets, d.routines, d.exercises, ctx) },
      ]
    case 'money':
      return [{ file: 'movimientos', table: movementsCsv(d.movements, d.envelopes, ctx) }]
    case 'settings':
      return [{ file: 'ajustes', table: settingsCsv(d.profiles[0]) }]
  }
}

/**
 * Cómo se llama lo que se va a descargar, sin la fecha. Un solo CSV baja
 * suelto, no dentro de un .zip: así se puede volver a importar sin
 * descomprimirlo, que en el teléfono es un paso incómodo.
 */
export function exportFileName(format: ExportFormat, areas: readonly ExportArea[]): string {
  if (format === 'json') return 'lock-in.json'
  const unico = areas.length === 1 ? areas[0] : undefined
  const suelto = { schedule: 'horario', tasks: 'tareas', gym: null, money: 'movimientos', settings: 'ajustes' } as const
  const archivo = unico && suelto[unico]
  return archivo ? `lock-in-${archivo}.csv` : 'lock-in.zip'
}

/** Descarga lo elegido y devuelve el nombre del archivo, para el aviso. */
export function useExport() {
  const prefs = usePrefs()
  const userId = useUserId()
  return useMutation({
    mutationFn: async ({ format, areas }: { format: ExportFormat; areas: readonly ExportArea[] }): Promise<string> => {
      const datos = await fetchEverything()
      const ahora = new Date()
      const hoy = dayOf(ahora, prefs.timezone)
      const nombre = exportFileName(format, areas).replace(/\.(\w+)$/, `-${hoy}.$1`)

      if (format === 'json') {
        const tablas = new Set(areas.flatMap((a) => TABLES[a]))
        const respaldo = {
          app: 'lock-in',
          format_version: JSON_FORMAT_VERSION,
          exported_at: ahora.toISOString(),
          tables: Object.fromEntries(Object.entries(datos).filter(([t]) => tablas.has(t as keyof Everything))),
        }
        downloadText(nombre, JSON.stringify(respaldo, null, 2), 'application/json')
      } else {
        const ctx = { timeZone: prefs.timezone, currencyDecimals: prefs.currency_decimals }
        const archivos = areas
          .flatMap((a) => csvFiles(a, datos, ctx))
          .map(({ file, table }) => ({ name: `${file}.csv`, text: encodeCsv(table.header, table.rows) }))
        const [primero] = archivos
        if (archivos.length === 1 && primero) {
          downloadText(nombre, primero.text, 'text/csv')
        } else {
          const zip = zipFiles(
            archivos.map((a) => ({ name: a.name, text: withBom(a.text, 'text/csv') })),
            hoy,
          )
          downloadBlob(nombre, new Blob([zip], { type: 'application/zip' }))
        }
      }
      saveLastExport(userId, ahora)
      return nombre
    },
  })
}

/** Cuántas filas tiene cada tabla grande, sin traerlas: para mostrar qué se va a descargar. */
export function useExportCounts() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['export-counts', userId],
    enabled: userId !== '',
    staleTime: 0,
    queryFn: async () => {
      const contar = async (
        tabla: 'schedule_blocks' | 'schedule_slots' | 'tasks' | 'workouts' | 'workout_sets' | 'movements',
      ) => {
        const { count, error } = await supabase.from(tabla).select('id', { count: 'exact', head: true })
        if (error) throw error
        return count ?? 0
      }
      const [blocks, slots, tasks, workouts, sets, movements] = await Promise.all([
        contar('schedule_blocks'),
        contar('schedule_slots'),
        contar('tasks'),
        contar('workouts'),
        contar('workout_sets'),
        contar('movements'),
      ])
      return { blocks, slots, tasks, workouts, sets, movements }
    },
  })
}

export type ExportCounts = NonNullable<ReturnType<typeof useExportCounts>['data']>

/** Lo que pesa en promedio una fila en cada formato, en bytes. Es solo para el «≈» de la pantalla. */
const ROW_BYTES: Record<ExportFormat, number> = { csv: 90, json: 420 }

export function estimateBytes(format: ExportFormat, areas: readonly ExportArea[], c: ExportCounts): number {
  const filas: Record<ExportArea, number> = {
    schedule: c.blocks + c.slots,
    tasks: c.tasks,
    gym: c.workouts + c.sets,
    money: c.movements,
    settings: 1,
  }
  // Un piso de 1 KB: los encabezados y lo que no se cuenta.
  return 1024 + areas.reduce((n, a) => n + filas[a] * ROW_BYTES[format], 0)
}
