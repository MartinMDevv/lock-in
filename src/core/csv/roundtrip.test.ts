/**
 * La prueba de la F6: exportar una cuenta, importar los cinco CSV en una cuenta
 * vacía y que los datos sean iguales. «Vacía» quiere decir que solo tiene lo
 * que el archivo no crea solo: los sobres (D25: se crean a mano antes) y, para
 * el horario y las sesiones, las rutinas que ya entraron con `rutinas.csv`.
 *
 * Se compara por nombre y no por id: la cuenta nueva tiene ids nuevos.
 */
import { describe, expect, it } from 'vitest'
import { encodeCsv } from './csv.ts'
import type { CsvTable } from './format.ts'
import { movementsCsv, routinesCsv, scheduleCsv, tasksCsv, workoutsCsv } from './format.ts'
import { parseCsv } from './parse.ts'
import { readMovements, readTasks } from './read.ts'
import { readRoutines, readWorkouts } from './read-gym.ts'
import { readSchedule } from './read-schedule.ts'

const TZ = 'America/Santiago'
const CSV_CTX = { timeZone: TZ, currencyDecimals: 0 }
const CTX = { ...CSV_CTX, separator: ',' as const }

/** Lo que pasa por un archivo de verdad: texto con BOM y vuelta a leer. */
const throughFile = (t: CsvTable) => parseCsv(encodeCsv(t.header, t.rows))

// ── La cuenta de origen ─────────────────────────────────────────────────────

const sobres = [
  { id: 's1', name: 'Vida diaria' },
  { id: 's2', name: 'Ahorro' },
]
const movimientos = [
  { kind: 'income' as const, amount_minor: 300000, envelope_from: null, envelope_to: 's1', note: null, occurred_at: '2026-12-01T13:00:00.000Z', batch_id: 'b1' },
  { kind: 'income' as const, amount_minor: 100000, envelope_from: null, envelope_to: 's2', note: null, occurred_at: '2026-12-01T13:00:00.000Z', batch_id: 'b1' },
  { kind: 'expense' as const, amount_minor: 4500, envelope_from: 's1', envelope_to: null, note: 'Almuerzo, con "bebida"', occurred_at: '2026-12-03T16:20:00.000Z', batch_id: null },
  { kind: 'transfer' as const, amount_minor: 20000, envelope_from: 's1', envelope_to: 's2', note: '=sobrante', occurred_at: '2026-12-05T22:00:00.000Z', batch_id: null },
]

const categorias = [{ id: 'c1', name: 'Universidad', color: 'violeta' }]
const bloques = [
  { id: 'b1', title: 'Cálculo', category: 'Universidad', color: 'violeta', location: 'Sala 3', valid_from: '2026-08-01', valid_until: '2026-12-15' },
  { id: 'b2', title: 'Gimnasio', category: null, color: 'lima', location: null, valid_from: '2026-08-01', valid_until: null },
]
const tareas = [
  { title: 'Guía 4', notes: 'ejercicios\nimpares', category_id: 'c1', schedule_block_id: 'b1', due_on: '2026-12-10', due_time: '23:59:00', priority: 1, completed_at: null, created_at: '2026-12-01T00:00:00Z' },
  { title: 'Comprar pan', notes: null, category_id: null, schedule_block_id: null, due_on: null, due_time: null, priority: 0, completed_at: '2026-12-08T13:00:00.000Z', created_at: '2026-12-02T00:00:00Z' },
]

