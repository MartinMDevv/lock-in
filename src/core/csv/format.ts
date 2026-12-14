/**
 * El formato CSV de Lock In, versión 1: qué columnas lleva cada área y cómo
 * se escribe cada dato. Es el mismo para exportar y para importar (D25), y
 * está explicado para personas en `docs/FORMATO_CSV.md`.
 *
 * Pensado para que una persona (o una IA) lo pueda escribir a mano:
 * - Las referencias van por nombre («Vida diaria»), nunca por id.
 * - Montos con punto decimal y sin separador de miles: «12500», «12.50».
 * - Pesos en kilos con punto decimal, sea cual sea la unidad del perfil.
 * - Días 'AAAA-MM-DD', horas 'HH:MM' e instantes con su desfase
 *   ('2026-12-08T13:42:05-03:00'), en la zona del perfil.
 * - Sí y no como «si» y «no».
 *
 * Los ajustes salen en un CSV para leerlos, pero no se importan. Las medidas
 * corporales no tienen CSV: van solo en el JSON.
 */
import { localIso } from '../time/day.ts'

/** Si una columna cambia, sube este número y la importación sigue leyendo los archivos viejos. */
export const CSV_FORMAT_VERSION = 1

export interface CsvContext {
  timeZone: string
  currencyDecimals: number
}

export type MovementKind = 'income' | 'expense' | 'transfer'
export type Measure = 'reps_weight' | 'reps' | 'time'

const KIND: Record<MovementKind, string> = { income: 'ingreso', expense: 'gasto', transfer: 'transferencia' }
const MEASURE: Record<Measure, string> = { reps_weight: 'peso', reps: 'reps', time: 'tiempo' }
const EQUIPMENT: Record<string, string> = { free_weight: 'libre', machine: 'maquina' }
const PRIORITY = ['normal', 'alta', 'urgente'] as const
/** 0 = domingo, como `schedule_slots.weekday`. */
const WEEKDAY = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'] as const

const text = (v: string | null | undefined) => v ?? ''
const num = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v))
const yesNo = (v: boolean) => (v ? 'si' : 'no')
const instant = (v: string | null, tz: string) => (v ? localIso(new Date(v), tz) : '')
/** 'HH:MM:SS' de Postgres a 'HH:MM'. */
const hhmm = (v: string | null) => (v ? v.slice(0, 5) : '')

/** Entero en unidad mínima a texto con punto decimal: 1250 con 2 decimales → «12.50». */
export function minorToPlain(minor: number, decimals: number): string {
  if (decimals === 0) return String(minor)
  const sign = minor < 0 ? '-' : ''
  const abs = Math.abs(minor)
  const unit = 10 ** decimals
  return `${sign}${Math.floor(abs / unit)}.${String(abs % unit).padStart(decimals, '0')}`
}

/** Gramos a kilos con punto decimal y sin ceros de sobra: 82500 → «82.5». */
export function gramsToKg(grams: number): string {
  const kg = Math.floor(grams / 1000)
  const rest = String(grams % 1000).padStart(3, '0').replace(/0+$/, '')
  return rest ? `${kg}.${rest}` : String(kg)
}

function nameOf(names: ReadonlyMap<string, string>, id: string | null): string {
  return id ? (names.get(id) ?? '') : ''
}

const byId = <T extends { id: string }>(rows: readonly T[], label: (row: T) => string) =>
  new Map(rows.map((r) => [r.id, label(r)]))

export interface CsvTable {
  header: readonly string[]
  rows: string[][]
}

// ── Plata ─────────────────────────────────────────────────────────────────

export interface EnvelopeLike {
  id: string
  name: string
}

export interface MovementLike {
  kind: MovementKind
  envelope_from: string | null
  envelope_to: string | null
  amount_minor: number
  note: string | null
  occurred_at: string
  batch_id: string | null
}

export const MOVEMENTS_HEADER = ['fecha', 'tipo', 'monto', 'sobre_origen', 'sobre_destino', 'nota', 'lote'] as const

/** Un movimiento por fila, del más viejo al más nuevo. `lote` agrupa el reparto de un mismo ingreso. */
export function movementsCsv(
  movements: readonly MovementLike[],
  envelopes: readonly EnvelopeLike[],
  ctx: CsvContext,
): CsvTable {
  const names = byId(envelopes, (e) => e.name)
  const rows = [...movements]
    .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))
    .map((m) => [
      instant(m.occurred_at, ctx.timeZone),
      KIND[m.kind],
      minorToPlain(m.amount_minor, ctx.currencyDecimals),
      nameOf(names, m.envelope_from),
      nameOf(names, m.envelope_to),
      text(m.note),
      text(m.batch_id),
    ])
  return { header: MOVEMENTS_HEADER, rows }
}

