import { addDays, startOfWeek } from '../time/day.ts'
import type { IsoDate } from '../time/day.ts'

/**
 * Los primeros pasos de una cuenta nueva, en el orden en que se ofrecen.
 * Ninguno es obligatorio, y si está hecho se sabe por los datos: no se guarda.
 *
 * Falta «Conectar Google Calendar», que es el primero del diseño: se suma acá
 * cuando la conexión exista (docs/GOOGLE_CALENDAR.md).
 */
export const STEP_IDS = ['import', 'ai', 'task', 'routine', 'envelopes'] as const
export type StepId = (typeof STEP_IDS)[number]

export interface StepsProgress {
  count: number
  total: number
  /** El primero sin hacer; null si están todos. */
  next: StepId | null
}

export function stepsProgress(done: Readonly<Record<StepId, boolean>>): StepsProgress {
  return {
    count: STEP_IDS.filter((id) => done[id]).length,
    total: STEP_IDS.length,
    next: STEP_IDS.find((id) => !done[id]) ?? null,
  }
}

export type TaskWhen = 'today' | 'tomorrow' | 'week' | 'none'

/** Para cuándo queda la primera tarea. «Esta semana» es el último día de la semana de la persona. */
export function dueOnFor(when: TaskWhen, today: IsoDate, weekStartsOn: number): IsoDate | null {
  if (when === 'today') return today
  if (when === 'tomorrow') return addDays(today, 1)
  if (when === 'week') return addDays(startOfWeek(today, weekStartsOn), 6)
  return null
}
