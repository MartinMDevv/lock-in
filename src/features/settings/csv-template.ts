import { encodeCsv } from '@/core/csv/csv'
import { movementsCsv, routinesCsv, scheduleCsv, tasksCsv, workoutsCsv } from '@/core/csv/format'
import type { CsvTable } from '@/core/csv/format'
import type { ImportArea } from './import'

/**
 * La plantilla de Importar: solo el encabezado, sacado del mismo código que
 * exporta, para que no se puedan desalinear. Sin filas de ejemplo: alguien
 * terminaría importándolas.
 */
export function templateCsv(area: ImportArea): string {
  const ctx = { timeZone: 'UTC', currencyDecimals: 0 }
  const tabla: Record<ImportArea, () => CsvTable> = {
    movements: () => movementsCsv([], [], ctx),
    tasks: () => tasksCsv([], [], [], ctx),
    schedule: () => scheduleCsv([], [], []),
    routines: () => routinesCsv([], [], []),
    workouts: () => workoutsCsv([], [], [], [], ctx),
  }
  return encodeCsv(tabla[area]().header, [])
}
