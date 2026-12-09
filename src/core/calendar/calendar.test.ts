import { describe, expect, it } from 'vitest'
import { eventToSlotChange, firstWeekday, paletteToGoogleColor, resolveConflict, slotToEvent, taskToEvent } from './calendar.ts'

const TZ = 'America/Santiago'
const BLOQUE = {
  title: 'Cálculo',
  location: 'Sala 3',
  color: 'violeta' as const,
  valid_from: '2026-08-03', // lunes
  valid_until: '2026-12-15' as string | null,
}
const SLOT = { id: 'slot-1', weekday: 2, starts_at: '08:30:00', ends_at: '10:00:00' }

describe('slotToEvent', () => {
  it('evento semanal desde la primera clase, con hora local, zona y color', () => {
    expect(slotToEvent(BLOQUE, SLOT, TZ)).toEqual({
      summary: 'Cálculo',
      location: 'Sala 3',
      colorId: '3',
      start: { dateTime: '2026-08-04T08:30:00', timeZone: TZ },
      end: { dateTime: '2026-08-04T10:00:00', timeZone: TZ },
      // Fin del 15-dic en Santiago (verano, -03) = 16-dic 02:59:59 UTC.
      recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20261216T025959Z'],
      extendedProperties: { private: { lockin: 'slot', id: 'slot-1' } },
    })
  })

  it('el UNTIL respeta el horario de invierno (-04)', () => {
    const e = slotToEvent({ ...BLOQUE, valid_until: '2026-07-10' , valid_from: '2026-03-02' }, SLOT, TZ)
    expect(e?.recurrence).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20260711T035959Z'])
  })

  it('sin valid_until se repite para siempre; el domingo es SU; la rutina va en la descripción', () => {
    const e = slotToEvent({ ...BLOQUE, valid_until: null, location: null }, { ...SLOT, weekday: 0 }, TZ, 'Piernas')
    expect(e?.recurrence).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=SU'])
    expect(e?.start).toEqual({ dateTime: '2026-08-09T08:30:00', timeZone: TZ })
    expect(e?.description).toBe('Rutina: Piernas')
    expect(e).not.toHaveProperty('location')
  })

  it('null si el bloque termina antes de la primera clase', () => {
    expect(slotToEvent({ ...BLOQUE, valid_from: '2026-08-05', valid_until: '2026-08-10' }, SLOT, TZ)).toBeNull()
  })

  it('primer día de la semana pedida, contando el mismo día', () => {
    expect(firstWeekday('2026-08-04', 2)).toBe('2026-08-04')
    expect(firstWeekday('2026-08-05', 2)).toBe('2026-08-11')
  })
})

describe('taskToEvent', () => {
  const TAREA = { id: 't1', title: 'Entregar informe', notes: null, due_on: '2026-12-10', due_time: null, completed_at: null }

  it('de día completo sin hora', () => {
    expect(taskToEvent(TAREA, TZ)).toEqual({
      summary: 'Entregar informe',
      start: { date: '2026-12-10' },
      end: { date: '2026-12-11' },
      extendedProperties: { private: { lockin: 'task', id: 't1' } },
    })
  })

  it('con hora: 30 minutos, aunque cruce la medianoche', () => {
    expect(taskToEvent({ ...TAREA, due_time: '14:00:00' }, TZ)?.end).toEqual({ dateTime: '2026-12-10T14:30:00', timeZone: TZ })
    const tarde = taskToEvent({ ...TAREA, due_time: '23:45:00', notes: 'con anexos' }, TZ)
    expect(tarde?.start).toEqual({ dateTime: '2026-12-10T23:45:00', timeZone: TZ })
    expect(tarde?.end).toEqual({ dateTime: '2026-12-11T00:15:00', timeZone: TZ })
    expect(tarde?.description).toBe('con anexos')
  })

  it('null sin fecha o completada', () => {
    expect(taskToEvent({ ...TAREA, due_on: null }, TZ)).toBeNull()
    expect(taskToEvent({ ...TAREA, completed_at: '2026-12-09T12:00:00Z' }, TZ)).toBeNull()
  })
})