const rutinas = [
  { id: 'r1', name: 'Empuje', sort_order: 0, archived_at: null },
  { id: 'r2', name: 'Vieja', sort_order: 1, archived_at: '2026-10-01T00:00:00Z' },
]
const ejercicios = [
  { id: 'e1', name: 'Press banca', measure: 'reps_weight' as const, equipment: 'free_weight', muscle_group: 'Pecho' },
  { id: 'e2', name: 'Plancha', measure: 'time' as const, equipment: null, muscle_group: 'Core' },
  { id: 'e3', name: 'Fondos', measure: 'reps' as const, equipment: null, muscle_group: null },
]
const itemsRutina = [
  { routine_id: 'r1', exercise_id: 'e1', sort_order: 0, target_sets: 4, target_reps: 8, target_seconds: null, rest_seconds: 120, warmup_sets: 2 },
  { routine_id: 'r1', exercise_id: 'e3', sort_order: 1, target_sets: 3, target_reps: 12, target_seconds: null, rest_seconds: 90, warmup_sets: 0 },
  { routine_id: 'r1', exercise_id: 'e2', sort_order: 2, target_sets: 3, target_reps: null, target_seconds: 45, rest_seconds: 60, warmup_sets: 0 },
]
const horarios = [
  { block_id: 'b1', weekday: 2, starts_at: '08:30:00', ends_at: '10:00:00', routine_id: null },
  { block_id: 'b1', weekday: 4, starts_at: '08:30:00', ends_at: '10:00:00', routine_id: null },
  { block_id: 'b2', weekday: 1, starts_at: '19:30:00', ends_at: '21:00:00', routine_id: 'r1' },
]
const sesiones = [
  { id: 'w1', routine_id: 'r1', started_at: '2026-12-07T22:30:00.000Z', ended_at: '2026-12-07T23:40:00.000Z', notes: 'buena' },
  { id: 'w2', routine_id: null, started_at: '2026-12-09T12:00:00.000Z', ended_at: '2026-12-09T12:20:00.000Z', notes: null },
]
const series = [
  { workout_id: 'w1', exercise_id: 'e1', set_index: 1, reps: 10, weight_grams: 40000, duration_seconds: null, rpe: null, is_warmup: true, created_at: '2026-12-07T22:31:00Z' },
  { workout_id: 'w1', exercise_id: 'e1', set_index: 2, reps: 8, weight_grams: 62500, duration_seconds: null, rpe: 8, is_warmup: false, created_at: '2026-12-07T22:35:00Z' },
  { workout_id: 'w1', exercise_id: 'e3', set_index: 1, reps: 12, weight_grams: null, duration_seconds: null, rpe: null, is_warmup: false, created_at: '2026-12-07T22:50:00Z' },
  { workout_id: 'w1', exercise_id: 'e2', set_index: 1, reps: null, weight_grams: null, duration_seconds: 45, rpe: null, is_warmup: false, created_at: '2026-12-07T23:00:00Z' },
  { workout_id: 'w2', exercise_id: 'e3', set_index: 1, reps: 15, weight_grams: 5000, duration_seconds: null, rpe: 7, is_warmup: false, created_at: '2026-12-09T12:05:00Z' },
]

// ── La cuenta nueva: otros ids ──────────────────────────────────────────────

const sobresNuevos = [
  { id: 'S-a', name: 'Vida diaria', archived: false },
  { id: 'S-b', name: 'Ahorro', archived: false },
]
const nombreSobre = (id: string | null) =>
  id === null ? null : (sobres.find((s) => s.id === id)?.name ?? null)
const nombreSobreNuevo = (id: string | null) =>
  id === null ? null : (sobresNuevos.find((s) => s.id === id)?.name ?? null)

