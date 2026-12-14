import { describe, expect, it } from 'vitest'
import {
  gramsToKg,
  minorToPlain,
  movementsCsv,
  routinesCsv,
  scheduleCsv,
  settingsCsv,
  tasksCsv,
  workoutsCsv,
} from './format.ts'
import type { ExerciseLike, RoutineLike } from './format.ts'

const CLP = { timeZone: 'America/Santiago', currencyDecimals: 0 }
const USD = { timeZone: 'America/Santiago', currencyDecimals: 2 }

describe('montos y pesos', () => {
  it('escribe la unidad mínima con punto decimal y sin miles', () => {
    expect(minorToPlain(12500, 0)).toBe('12500')
    expect(minorToPlain(1250, 2)).toBe('12.50')
    expect(minorToPlain(5, 2)).toBe('0.05')
    expect(minorToPlain(-1250, 2)).toBe('-12.50')
  })

  it('escribe los gramos en kilos sin ceros de sobra', () => {
    expect(gramsToKg(82500)).toBe('82.5')
    expect(gramsToKg(60000)).toBe('60')
    expect(gramsToKg(1250)).toBe('1.25')
    expect(gramsToKg(7)).toBe('0.007')
  })
})

describe('movementsCsv', () => {
  const sobres = [
    { id: 'a', name: 'Vida diaria' },
    { id: 'b', name: 'Ahorro' },
  ]

  it('una fila por movimiento, del más viejo al más nuevo, con los sobres por nombre', () => {
    const { header, rows } = movementsCsv(
      [
        {
          kind: 'expense',
          envelope_from: 'a',
          envelope_to: null,
          amount_minor: 4500,
          note: 'Almuerzo',
          occurred_at: '2026-12-08T16:42:00Z',
          batch_id: null,
        },
        {
          kind: 'transfer',
          envelope_from: 'a',
          envelope_to: 'b',
          amount_minor: 1000,
          note: null,
          occurred_at: '2026-12-01T12:00:00Z',
          batch_id: 'lote-1',
        },
      ],
      sobres,
      CLP,
    )
    expect(header).toEqual(['fecha', 'tipo', 'monto', 'sobre_origen', 'sobre_destino', 'nota', 'lote'])
    expect(rows).toEqual([
      ['2026-12-01T09:00:00-03:00', 'transferencia', '1000', 'Vida diaria', 'Ahorro', '', 'lote-1'],
      ['2026-12-08T13:42:00-03:00', 'gasto', '4500', 'Vida diaria', '', 'Almuerzo', ''],
    ])
  })

  it('usa los decimales de la moneda', () => {
    const { rows } = movementsCsv(
      [
        {
          kind: 'income',
          envelope_from: null,
          envelope_to: 'b',
          amount_minor: 1250,
          note: null,
          occurred_at: '2026-12-01T12:00:00Z',
          batch_id: null,
        },
      ],
      sobres,
      USD,
    )
    expect(rows[0]?.[2]).toBe('12.50')
  })
})

describe('tasksCsv', () => {
  it('lleva la categoría con su color, el ramo por nombre y la prioridad en palabras', () => {
    const { rows } = tasksCsv(
      [
        {
          title: 'Informe',
          notes: null,
          category_id: 'c',
          schedule_block_id: 'r',
          due_on: '2026-12-10',
          due_time: '23:59:00',
          priority: 2,
          completed_at: '2026-12-09T03:00:00Z',
          created_at: '2026-12-01T00:00:00Z',
        },
        {
          title: 'Comprar pan',
          notes: 'integral',
          category_id: null,
          schedule_block_id: null,
          due_on: null,
          due_time: null,
          priority: 0,
          completed_at: null,
          created_at: '2026-11-30T00:00:00Z',
        },
      ],
      [{ id: 'c', name: 'U', color: 'azul' }],
      [{ id: 'r', title: 'Cálculo', category: null, color: 'azul', location: null, valid_from: '2026-08-01', valid_until: null }],
      CLP,
    )
    expect(rows).toEqual([
      ['Comprar pan', 'integral', '', '', '', '', '', 'normal', ''],
      ['Informe', '', 'U', 'azul', 'Cálculo', '2026-12-10', '23:59', 'urgente', '2026-12-09T00:00:00-03:00'],
    ])
  })
})

const rutinas: RoutineLike[] = [
  { id: 'r2', name: 'Pierna', sort_order: 2, archived_at: '2026-11-01T00:00:00Z' },
  { id: 'r1', name: 'Torso', sort_order: 1, archived_at: null },
]
const ejercicios: ExerciseLike[] = [
  { id: 'e1', name: 'Press banca', measure: 'reps_weight', equipment: 'free_weight', muscle_group: 'pecho' },
  { id: 'e2', name: 'Plancha', measure: 'time', equipment: null, muscle_group: null },
]

