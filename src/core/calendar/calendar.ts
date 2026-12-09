/**
 * Google Calendar (D38), la parte pura: traducir el Horario y las tareas a
 * eventos de Google, leer de vuelta los cambios de una serie y decidir quién
 * gana en un conflicto. La usan la app y las Edge Functions (Deno importa
 * este mismo archivo). Diseño en `docs/GOOGLE_CALENDAR.md`, secciones 3, 4 y 6.
 *
 * Los eventos se escriben con hora local y `timeZone` (no en UTC): así Google
 * mueve solo la clase de las 8:30 cuando Chile cambia de horario, y sigue
 * siendo a las 8:30.
 */
import { addDays, dayOf, minutesOfDay, minutesToTime, startOfDayInstant, timeToMinutes, weekdayOf } from '../time/day.ts'
import type { IsoDate } from '../time/day.ts'

/** Las 10 claves de `tag_color`. */
export type TagColor = 'azul' | 'cian' | 'verde' | 'lima' | 'ambar' | 'naranja' | 'rojo' | 'rosa' | 'violeta' | 'gris'

/**
 * La clave de la paleta al color de evento de Google más parecido (`colorId`
 * de 1 a 11: Lavanda, Salvia, Uva, Flamenco, Plátano, Mandarina, Pavo real,
 * Grafito, Arándano, Albahaca, Tomate).
 */
const GOOGLE_COLOR: Record<TagColor, string> = {
  azul: '9', // Arándano
  cian: '7', // Pavo real
  verde: '10', // Albahaca
  lima: '2', // Salvia
  ambar: '5', // Plátano
  naranja: '6', // Mandarina
  rojo: '11', // Tomate
  rosa: '4', // Flamenco
  violeta: '3', // Uva
  gris: '8', // Grafito
}

export function paletteToGoogleColor(tag: TagColor): string {
  return GOOGLE_COLOR[tag]
}

/** 0 = domingo, como `schedule_slots.weekday`. */
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const

// ── Lo que se manda a Google ────────────────────────────────────────────────

/** Un momento de un evento: con hora (local + zona) o de día completo. */
export type EventTime = { dateTime: string; timeZone: string } | { date: IsoDate }

/** El cuerpo de `events.insert` / `events.update`, con lo que Lock In usa. */
export interface GoogleEventBody {
  summary: string
  location?: string
  description?: string
  colorId?: string
  start: EventTime
  end: EventTime
  recurrence?: string[]
  /** Para reconocer el evento al leerlo de vuelta, aunque se pierda el enlace. */
  extendedProperties: { private: { lockin: 'slot' | 'task'; id: string } }
}

export interface BlockLike {
  title: string
  location: string | null
  color: TagColor
  valid_from: IsoDate
  valid_until: IsoDate | null
}

export interface SlotLike {
  id: string
  weekday: number
  /** 'HH:MM' o 'HH:MM:SS', como sale de Postgres. */
  starts_at: string
  ends_at: string
}

/** El primer día desde `from` (incluido) que cae en `weekday`. */
export function firstWeekday(from: IsoDate, weekday: number): IsoDate {
  return addDays(from, (weekday - weekdayOf(from) + 7) % 7)
}

/** 'AAAA-MM-DDTHH:MM:00', la hora local sin desfase que Google lee junto a `timeZone`. */
const localDateTime = (day: IsoDate, time: string) => `${day}T${time.slice(0, 5)}:00`