// ── Tareas ────────────────────────────────────────────────────────────────

export interface CategoryLike {
  id: string
  name: string
  color: string
}

export interface BlockLike {
  id: string
  title: string
  category: string | null
  color: string
  location: string | null
  valid_from: string
  valid_until: string | null
}

export interface TaskLike {
  title: string
  notes: string | null
  category_id: string | null
  schedule_block_id: string | null
  due_on: string | null
  due_time: string | null
  priority: number
  completed_at: string | null
  created_at: string
}

export const TASKS_HEADER = [
  'titulo',
  'notas',
  'categoria',
  'color_categoria',
  'ramo',
  'vence',
  'hora',
  'prioridad',
  'completada',
] as const

/** Una tarea por fila, en el orden en que se crearon. */
export function tasksCsv(
  tasks: readonly TaskLike[],
  categories: readonly CategoryLike[],
  blocks: readonly BlockLike[],
  ctx: CsvContext,
): CsvTable {
  const cats = new Map(categories.map((c) => [c.id, c]))
  const ramos = byId(blocks, (b) => b.title)
  const rows = [...tasks]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((t) => {
      const cat = t.category_id ? cats.get(t.category_id) : undefined
      return [
        t.title,
        text(t.notes),
        cat?.name ?? '',
        cat?.color ?? '',
        nameOf(ramos, t.schedule_block_id),
        text(t.due_on),
        hhmm(t.due_time),
        PRIORITY[t.priority] ?? 'normal',
        instant(t.completed_at, ctx.timeZone),
      ]
    })
  return { header: TASKS_HEADER, rows }
}

// ── Horario ───────────────────────────────────────────────────────────────

export interface SlotLike {
  block_id: string
  weekday: number
  starts_at: string
  ends_at: string
  routine_id: string | null
}

export interface RoutineLike {
  id: string
  name: string
  sort_order: number
  archived_at: string | null
}

export const SCHEDULE_HEADER = [
  'ramo',
  'categoria',
  'color',
  'lugar',
  'desde',
  'hasta',
  'dia',
  'inicio',
  'fin',
  'rutina',
] as const

/**
 * Un horario por fila, repitiendo los datos de su bloque: un ramo del martes
 * y el jueves son dos filas con el mismo nombre. Un bloque sin horarios sale
 * igual, con el día y las horas vacíos, para no perderlo.
 */
export function scheduleCsv(
  blocks: readonly BlockLike[],
  slots: readonly SlotLike[],
  routines: readonly RoutineLike[],
): CsvTable {
  const rutinas = byId(routines, (r) => r.name)
  const rows: string[][] = []
  for (const b of [...blocks].sort((x, y) => x.title.localeCompare(y.title, 'es'))) {
    const block = [b.title, text(b.category), b.color, text(b.location), b.valid_from, text(b.valid_until)]
    const own = slots
      .filter((s) => s.block_id === b.id)
      .sort((x, y) => ((x.weekday + 6) % 7) - ((y.weekday + 6) % 7) || x.starts_at.localeCompare(y.starts_at))
    if (own.length === 0) rows.push([...block, '', '', '', ''])
    for (const s of own) {
      rows.push([
        ...block,
        WEEKDAY[s.weekday] ?? '',
        hhmm(s.starts_at),
        hhmm(s.ends_at),
        nameOf(rutinas, s.routine_id),
      ])
    }
  }
  return { header: SCHEDULE_HEADER, rows }
}

// ── Gimnasio ──────────────────────────────────────────────────────────────

export interface ExerciseLike {
  id: string
  name: string
  measure: Measure
  equipment: string | null
  muscle_group: string | null
}

export interface RoutineExerciseLike {
  routine_id: string
  exercise_id: string
  sort_order: number
  target_sets: number | null
  target_reps: number | null
  target_seconds: number | null
  rest_seconds: number | null
  warmup_sets: number
}

/** Lo que identifica a un ejercicio: con esto la importación lo encuentra o lo crea. */
const exerciseCells = (e: ExerciseLike | undefined) => [
  e?.name ?? '',
  e ? MEASURE[e.measure] : '',
  e?.equipment ? (EQUIPMENT[e.equipment] ?? '') : '',
  text(e?.muscle_group),
]

export const ROUTINES_HEADER = [
  'rutina',
  'archivada',
  'orden',
  'ejercicio',
  'medida',
  'equipo',
  'grupo_muscular',
  'series',
  'reps',
  'segundos',
  'descanso_s',
  'calentamiento',
] as const

