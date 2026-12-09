import { describe, expect, it } from 'vitest'
import { compareMonths, gymMonths } from './monthly.ts'
import type { Measure } from './gym.ts'

const TZ = 'America/Santiago'
const serie = (w: string, e: string, cuando: string, reps: number | null, peso: number | null, extra: { seg?: number; cal?: boolean } = {}) => ({
  workout_id: w,
  exercise_id: e,
  reps,
  weight_grams: peso,
  duration_seconds: extra.seg ?? null,
  is_warmup: extra.cal ?? false,
  created_at: cuando,
})
const MEDIDAS = new Map<string, Measure>([
  ['banca', 'reps_weight'],
  ['fondos', 'reps'],
  ['plancha', 'time'],
  ['remo', 'reps_weight'],
])

const SERIES = [
  // Noviembre
  serie('w1', 'banca', '2026-11-10T22:00:00Z', 8, 60000),
  serie('w1', 'banca', '2026-11-10T22:05:00Z', 6, 60000),
  serie('w1', 'fondos', '2026-11-10T22:20:00Z', 12, null),
  serie('w1', 'remo', '2026-11-10T22:30:00Z', 10, 50000),
  // Diciembre
  serie('w2', 'banca', '2026-12-02T22:00:00Z', 10, 40000, { cal: true }),
  serie('w2', 'banca', '2026-12-02T22:05:00Z', 8, 62500),
  serie('w3', 'banca', '2026-12-07T22:05:00Z', 9, 62500),
  serie('w3', 'fondos', '2026-12-07T22:20:00Z', 12, null),
  serie('w3', 'plancha', '2026-12-07T22:30:00Z', null, null, { seg: 45 }),
  // Un ejercicio que ya no está en el catálogo
  serie('w3', 'borrado', '2026-12-07T22:40:00Z', 5, 10000),
]

describe('compareMonths', () => {
  const r = compareMonths(SERIES, MEDIDAS, TZ, '2026-12-01', '2026-11-01')

  it('los de este mes primero, de más series a menos; al final los que quedaron sin hacer', () => {
    expect(r.map((x) => [x.exerciseId, x.trend])).toEqual([
      ['banca', 'up'],
      ['fondos', 'same'],
      ['plancha', 'new'],
      ['remo', 'idle'],
    ])
  })

  it('peso más alto, reps con ese peso, volumen y sesiones, sin el calentamiento', () => {
    const banca = r[0]
    expect(banca?.current).toEqual({
      sessions: 2,
      workingSets: 2,
      totalReps: 17,
      topWeightGrams: 62500,
      repsAtTop: 9,
      bestScore: 62500 * (1 + 9 / 30),
      volumeGrams: 62500 * 17,
    })
    expect(banca?.previous).toMatchObject({ sessions: 1, workingSets: 2, topWeightGrams: 60000, repsAtTop: 8 })
    // 1RM 81 250 g contra 76 000 g: +6,9 %.
    expect(banca?.changeBp).toBe(691)
  })

  it('sin un mes no hay cambio', () => {
    expect(r[2]?.changeBp).toBeNull()
    expect(r[3]?.current).toBeNull()
  })
})

describe('gymMonths', () => {
  it('sesiones, series efectivas y volumen por mes; los meses vacíos en cero', () => {
    expect(gymMonths(SERIES, TZ, ['2026-10-01', '2026-11-01', '2026-12-01'])).toEqual([
      { month: '2026-10-01', workouts: 0, workingSets: 0, volumeGrams: 0 },
      { month: '2026-11-01', workouts: 1, workingSets: 4, volumeGrams: 60000 * 14 + 50000 * 10 },
      { month: '2026-12-01', workouts: 2, workingSets: 5, volumeGrams: 62500 * 17 + 10000 * 5 },
    ])
  })
})