/** Un instante en el formato básico UTC de iCalendar: 20261215T235959Z. */
function icalUtc(instant: Date): string {
  return instant.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

/**
 * Un horario del bloque como evento que se repite cada semana. La repetición
 * termina al final de `valid_until` en la zona del perfil (RFC 5545 pide
 * UNTIL en UTC cuando el inicio lleva zona). Null si el bloque termina antes
 * de que caiga la primera clase: no hay nada que escribir.
 *
 * `routineName` va en la descripción cuando el horario tiene rutina (D22).
 */
export function slotToEvent(
  block: BlockLike,
  slot: SlotLike,
  timeZone: string,
  routineName: string | null = null,
): GoogleEventBody | null {
  const primero = firstWeekday(block.valid_from, slot.weekday)
  if (block.valid_until !== null && primero > block.valid_until) return null
  let rrule = `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[slot.weekday]}`
  if (block.valid_until !== null) {
    const finDelDia = new Date(startOfDayInstant(addDays(block.valid_until, 1), timeZone).getTime() - 1000)
    rrule += `;UNTIL=${icalUtc(finDelDia)}`
  }
  return {
    summary: block.title,
    ...(block.location ? { location: block.location } : {}),
    ...(routineName ? { description: `Rutina: ${routineName}` } : {}),
    colorId: paletteToGoogleColor(block.color),
    start: { dateTime: localDateTime(primero, slot.starts_at), timeZone },
    end: { dateTime: localDateTime(primero, slot.ends_at), timeZone },
    recurrence: [rrule],
    extendedProperties: { private: { lockin: 'slot', id: slot.id } },
  }
}

export interface TaskLike {
  id: string
  title: string
  notes: string | null
  due_on: IsoDate | null
  due_time: string | null
  completed_at: string | null
}

/** Cuánto dura en el calendario una tarea con hora: la hora marca el plazo, no una reunión. */
export const TASK_MINUTES = 30

/**
 * Una tarea con fecha como evento: de día completo, o de 30 minutos si tiene
 * hora. Null si no tiene fecha o ya está completada (al completarla se borra
 * del calendario, sección 3).
 */
export function taskToEvent(task: TaskLike, timeZone: string): GoogleEventBody | null {
  if (task.due_on === null || task.completed_at !== null) return null
  const base = {
    summary: task.title,
    ...(task.notes ? { description: task.notes } : {}),
    extendedProperties: { private: { lockin: 'task' as const, id: task.id } },
  }
  if (task.due_time === null) {
    return { ...base, start: { date: task.due_on }, end: { date: addDays(task.due_on, 1) } }
  }
  // 23:45 + 30 min termina al otro día.
  const fin = timeToMinutes(task.due_time.slice(0, 5)) + TASK_MINUTES
  const finDia = fin >= 1440 ? addDays(task.due_on, 1) : task.due_on
  return {
    ...base,
    start: { dateTime: localDateTime(task.due_on, task.due_time), timeZone },
    end: { dateTime: localDateTime(finDia, minutesToTime(fin % 1440)), timeZone },
  }
}

// ── Lo que vuelve de Google ─────────────────────────────────────────────────

/** Lo que Lock In lee de un evento de `events.list`. */
export interface GoogleEvent {
  id: string
  status?: 'confirmed' | 'tentative' | 'cancelled'
  summary?: string
  location?: string
  /** Con desfase: '2026-12-15T08:30:00-03:00'. */
  start?: { dateTime?: string; date?: string }
  end?: { dateTime?: string; date?: string }
  /** Solo en una clase movida aparte: el id de la serie. */
  recurringEventId?: string
  /** RFC 3339, cuándo cambió por última vez en Google. */
  updated?: string
}

export interface SlotChange {
  block: { title?: string; location?: string | null }
  slot: { weekday?: number; starts_at?: string; ends_at?: string }
}

export type EventReading =
  /** Cambió la serie: lo que hay que cambiar en el bloque y su horario. */
  | { kind: 'update'; change: SlotChange }
  /** Nada que Lock In guarde cambió (por ejemplo, el color o la descripción). */
  | { kind: 'none' }
  /** Una sola clase movida: queda solo en Google (el Horario es semanal). */
  | { kind: 'exception' }
  /** Borró la serie: Lock In no borra, marca el bloque (sección 4). */
  | { kind: 'deleted' }
  /** Algo que el Horario no puede guardar: de día completo o que cruza la medianoche. */
  | { kind: 'unsupported'; reason: string }

/**
 * Qué significa para el Horario un cambio de la serie hecho en Google. Compara
 * contra lo que Lock In tiene; solo devuelve lo que cambió.
 */
export function eventToSlotChange(
  event: GoogleEvent,
  current: { block: Pick<BlockLike, 'title' | 'location'>; slot: SlotLike },
  timeZone: string,
): EventReading {
  if (event.status === 'cancelled') return event.recurringEventId ? { kind: 'exception' } : { kind: 'deleted' }
  if (event.recurringEventId) return { kind: 'exception' }
  const inicio = event.start?.dateTime
  const termino = event.end?.dateTime
  if (!inicio || !termino) return { kind: 'unsupported', reason: 'El evento quedó de día completo' }
  const a = new Date(inicio)
  const b = new Date(termino)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return { kind: 'unsupported', reason: 'Hora no válida' }
  const dia = dayOf(a, timeZone)
  if (dayOf(b, timeZone) !== dia || b <= a) {
    return { kind: 'unsupported', reason: 'El evento cruza la medianoche' }
  }

  const change: SlotChange = { block: {}, slot: {} }
  const titulo = (event.summary ?? '').trim()
  if (titulo !== '' && titulo !== current.block.title) change.block.title = titulo.slice(0, 80)
  const lugar = (event.location ?? '').trim() || null
  if (lugar !== current.block.location) change.block.location = lugar === null ? null : lugar.slice(0, 120)
  const weekday = weekdayOf(dia)
  if (weekday !== current.slot.weekday) change.slot.weekday = weekday
  const desde = minutesToTime(minutesOfDay(a, timeZone))
  const hasta = minutesToTime(minutesOfDay(b, timeZone))
  if (desde !== current.slot.starts_at.slice(0, 5)) change.slot.starts_at = desde
  if (hasta !== current.slot.ends_at.slice(0, 5)) change.slot.ends_at = hasta

  const vacio = Object.keys(change.block).length === 0 && Object.keys(change.slot).length === 0
  return vacio ? { kind: 'none' } : { kind: 'update', change }
}

// ── Conflictos ──────────────────────────────────────────────────────────────

export interface ConflictInput {
  /** `updated_at` del bloque o del horario en Lock In (el más nuevo de los dos). */
  lockinUpdatedAt: string
  /** `updated` del evento en Google. */
  googleUpdatedAt: string
  /** Cuándo se sincronizó por última vez ese enlace (`calendar_links.synced_at`). */
  lastSyncedAt: string
}

export interface ConflictResult {
  /** Qué lado manda: lo que dice ese lado se copia al otro. `none` = nadie cambió. */
  winner: 'lockin' | 'google' | 'none'
  /** Cambió en los dos lados: el que pierde deja un aviso con lo que decía. */
  conflict: boolean
}

/**
 * Gana el último cambio (sección 4). Si solo un lado cambió desde la última
 * sincronía, manda ese lado sin aviso; si cambiaron los dos, manda el más
 * nuevo y queda el aviso. Con la misma hora exacta gana Lock In: es la fuente
 * del Horario.
 */
export function resolveConflict({ lockinUpdatedAt, googleUpdatedAt, lastSyncedAt }: ConflictInput): ConflictResult {
  const sync = Date.parse(lastSyncedAt)
  const lockin = Date.parse(lockinUpdatedAt)
  const google = Date.parse(googleUpdatedAt)
  const cambioLockin = lockin > sync
  const cambioGoogle = google > sync
  if (!cambioLockin && !cambioGoogle) return { winner: 'none', conflict: false }
  if (cambioLockin && !cambioGoogle) return { winner: 'lockin', conflict: false }
  if (!cambioLockin && cambioGoogle) return { winner: 'google', conflict: false }
  return { winner: google > lockin ? 'google' : 'lockin', conflict: true }
}
