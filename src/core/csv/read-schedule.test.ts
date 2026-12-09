import { describe, expect, it } from 'vitest'
import { encodeCsv } from './csv.ts'
import { SCHEDULE_HEADER, scheduleCsv } from './format.ts'
import { parseCsv } from './parse.ts'
import { readColor, readSchedule } from './read-schedule.ts'

const CTX = { timeZone: 'America/Santiago', currencyDecimals: 0, separator: ',' as const }
const HOY = '2026-12-09'
const RUTINAS = [
  { id: 'r1', name: 'Piernas', archived: false },
  { id: 'r0', name: 'Piernas', archived: true },
]

describe('readSchedule', () => {
  it('lee lo que exporta Lock In: ida y vuelta', () => {
    const bloques = [
      { id: 'b1', title: 'Cálculo', category: 'Universidad', color: 'violeta', location: 'Sala 3', valid_from: '2026-08-01', valid_until: '2026-12-15' },
      { id: 'b2', title: 'Gimnasio', category: null, color: 'lima', location: null, valid_from: '2026-08-01', valid_until: null },
      { id: 'b3', title: 'Sin horario', category: null, color: 'gris', location: null, valid_from: '2026-08-01', valid_until: null },
    ]
    const horarios = [
      { block_id: 'b1', weekday: 2, starts_at: '08:30:00', ends_at: '10:00:00', routine_id: null },
      { block_id: 'b1', weekday: 4, starts_at: '08:30:00', ends_at: '10:00:00', routine_id: null },
      { block_id: 'b2', weekday: 1, starts_at: '19:30:00', ends_at: '21:00:00', routine_id: 'r1' },
    ]
    const t = scheduleCsv(bloques, horarios, [{ id: 'r1', name: 'Piernas', sort_order: 0, archived_at: null }])
    const r = readSchedule(parseCsv(encodeCsv(t.header, t.rows)), CTX, RUTINAS, [], HOY)
    expect(r.errors).toEqual([])
    expect(r.warnings).toEqual([])
    expect(r.rows.map((b) => ({ ...b, line: 0, slots: b.slots.map((s) => ({ ...s, line: 0 })) }))).toEqual([
      {
        line: 0, title: 'Cálculo', category: 'Universidad', color: 'violeta', location: 'Sala 3', valid_from: '2026-08-01', valid_until: '2026-12-15',
        slots: [
          { line: 0, weekday: 2, starts_at: '08:30', ends_at: '10:00', routine_id: null },
          { line: 0, weekday: 4, starts_at: '08:30', ends_at: '10:00', routine_id: null },
        ],
      },
      {
        line: 0, title: 'Gimnasio', category: null, color: 'lima', location: null, valid_from: '2026-08-01', valid_until: null,
        slots: [{ line: 0, weekday: 1, starts_at: '19:30', ends_at: '21:00', routine_id: 'r1' }],
      },
      { line: 0, title: 'Sin horario', category: null, color: 'gris', location: null, valid_from: '2026-08-01', valid_until: null, slots: [] },
    ])
  })

  it('basta el ramo; días con tilde y mayúscula; desde = hoy y color azul por defecto', () => {
    const r = readSchedule(parseCsv('Ramo,Dia,Inicio,Fin\nInglés,Miércoles,9:00,10:30\ninglés,SÁBADO,9:00,10:30\n'), CTX, [], [], HOY)
    expect(r.errors).toEqual([])
    expect(r.rows).toHaveLength(1)
    expect(r.rows[0]).toMatchObject({ title: 'Inglés', color: 'azul', valid_from: HOY, valid_until: null })
    expect(r.rows[0]?.slots.map((s) => s.weekday)).toEqual([3, 6])
  })

  it('avisos: rutina que no está, ramo que ya existe, datos que no coinciden, horario repetido', () => {
    const csv = encodeCsv(SCHEDULE_HEADER, [
      ['Física', '', 'rojo', '', '', '', 'lunes', '10:00', '11:00', 'Brazos'],
      ['Física', '', 'verde', '', '', '', 'lunes', '10:00', '11:00', ''],
    ])
    const r = readSchedule(parseCsv(csv), CTX, RUTINAS, ['física'], HOY)
    expect(r.errors).toEqual([])
    expect(r.warnings.map((w) => w.line)).toEqual([2, 2, 3, 3])
    expect(r.rows[0]?.color).toBe('rojo')
    expect(r.rows[0]?.slots).toHaveLength(1)
    expect(r.rows[0]?.slots[0]?.routine_id).toBeNull()
  })

  it('errores por fila; un bloque con una fila mala no entra', () => {
    const csv = encodeCsv(SCHEDULE_HEADER, [
      ['', '', '', '', '', '', '', '', '', ''],
      ['A', '', 'fucsia', '', '', '', '', '', '', ''],
      ['B', '', '', '', '2026-08-01', '2026-07-01', '', '', '', ''],
      ['C', '', '', '', '', '', 'feriado', '10:00', '11:00', ''],
      ['D', '', '', '', '', '', 'lunes', '11:00', '10:00', ''],
      ['E', '', '', '', '', '', '', '', '', 'Piernas'],
      ['F', '', '', '', '', '', 'lunes', '10:00', '11:00', ''],
      ['F', '', '', '', '', '', 'martes', '25:00', '26:00', ''],
      ['G', '', '', '', '', '', 'lunes', '10:00', '11:00', ''],
    ])
    const r = readSchedule(parseCsv(csv), CTX, RUTINAS, [], HOY)
    expect(r.errors.map((e) => e.line)).toEqual([3, 4, 5, 6, 7, 9])
    expect(r.rows.map((b) => b.title)).toEqual(['G'])
  })

  it('colores con tilde', () => {
    expect(readColor('Ámbar')).toBe('ambar')
    expect(readColor('fucsia')).toBeNull()
  })
})
