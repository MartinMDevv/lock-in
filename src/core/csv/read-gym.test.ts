import { describe, expect, it } from 'vitest'
import { encodeCsv } from './csv.ts'
import { ROUTINES_HEADER, routinesCsv, WORKOUTS_HEADER, workoutsCsv } from './format.ts'
import { parseCsv } from './parse.ts'
import { readKg, readRoutines, readWorkouts } from './read-gym.ts'

const TZ = 'America/Santiago'
const CTX = { timeZone: TZ, currencyDecimals: 0, separator: ',' as const }
const EJERCICIOS = [
  { id: 'e1', name: 'Press banca', measure: 'reps_weight' as const, equipment: 'free_weight', muscle_group: 'Pecho', archived: false },
  { id: 'e2', name: 'Plancha', measure: 'time' as const, equipment: null, muscle_group: 'Core', archived: false },
]
const RUTINAS = [{ id: 'r1', name: 'Empuje', sort_order: 0, archived_at: null }]
const RUTINAS_N = RUTINAS.map((r) => ({ id: r.id, name: r.name, archived: false }))

describe('celdas del gimnasio', () => {
  it('kilos a gramos', () => {
    expect(readKg('62.5', ',')).toBe(62500)
    expect(readKg('62,5', ';')).toBe(62500)
    expect(readKg('100', ',')).toBe(100000)
    expect(readKg('', ',')).toBeNull()
    expect(readKg('62,5', ',')).toMatch(/no válido/)
    expect(readKg('1000.5', ',')).toMatch(/fuera de rango/)
  })
})

describe('readRoutines', () => {
  it('lee lo que exporta Lock In: ida y vuelta, sin ejercicios nuevos', () => {
    const items = [
      { routine_id: 'r1', exercise_id: 'e1', sort_order: 0, target_sets: 4, target_reps: 8, target_seconds: null, rest_seconds: 120, warmup_sets: 2 },
      { routine_id: 'r1', exercise_id: 'e2', sort_order: 1, target_sets: 3, target_reps: null, target_seconds: 45, rest_seconds: 60, warmup_sets: 0 },
    ]
    const t = routinesCsv([...RUTINAS, { id: 'r2', name: 'Vacía', sort_order: 1, archived_at: '2026-11-01T00:00:00Z' }], items, EJERCICIOS)
    const r = readRoutines(parseCsv(encodeCsv(t.header, t.rows)), CTX, EJERCICIOS, [])
    expect(r.errors).toEqual([])
    expect(r.newExercises).toEqual([])
    expect(r.rows.map((x) => [x.name, x.archived, x.items.length])).toEqual([['Empuje', false, 2], ['Vacía', true, 0]])
    expect(r.rows[0]?.items[0]).toMatchObject({ exerciseKey: 'press banca', target_sets: 4, target_reps: 8, rest_seconds: 120, warmup_sets: 2 })
    expect(r.rows[0]?.items[1]).toMatchObject({ exerciseKey: 'plancha', target_seconds: 45 })
  })

  it('ejercicios nuevos una sola vez, con la medida del archivo o deducida', () => {
    const csv = 'rutina,ejercicio,medida,equipo,series,reps,segundos\nPierna,Sentadilla,peso,libre,4,8,\nPierna,Wall sit,,,3,,60\nOtra,sentadilla,,,3,10,\n'
    const r = readRoutines(parseCsv(csv), CTX, EJERCICIOS, [])
    expect(r.errors).toEqual([])
    expect(r.newExercises).toEqual([
      { name: 'Sentadilla', measure: 'reps_weight', equipment: 'free_weight', muscle_group: null },
      { name: 'Wall sit', measure: 'time', equipment: null, muscle_group: null },
    ])
  })

  it('manda la columna orden si todas las filas la traen', () => {
    const csv = 'rutina,orden,ejercicio\nA,2,Press banca\nA,1,Plancha\n'
    const r = readRoutines(parseCsv(csv), CTX, EJERCICIOS, [])
    expect(r.rows[0]?.items.map((i) => i.exerciseKey)).toEqual(['plancha', 'press banca'])
  })

  it('avisos y errores por fila', () => {
    const csv = encodeCsv(ROUTINES_HEADER, [
      ['Empuje', 'no', '1', 'Plancha', 'peso', '', '', '3', '', '', '', ''],
      ['B', 'quizas', '', '', '', '', '', '', '', '', '', ''],
      ['C', 'no', '', 'X', 'cardio', '', '', '', '', '', '', ''],
      ['D', 'no', '', 'Y', 'tiempo', 'libre', '', '', '', '', '', ''],
      ['E', 'no', '', 'Press banca', '', '', '', '30', '', '', '', ''],
      ['F', 'no', '', '', '', '', '', '3', '', '', '', ''],
      ['G', 'no', '', 'Press banca', '', '', '', '', '', '', '', '9'],
    ])
    const r = readRoutines(parseCsv(csv), CTX, EJERCICIOS, RUTINAS_N)
    expect(r.errors.map((e) => e.line)).toEqual([3, 4, 5, 6, 7, 8])
    expect(r.warnings.map((w) => w.line)).toEqual([2, 2])
    expect(r.rows.map((x) => x.name)).toEqual(['Empuje'])
  })
})