/** Un ejercicio de rutina por fila. Una rutina sin ejercicios sale con esas columnas vacías. */
export function routinesCsv(
  routines: readonly RoutineLike[],
  items: readonly RoutineExerciseLike[],
  exercises: readonly ExerciseLike[],
): CsvTable {
  const ejercicios = new Map(exercises.map((e) => [e.id, e]))
  const rows: string[][] = []
  for (const r of [...routines].sort((a, b) => a.sort_order - b.sort_order)) {
    const head = [r.name, yesNo(r.archived_at !== null)]
    const own = items.filter((i) => i.routine_id === r.id).sort((a, b) => a.sort_order - b.sort_order)
    if (own.length === 0) rows.push([...head, '', '', '', '', '', '', '', '', '', ''])
    own.forEach((i, index) => {
      rows.push([
        ...head,
        String(index + 1),
        ...exerciseCells(ejercicios.get(i.exercise_id)),
        num(i.target_sets),
        num(i.target_reps),
        num(i.target_seconds),
        num(i.rest_seconds),
        String(i.warmup_sets),
      ])
    })
  }
  return { header: ROUTINES_HEADER, rows }
}

export interface WorkoutLike {
  id: string
  routine_id: string | null
  started_at: string
  ended_at: string | null
  notes: string | null
}

export interface WorkoutSetLike {
  workout_id: string
  exercise_id: string
  set_index: number
  reps: number | null
  weight_grams: number | null
  duration_seconds: number | null
  rpe: number | null
  is_warmup: boolean
  created_at: string
}

export const WORKOUTS_HEADER = [
  'inicio',
  'fin',
  'rutina',
  'nota',
  'ejercicio',
  'medida',
  'equipo',
  'grupo_muscular',
  'serie',
  'reps',
  'peso_kg',
  'segundos',
  'rpe',
  'calentamiento',
] as const

/**
 * Una serie por fila, repitiendo los datos de su sesión: las filas con el
 * mismo `inicio` son una sesión. Una sesión sin series sale igual, con las
 * columnas de la serie vacías.
 */
export function workoutsCsv(
  workouts: readonly WorkoutLike[],
  sets: readonly WorkoutSetLike[],
  routines: readonly RoutineLike[],
  exercises: readonly ExerciseLike[],
  ctx: CsvContext,
): CsvTable {
  const rutinas = byId(routines, (r) => r.name)
  const ejercicios = new Map(exercises.map((e) => [e.id, e]))
  const rows: string[][] = []
  for (const w of [...workouts].sort((a, b) => a.started_at.localeCompare(b.started_at))) {
    const head = [
      instant(w.started_at, ctx.timeZone),
      instant(w.ended_at, ctx.timeZone),
      nameOf(rutinas, w.routine_id),
      text(w.notes),
    ]
    const own = sets
      .filter((s) => s.workout_id === w.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.set_index - b.set_index)
    if (own.length === 0) rows.push([...head, '', '', '', '', '', '', '', '', '', ''])
    for (const s of own) {
      rows.push([
        ...head,
        ...exerciseCells(ejercicios.get(s.exercise_id)),
        String(s.set_index),
        num(s.reps),
        s.weight_grams === null ? '' : gramsToKg(s.weight_grams),
        num(s.duration_seconds),
        num(s.rpe),
        yesNo(s.is_warmup),
      ])
    }
  }
  return { header: WORKOUTS_HEADER, rows }
}

/** Los ajustes, uno por fila. Los `gym_*` van con su nombre de la base, sin traducir. */
const SETTINGS_HEADER = ['ajuste', 'valor'] as const

const SETTING_NAMES: Record<string, string> = {
  display_name: 'nombre',
  currency: 'moneda',
  timezone: 'zona_horaria',
  weight_unit: 'unidad_peso',
  week_starts_on: 'semana_parte_el',
  theme: 'tema',
}

/** `profile` es la fila de `profiles`: sale lo que la persona eligió, no los ids ni las fechas internas. */
export function settingsCsv(profile: Readonly<Record<string, unknown>> | undefined): CsvTable {
  const value = (key: string, v: unknown): string => {
    if (v === null || v === undefined) return ''
    if (typeof v === 'boolean') return yesNo(v)
    if (key === 'week_starts_on') return WEEKDAY[Number(v)] ?? String(v)
    return String(v)
  }
  const rows = Object.entries(profile ?? {})
    .filter(([k]) => k in SETTING_NAMES || (k.startsWith('gym_') && !k.endsWith('_at')))
    .map(([k, v]) => [SETTING_NAMES[k] ?? k, value(k, v)])
  return { header: SETTINGS_HEADER, rows }
}