describe('exportar → importar en una cuenta vacía devuelve lo mismo', () => {
  it('movimientos, con el reparto en un mismo lote', () => {
    const r = readMovements(throughFile(movementsCsv(movimientos, sobres, CSV_CTX)), CTX, sobresNuevos)
    expect(r.errors).toEqual([])
    expect(
      r.rows.map((m) => [m.kind, m.amount_minor, nombreSobreNuevo(m.envelope_from), nombreSobreNuevo(m.envelope_to), m.note, m.occurred_at]),
    ).toEqual(
      movimientos.map((m) => [m.kind, m.amount_minor, nombreSobre(m.envelope_from), nombreSobre(m.envelope_to), m.note, m.occurred_at]),
    )
    // Las dos filas del ingreso siguen juntas; el gasto no tiene lote.
    expect(r.rows[0]?.batchKey).not.toBeNull()
    expect(r.rows[0]?.batchKey).toBe(r.rows[1]?.batchKey)
    expect(r.rows[2]?.batchKey).toBeNull()
  })

  it('horario, rutinas, tareas y sesiones, en el orden en que se importan', () => {
    // 1. Rutinas: crean los ejercicios que faltan.
    const rr = readRoutines(throughFile(routinesCsv(rutinas, itemsRutina, ejercicios)), CTX, [], [])
    expect(rr.errors).toEqual([])
    // Se crean en el orden en que aparecen en las rutinas.
    expect(rr.newExercises).toEqual(
      ['e1', 'e3', 'e2'].map((id) => {
        const e = ejercicios.find((x) => x.id === id)
        return { name: e?.name, measure: e?.measure, equipment: e?.equipment, muscle_group: e?.muscle_group }
      }),
    )
    expect(rr.rows.map((r) => [r.name, r.archived, r.items.map((i) => i.exerciseKey)])).toEqual([
      ['Empuje', false, ['press banca', 'fondos', 'plancha']],
      ['Vieja', true, []],
    ])
    expect(rr.rows[0]?.items.map(({ line: _l, exerciseKey: _k, ...meta }) => meta)).toEqual(
      itemsRutina.map(({ routine_id: _r, exercise_id: _e, sort_order: _s, ...meta }) => meta),
    )

    // Lo que la cuenta nueva tiene después de importar las rutinas.
    const rutinasNuevas = [
      { id: 'R-a', name: 'Empuje', archived: false },
      { id: 'R-b', name: 'Vieja', archived: true },
    ]
    const ejerciciosNuevos = rr.newExercises.map((e, i) => ({ id: `E-${i}`, name: e.name, measure: e.measure, archived: false }))

    // 2. Horario, que nombra la rutina.
    const rh = readSchedule(throughFile(scheduleCsv(bloques, horarios, rutinas)), CTX, rutinasNuevas, [], '2026-12-09')
    expect(rh.errors).toEqual([])
    expect(rh.warnings).toEqual([])
    expect(rh.rows.map(({ line: _l, slots, ...b }) => ({ ...b, slots: slots.map(({ line: _s, ...s }) => s) }))).toEqual(
      bloques.map(({ id, ...b }) => ({
        ...b,
        slots: horarios
          .filter((s) => s.block_id === id)
          .map((s) => ({
            weekday: s.weekday,
            starts_at: s.starts_at.slice(0, 5),
            ends_at: s.ends_at.slice(0, 5),
            routine_id: s.routine_id === null ? null : 'R-a',
          })),
      })),
    )

    // 3. Tareas, que nombran ramos del horario recién importado.
    const bloquesNuevos = [
      { id: 'B-a', title: 'Cálculo' },
      { id: 'B-b', title: 'Gimnasio' },
    ]
    const rt = readTasks(throughFile(tasksCsv(tareas, categorias, bloques, CSV_CTX)), CTX, [], bloquesNuevos, new Date())
    expect(rt.errors).toEqual([])
    expect(rt.newCategories).toEqual([{ name: 'Universidad', color: 'violeta' }])
    expect(rt.rows.map(({ line: _l, categoryColor: _c, ...t }) => t)).toEqual([
      { title: 'Guía 4', notes: 'ejercicios\nimpares', category: 'Universidad', schedule_block_id: 'B-a', due_on: '2026-12-10', due_time: '23:59', priority: 1, completed_at: null },
      { title: 'Comprar pan', notes: null, category: null, schedule_block_id: null, due_on: null, due_time: null, priority: 0, completed_at: '2026-12-08T13:00:00.000Z' },
    ])

    // 4. Sesiones: los ejercicios ya existen, no se crea ninguno.
    const rw = readWorkouts(throughFile(workoutsCsv(sesiones, series, rutinas, ejercicios, CSV_CTX)), CTX, ejerciciosNuevos, rutinasNuevas)
    expect(rw.errors).toEqual([])
    expect(rw.warnings).toEqual([])
    expect(rw.newExercises).toEqual([])
    expect(rw.rows.map((w) => [w.started_at, w.ended_at, w.routine_id, w.notes])).toEqual([
      ['2026-12-07T22:30:00.000Z', '2026-12-07T23:40:00.000Z', 'R-a', 'buena'],
      ['2026-12-09T12:00:00.000Z', '2026-12-09T12:20:00.000Z', null, null],
    ])
    const nombreEjercicio = (id: string) => ejercicios.find((e) => e.id === id)?.name.toLocaleLowerCase('es')
    expect(rw.rows.flatMap((w) => w.sets.map(({ line: _l, ...s }) => s))).toEqual(
      series.map((s) => ({
        exerciseKey: nombreEjercicio(s.exercise_id),
        set_index: s.set_index,
        reps: s.reps,
        weight_grams: s.weight_grams,
        duration_seconds: s.duration_seconds,
        rpe: s.rpe,
        is_warmup: s.is_warmup,
      })),
    )
  })
})