describe('eventToSlotChange', () => {
  const ACTUAL = { block: { title: 'Cálculo', location: 'Sala 3' }, slot: SLOT }
  const evento = (start: string, end: string, extra = {}) => ({
    id: 'g1',
    status: 'confirmed' as const,
    summary: 'Cálculo',
    location: 'Sala 3',
    start: { dateTime: start },
    end: { dateTime: end },
    ...extra,
  })

  it('sin cambios que Lock In guarde', () => {
    expect(eventToSlotChange(evento('2026-08-04T08:30:00-04:00', '2026-08-04T10:00:00-04:00'), ACTUAL, TZ)).toEqual({ kind: 'none' })
  })

  it('movió la serie al jueves y cambió la sala: solo lo que cambió', () => {
    const r = eventToSlotChange(
      evento('2026-12-17T09:00:00-03:00', '2026-12-17T10:30:00-03:00', { location: 'Sala 5' }),
      ACTUAL,
      TZ,
    )
    expect(r).toEqual({ kind: 'update', change: { block: { location: 'Sala 5' }, slot: { weekday: 4, starts_at: '09:00', ends_at: '10:30' } } })
  })

  it('la hora se lee en la zona del perfil aunque Google mande UTC', () => {
    expect(eventToSlotChange(evento('2026-12-15T11:30:00Z', '2026-12-15T13:00:00Z'), ACTUAL, TZ)).toEqual({ kind: 'none' })
  })

  it('una clase movida aparte, la serie borrada y lo que el Horario no puede guardar', () => {
    expect(eventToSlotChange(evento('2026-12-15T09:00:00-03:00', '2026-12-15T10:00:00-03:00', { recurringEventId: 'g1' }), ACTUAL, TZ)).toEqual({ kind: 'exception' })
    expect(eventToSlotChange({ id: 'g1', status: 'cancelled' }, ACTUAL, TZ)).toEqual({ kind: 'deleted' })
    expect(eventToSlotChange({ id: 'g1_x', status: 'cancelled', recurringEventId: 'g1' }, ACTUAL, TZ)).toEqual({ kind: 'exception' })
    expect(eventToSlotChange({ id: 'g1', start: { date: '2026-12-15' }, end: { date: '2026-12-16' } }, ACTUAL, TZ).kind).toBe('unsupported')
    expect(eventToSlotChange(evento('2026-12-15T23:00:00-03:00', '2026-12-16T01:00:00-03:00'), ACTUAL, TZ).kind).toBe('unsupported')
  })

  it('un título vacío en Google no borra el del bloque', () => {
    expect(eventToSlotChange(evento('2026-12-15T08:30:00-03:00', '2026-12-15T10:00:00-03:00', { summary: '  ' }), ACTUAL, TZ)).toEqual({ kind: 'none' })
  })
})

describe('resolveConflict', () => {
  const SYNC = '2026-12-09T12:00:00Z'
  it('solo cambió un lado: manda ese, sin aviso', () => {
    expect(resolveConflict({ lockinUpdatedAt: '2026-12-09T11:00:00Z', googleUpdatedAt: '2026-12-09T11:30:00Z', lastSyncedAt: SYNC })).toEqual({ winner: 'none', conflict: false })
    expect(resolveConflict({ lockinUpdatedAt: '2026-12-09T13:00:00Z', googleUpdatedAt: '2026-12-09T11:30:00Z', lastSyncedAt: SYNC })).toEqual({ winner: 'lockin', conflict: false })
    expect(resolveConflict({ lockinUpdatedAt: '2026-12-09T11:00:00Z', googleUpdatedAt: '2026-12-09T13:00:00Z', lastSyncedAt: SYNC })).toEqual({ winner: 'google', conflict: false })
  })

  it('cambiaron los dos: gana el último, con aviso; empate a favor de Lock In', () => {
    expect(resolveConflict({ lockinUpdatedAt: '2026-12-09T13:00:00Z', googleUpdatedAt: '2026-12-09T14:00:00Z', lastSyncedAt: SYNC })).toEqual({ winner: 'google', conflict: true })
    expect(resolveConflict({ lockinUpdatedAt: '2026-12-09T14:00:00Z', googleUpdatedAt: '2026-12-09T14:00:00Z', lastSyncedAt: SYNC })).toEqual({ winner: 'lockin', conflict: true })
  })
})

describe('paletteToGoogleColor', () => {
  it('las 10 claves tienen un color de Google distinto', () => {
    const claves = ['azul', 'cian', 'verde', 'lima', 'ambar', 'naranja', 'rojo', 'rosa', 'violeta', 'gris'] as const
    const colores = claves.map(paletteToGoogleColor)
    expect(new Set(colores).size).toBe(10)
    expect(colores.every((c) => Number(c) >= 1 && Number(c) <= 11)).toBe(true)
  })
})