describe('scheduleCsv', () => {
  it('una fila por horario, lunes primero, y el bloque sin horarios no se pierde', () => {
    const bloques = [
      { id: 'b1', title: 'Gimnasio', category: null, color: 'lima', location: null, valid_from: '2026-08-01', valid_until: null },
      { id: 'b2', title: 'Cálculo', category: 'clase', color: 'azul', location: 'Sala 3', valid_from: '2026-08-01', valid_until: '2026-12-15' },
      { id: 'b3', title: 'Taller', category: null, color: 'gris', location: null, valid_from: '2026-08-01', valid_until: null },
    ]
    const { rows } = scheduleCsv(
      bloques,
      [
        { block_id: 'b1', weekday: 0, starts_at: '10:00:00', ends_at: '11:00:00', routine_id: 'r1' },
        { block_id: 'b1', weekday: 1, starts_at: '19:30:00', ends_at: '20:30:00', routine_id: null },
        { block_id: 'b2', weekday: 4, starts_at: '08:30:00', ends_at: '10:00:00', routine_id: null },
      ],
      rutinas,
    )
    expect(rows).toEqual([
      ['Cálculo', 'clase', 'azul', 'Sala 3', '2026-08-01', '2026-12-15', 'jueves', '08:30', '10:00', ''],
      ['Gimnasio', '', 'lima', '', '2026-08-01', '', 'lunes', '19:30', '20:30', ''],
      ['Gimnasio', '', 'lima', '', '2026-08-01', '', 'domingo', '10:00', '11:00', 'Torso'],
      ['Taller', '', 'gris', '', '2026-08-01', '', '', '', '', ''],
    ])
  })
})

describe('routinesCsv', () => {
  it('un ejercicio por fila en el orden de la rutina, y la rutina vacía sale igual', () => {
    const { rows } = routinesCsv(
      rutinas,
      [
        { routine_id: 'r1', exercise_id: 'e2', sort_order: 5, target_sets: 3, target_reps: null, target_seconds: 45, rest_seconds: 60, warmup_sets: 0 },
        { routine_id: 'r1', exercise_id: 'e1', sort_order: 1, target_sets: 4, target_reps: 8, target_seconds: null, rest_seconds: 120, warmup_sets: 2 },
      ],
      ejercicios,
    )
    expect(rows).toEqual([
      ['Torso', 'no', '1', 'Press banca', 'peso', 'libre', 'pecho', '4', '8', '', '120', '2'],
      ['Torso', 'no', '2', 'Plancha', 'tiempo', '', '', '3', '', '45', '60', '0'],
      ['Pierna', 'si', '', '', '', '', '', '', '', '', '', ''],
    ])
  })
})

describe('workoutsCsv', () => {
  it('una serie por fila con los datos de su sesión, y la sesión sin series sale igual', () => {
    const { rows } = workoutsCsv(
      [
        { id: 'w1', routine_id: 'r1', started_at: '2026-12-07T22:00:00Z', ended_at: '2026-12-07T23:10:00Z', notes: null },
        { id: 'w0', routine_id: null, started_at: '2026-12-01T22:00:00Z', ended_at: null, notes: 'corta' },
      ],
      [
        { workout_id: 'w1', exercise_id: 'e1', set_index: 2, reps: 8, weight_grams: 62500, duration_seconds: null, rpe: 8, is_warmup: false, created_at: '2026-12-07T22:20:00Z' },
        { workout_id: 'w1', exercise_id: 'e1', set_index: 1, reps: 10, weight_grams: 40000, duration_seconds: null, rpe: null, is_warmup: true, created_at: '2026-12-07T22:10:00Z' },
        { workout_id: 'w1', exercise_id: 'e2', set_index: 1, reps: null, weight_grams: null, duration_seconds: 45, rpe: null, is_warmup: false, created_at: '2026-12-07T22:40:00Z' },
      ],
      rutinas,
      ejercicios,
      CLP,
    )
    const sesion = ['2026-12-07T19:00:00-03:00', '2026-12-07T20:10:00-03:00', 'Torso', '']
    expect(rows).toEqual([
      ['2026-12-01T19:00:00-03:00', '', '', 'corta', '', '', '', '', '', '', '', '', '', ''],
      [...sesion, 'Press banca', 'peso', 'libre', 'pecho', '1', '10', '40', '', '', 'si'],
      [...sesion, 'Press banca', 'peso', 'libre', 'pecho', '2', '8', '62.5', '', '8', 'no'],
      [...sesion, 'Plancha', 'tiempo', '', '', '1', '', '', '45', '', 'no'],
    ])
  })
})

describe('settingsCsv', () => {
  it('saca lo que la persona eligió, sin ids ni fechas internas', () => {
    const { header, rows } = settingsCsv({
      id: 'usuario-1',
      display_name: 'Persona',
      week_starts_on: 1,
      theme: 'dark',
      gym_show_rpe: false,
      gym_rest_seconds: 90,
      gym_welcome_seen_at: '2026-01-01T00:00:00Z',
      created_at: '2026-01-01T00:00:00Z',
    })
    expect(header).toEqual(['ajuste', 'valor'])
    expect(rows).toEqual([
      ['nombre', 'Persona'],
      ['semana_parte_el', 'lunes'],
      ['tema', 'dark'],
      ['gym_show_rpe', 'no'],
      ['gym_rest_seconds', '90'],
    ])
  })
})