describe('readWorkouts', () => {
  it('lee lo que exporta Lock In: ida y vuelta', () => {
    const sesiones = [
      { id: 'w1', routine_id: 'r1', started_at: '2026-12-08T22:30:00Z', ended_at: '2026-12-08T23:40:00Z', notes: 'buena' },
      { id: 'w2', routine_id: null, started_at: '2026-12-09T12:00:00Z', ended_at: '2026-12-09T12:30:00Z', notes: null },
    ]
    const series = [
      { workout_id: 'w1', exercise_id: 'e1', set_index: 1, reps: 10, weight_grams: 40000, duration_seconds: null, rpe: null, is_warmup: true, created_at: '2026-12-08T22:31:00Z' },
      { workout_id: 'w1', exercise_id: 'e1', set_index: 2, reps: 8, weight_grams: 62500, duration_seconds: null, rpe: 8, is_warmup: false, created_at: '2026-12-08T22:35:00Z' },
      { workout_id: 'w1', exercise_id: 'e2', set_index: 1, reps: null, weight_grams: null, duration_seconds: 45, rpe: null, is_warmup: false, created_at: '2026-12-08T23:00:00Z' },
    ]
    const t = workoutsCsv(sesiones, series, RUTINAS, EJERCICIOS, { timeZone: TZ, currencyDecimals: 0 })
    const r = readWorkouts(parseCsv(encodeCsv(t.header, t.rows)), CTX, EJERCICIOS, RUTINAS_N)
    expect(r.errors).toEqual([])
    expect(r.warnings).toEqual([])
    expect(r.setCount).toBe(3)
    expect(r.rows[0]).toMatchObject({ started_at: '2026-12-08T22:30:00.000Z', ended_at: '2026-12-08T23:40:00.000Z', routine_id: 'r1', notes: 'buena' })
    expect(r.rows[0]?.sets.map(({ line: _l, ...s }) => s)).toEqual([
      { exerciseKey: 'press banca', set_index: 1, reps: 10, weight_grams: 40000, duration_seconds: null, rpe: null, is_warmup: true },
      { exerciseKey: 'press banca', set_index: 2, reps: 8, weight_grams: 62500, duration_seconds: null, rpe: 8, is_warmup: false },
      { exerciseKey: 'plancha', set_index: 1, reps: null, weight_grams: null, duration_seconds: 45, rpe: null, is_warmup: false },
    ])
    expect(r.rows[1]).toMatchObject({ routine_id: null, sets: [] })
  })

  it('una planilla simple: sin fin, sin número de serie, ejercicio nuevo', () => {
    const csv = 'inicio;ejercicio;reps;peso_kg\n08-12-2026 19:30;Remo;10;40,5\n08-12-2026 19:30;Remo;8;42,5\n'
    const r = readWorkouts(parseCsv(csv), { ...CTX, separator: ';' }, EJERCICIOS, [])
    expect(r.errors).toEqual([])
    expect(r.warnings.map((w) => w.message)).toEqual([expect.stringMatching(/sin «fin»/)])
    expect(r.rows[0]?.ended_at).toBe(r.rows[0]?.started_at)
    expect(r.rows[0]?.sets.map((s) => [s.set_index, s.weight_grams])).toEqual([[1, 40500], [2, 42500]])
    expect(r.newExercises).toEqual([{ name: 'Remo', measure: 'reps_weight', equipment: null, muscle_group: null }])
  })

  it('errores por fila; una sesión con una serie mala no entra', () => {
    const csv = encodeCsv(WORKOUTS_HEADER, [
      ['ayer', '', '', '', 'Press banca', '', '', '', '1', '8', '60', '', '', 'no'],
      ['2026-12-01 10:00', '2026-12-01 09:00', '', '', 'Press banca', '', '', '', '1', '8', '60', '', '', 'no'],
      ['2026-12-02 10:00', '', '', '', 'Press banca', '', '', '', '1', '', '60', '', '', 'no'],
      ['2026-12-03 10:00', '', '', '', 'Press banca', '', '', '', '1', '8', '60', '', '11', 'no'],
      ['2026-12-04 10:00', '', '', '', 'Press banca', '', '', '', '1', '8', '60', '', '', 'no'],
      ['2026-12-04 10:00', '', '', '', '', '', '', '', '2', '8', '60', '', '', 'no'],
      ['2026-12-05 10:00', '', '', '', 'Press banca', '', '', '', '1', '8', '60', '', '', 'no'],
    ])
    const r = readWorkouts(parseCsv(csv), CTX, EJERCICIOS, RUTINAS_N)
    expect(r.errors.map((e) => e.line)).toEqual([2, 3, 4, 5, 7])
    expect(r.rows).toHaveLength(1)
  })
})
