import { dayOf, startOfMonth } from '../time/day.ts'
import type { IsoDate } from '../time/day.ts'
import type { Measure, SetLike } from './gym.ts'
import { recordScore } from './v2.ts'

/**
 * El gimnasio por mes (F8, «dashboards con historial por mes»): pedido del
 * autor, «peso y repeticiones del mes pasado contra este». Todo sale de las
 * series (D6); el calentamiento no cuenta. Una serie es del mes en que se
 * hizo (`created_at`) en la zona del perfil, como en el resto del gimnasio.
 */

export interface MonthSetLike extends SetLike {
  exercise_id: string
}

export interface MonthStats {
  /** En cuántas sesiones distintas apareció. */
  sessions: number
  workingSets: number
  totalReps: number
  /** El peso más alto que se movió (0 sin peso). */
  topWeightGrams: number
  /** Las repeticiones de la mejor serie con ese peso. */
  repsAtTop: number
  /** La mejor serie según la medida: 1RM estimado, reps o segundos (`recordScore`). */
  bestScore: number
  /** Volumen: Σ peso × reps, en gramos. 0 sin peso. */
  volumeGrams: number
}

export type MonthTrend = 'up' | 'same' | 'down' | 'new' | 'idle'

export interface ExerciseMonthComparison {
  exerciseId: string
  measure: Measure
  current: MonthStats | null
  previous: MonthStats | null
  /**
   * up/down/same: la mejor serie de este mes contra la del anterior.
   * new: lo hiciste este mes y no el anterior. idle: el anterior sí, este no.
   */
  trend: MonthTrend
  /** Cambio de la mejor serie en puntos base; null si falta un mes. */
  changeBp: number | null
}

const monthOf = (s: SetLike, timeZone: string) => startOfMonth(dayOf(new Date(s.created_at), timeZone))

function statsOf(sets: readonly SetLike[], measure: Measure): MonthStats | null {
  const efectivas = sets.filter((s) => !s.is_warmup)
  if (efectivas.length === 0) return null
  const st: MonthStats = {
    sessions: new Set(efectivas.map((s) => s.workout_id)).size,
    workingSets: efectivas.length,
    totalReps: 0,
    topWeightGrams: 0,
    repsAtTop: 0,
    bestScore: 0,
    volumeGrams: 0,
  }
  for (const s of efectivas) {
    const reps = s.reps ?? 0
    const peso = s.weight_grams ?? 0
    st.totalReps += reps
    st.volumeGrams += peso * reps
    if (peso > st.topWeightGrams || (peso === st.topWeightGrams && reps > st.repsAtTop)) {
      st.topWeightGrams = peso
      st.repsAtTop = reps
    }
    st.bestScore = Math.max(st.bestScore, recordScore(s, measure))
  }
  return st
}

/**
 * Cada ejercicio hecho en `month` o en el mes anterior, comparados. Primero
 * los de este mes, de los más hechos a los menos; al final los que quedaron
 * sin hacer. Un ejercicio sin medida en `measures` (borrado del catálogo) se
 * deja fuera.
 */
export function compareMonths<T extends MonthSetLike>(
  sets: readonly T[],
  measures: ReadonlyMap<string, Measure>,
  timeZone: string,
  month: IsoDate,
  previous: IsoDate,
): ExerciseMonthComparison[] {
  const porEjercicio = new Map<string, { current: T[]; previous: T[] }>()
  for (const s of sets) {
    const m = monthOf(s, timeZone)
    if (m !== month && m !== previous) continue
    const g = porEjercicio.get(s.exercise_id) ?? { current: [], previous: [] }
    ;(m === month ? g.current : g.previous).push(s)
    porEjercicio.set(s.exercise_id, g)
  }
  const out: ExerciseMonthComparison[] = []
  for (const [exerciseId, g] of porEjercicio) {
    const measure = measures.get(exerciseId)
    if (!measure) continue
    const current = statsOf(g.current, measure)
    const prev = statsOf(g.previous, measure)
    if (!current && !prev) continue
    let trend: MonthTrend
    let changeBp: number | null = null
    if (!prev) trend = 'new'
    else if (!current) trend = 'idle'
    else {
      changeBp = prev.bestScore === 0 ? null : Math.round(((current.bestScore - prev.bestScore) * 10_000) / prev.bestScore)
      // Menos de 1 % es ruido de redondeo del 1RM: cuenta como igual.
      trend = changeBp === null || Math.abs(changeBp) < 100 ? 'same' : changeBp > 0 ? 'up' : 'down'
    }
    out.push({ exerciseId, measure, current, previous: prev, trend, changeBp })
  }
  return out.sort(
    (a, b) =>
      Number(b.current !== null) - Number(a.current !== null) ||
      (b.current?.workingSets ?? b.previous?.workingSets ?? 0) - (a.current?.workingSets ?? a.previous?.workingSets ?? 0) ||
      a.exerciseId.localeCompare(b.exerciseId),
  )
}

export interface GymMonth {
  month: IsoDate
  /** Sesiones con al menos una serie efectiva. */
  workouts: number
  workingSets: number
  volumeGrams: number
}

/**
 * El resumen de cada mes de `months` (en el orden dado): sesiones, series y
 * volumen. Un mes sin entrenar sale en cero.
 */
export function gymMonths(sets: readonly SetLike[], timeZone: string, months: readonly IsoDate[]): GymMonth[] {
  const porMes = new Map(months.map((month) => [month, { month, ids: new Set<string>(), workingSets: 0, volumeGrams: 0 }]))
  for (const s of sets) {
    if (s.is_warmup) continue
    const g = porMes.get(monthOf(s, timeZone))
    if (!g) continue
    g.ids.add(s.workout_id)
    g.workingSets++
    g.volumeGrams += (s.weight_grams ?? 0) * (s.reps ?? 0)
  }
  return months.map((month) => {
    const g = porMes.get(month)!
    return { month, workouts: g.ids.size, workingSets: g.workingSets, volumeGrams: g.volumeGrams }
  })
}
