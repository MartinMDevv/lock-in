import { useMutation } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { downloadText } from '@/lib/download'
import { dayOf } from '@/core/time/day'
import { encodeCsv } from '@/core/csv/csv'
import {
  movementsCsv,
  routinesCsv,
  scheduleCsv,
  tasksCsv,
  workoutsCsv,
} from '@/core/csv/format'
import type { CsvContext, CsvTable } from '@/core/csv/format'
import { usePrefs } from './profile'

/**
 * Exportar (D25): cada área en CSV, con el formato que lee la importación,
 * y todo en un solo JSON. Lo pide el navegador con la sesión de la persona,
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

/** Lo que se puede descargar. Los CSV usan el mismo nombre de área que `imports.area`. */
export const EXPORTS = [
  { id: 'movements', file: 'movimientos', label: 'Plata', detail: 'Gastos, ingresos y transferencias' },
  { id: 'tasks', file: 'tareas', label: 'Tareas', detail: 'Pendientes y completadas, con su categoría' },
  { id: 'schedule', file: 'horario', label: 'Horario', detail: 'Bloques con sus días y horas' },
  { id: 'routines', file: 'rutinas', label: 'Rutinas', detail: 'Cada rutina con sus ejercicios' },
  { id: 'workouts', file: 'sesiones', label: 'Sesiones', detail: 'Cada serie de cada entrenamiento' },
  { id: 'json', file: 'respaldo', label: 'Todo en un archivo', detail: 'JSON con todas tus tablas y ajustes' },
] as const

export type ExportId = (typeof EXPORTS)[number]['id']

function buildCsv(id: Exclude<ExportId, 'json'>, d: Everything, ctx: CsvContext): CsvTable {
  switch (id) {
    case 'movements':
      return movementsCsv(d.movements, d.envelopes, ctx)
    case 'tasks':
      return tasksCsv(d.tasks, d.task_categories, d.schedule_blocks, ctx)
    case 'schedule':
      return scheduleCsv(d.schedule_blocks, d.schedule_slots, d.routines)
    case 'routines':
      return routinesCsv(d.routines, d.routine_exercises, d.exercises)
    case 'workouts':
      return workoutsCsv(d.workouts, d.workout_sets, d.routines, d.exercises, ctx)
  }
}

/** Descarga un archivo de la lista. Devuelve cuántas filas llevó, para el aviso. */
export function useExport() {
  const prefs = usePrefs()
  return useMutation({
    mutationFn: async (id: ExportId): Promise<number> => {
      const datos = await fetchEverything()
      const hoy = dayOf(new Date(), prefs.timezone)
      const file = EXPORTS.find((e) => e.id === id)?.file ?? id

      if (id === 'json') {
        const respaldo = {
          app: 'lock-in',
          format_version: JSON_FORMAT_VERSION,
          exported_at: new Date().toISOString(),
          tables: datos,
        }
        downloadText(`lock-in-${file}-${hoy}.json`, JSON.stringify(respaldo, null, 2), 'application/json')
        return Object.values(datos).reduce((n, rows) => n + rows.length, 0)
      }

      const { header, rows } = buildCsv(id, datos, {
        timeZone: prefs.timezone,
        currencyDecimals: prefs.currency_decimals,
      })
      downloadText(`lock-in-${file}-${hoy}.csv`, encodeCsv(header, rows), 'text/csv')
      return rows.length
    },
  })
}
