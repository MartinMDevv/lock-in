/**
 * Importar el Gimnasio (D25): `rutinas.csv` y `sesiones.csv`.
 *
 * Los dos nombran los ejercicios por nombre. Si la cuenta no tiene uno, se
 * crea con la `medida`, el `equipo` y el `grupo_muscular` del archivo (o, sin
 * medida, la que se deduce de lo que trae la fila). Los ejercicios creados se
 * quedan aunque se deshaga la importación, como las categorías de tareas: son
 * de la persona, no del archivo.
 */
import type { ParsedCsv } from './parse.ts'
import type { Measure } from './format.ts'
import { ROUTINES_HEADER, WORKOUTS_HEADER } from './format.ts'
import type { Columns, ImportResult, ReadContext } from './read.ts'
import { columns, nameKey, readInstant } from './read.ts'
import type { NamedRoutine } from './read-schedule.ts'
import { plain } from './read-schedule.ts'

export type Equipment = 'free_weight' | 'machine'

export interface NamedExercise {
  id: string
  name: string
  measure: Measure
  archived: boolean
}

export interface NewExercise {
  name: string
  measure: Measure
  equipment: Equipment | null
  muscle_group: string | null
}

const MEASURE_OF: Record<string, Measure> = { peso: 'reps_weight', reps: 'reps', tiempo: 'time' }
const EQUIPMENT_OF: Record<string, Equipment> = { libre: 'free_weight', maquina: 'machine' }

/** Sí / no: `si`, `sí`, `no` o vacío (que es no). Null si no es ninguno. */
export function readYesNo(text: string): boolean | null {
  const t = plain(text)
  if (t === 'si') return true
  if (t === '' || t === 'no') return false
  return null
}

/** Un entero entre `min` y `max`, vacío = null, o un mensaje de error. */
export function readInt(text: string, label: string, min: number, max: number): number | null | string {
  const t = text.trim()
  if (t === '') return null
  if (!/^\d+$/.test(t)) return `${label} «${text}» no válido: va un número entero`
  const n = Number(t)
  if (n < min || n > max) return `${label} «${text}» fuera de rango: va de ${min} a ${max}`
  return n
}

/** Kilos con punto (o con coma si el archivo usa `;`) a gramos, o un mensaje de error. */
export function readKg(text: string, separator: ',' | ';'): number | null | string {
  let t = text.trim()
  if (t === '') return null
  if (separator === ';') t = t.replace(',', '.')
  const m = /^(\d{1,4})(?:\.(\d{1,3}))?$/.exec(t)
  if (!m) return `Peso «${text}» no válido: va en kilos con punto, como 62.5`
  const grams = Number(m[1]) * 1000 + Number((m[2] ?? '').padEnd(3, '0') || '0')
  if (grams > 1_000_000) return `Peso «${text}» fuera de rango: va hasta 1000 kg`
  return grams
}

/**
 * Lleva la cuenta de los ejercicios: encuentra el existente (activo antes que
 * archivado) o anota uno nuevo con lo que dice la primera fila que lo nombra.
 */
class ExerciseResolver {
  private readonly byName = new Map<string, NamedExercise>()
  private readonly created = new Map<string, NewExercise>()

  constructor(existing: readonly NamedExercise[]) {
    for (const e of [...existing].sort((a, b) => Number(b.archived) - Number(a.archived))) {
      this.byName.set(nameKey(e.name), e)
    }
  }

  /**
   * El nombre normalizado del ejercicio de la fila, o un mensaje de error.
   * `guess` es la medida que se deduce de la fila cuando la columna viene vacía.
   */
  resolve(col: Columns, cells: string[], guess: Measure, warn: (message: string) => void): string | { error: string } {
    const name = col.get(cells, 'ejercicio')
    if (name.length > 60) return { error: 'El nombre del ejercicio pasa de 60 caracteres' }
    const medidaText = col.get(cells, 'medida')
    const medida = medidaText === '' ? null : MEASURE_OF[plain(medidaText)]
    if (medida === undefined) return { error: `Medida «${medidaText}» no válida: va peso, reps o tiempo` }
    const equipoText = col.get(cells, 'equipo')
    const equipo = equipoText === '' ? null : EQUIPMENT_OF[plain(equipoText)]
    if (equipo === undefined) return { error: `Equipo «${equipoText}» no válido: va libre, maquina o vacío` }
    const grupo = col.get(cells, 'grupo_muscular')
    if (grupo.length > 40) return { error: 'El grupo muscular pasa de 40 caracteres' }

    const key = nameKey(name)
    const existing = this.byName.get(key)
    if (existing) {
      if (medida !== null && medida !== existing.measure) {
        warn(`«${name}» ya existe con otra medida: se usa la que tiene`)
      }
      return key
    }
    const nuevo = this.created.get(key)
    if (nuevo) return key
    const measure = medida ?? guess
    if (equipo !== null && measure !== 'reps_weight') {
      return { error: 'El equipo solo va con la medida «peso»' }
    }
    this.created.set(key, { name, measure, equipment: equipo, muscle_group: grupo === '' ? null : grupo })
    return key
  }

  get newExercises(): NewExercise[] {
    return [...this.created.values()]
  }
}

/** Una rutina por nombre: la activa si hay una, si no la archivada. */
function routineMap(routines: readonly NamedRoutine[]) {
  const map = new Map<string, string>()
  for (const r of [...routines].sort((a, b) => Number(b.archived) - Number(a.archived))) map.set(nameKey(r.name), r.id)
  return map
}

// ── Rutinas ─────────────────────────────────────────────────────────────────

export interface RoutineItemDraft {
  line: number
  /** Nombre normalizado (`nameKey`): al guardar lleva al ejercicio existente o al creado. */
  exerciseKey: string
  target_sets: number | null
  target_reps: number | null
  target_seconds: number | null
  rest_seconds: number | null
  warmup_sets: number
}

export interface RoutineDraft {
  line: number
  name: string
  archived: boolean
  items: RoutineItemDraft[]
}

export interface RoutinesResult extends ImportResult<RoutineDraft> {
  newExercises: NewExercise[]
}

export function readRoutines(
  csv: ParsedCsv,
  _ctx: ReadContext,
  exercises: readonly NamedExercise[],
  routines: readonly NamedRoutine[],
): RoutinesResult {
  const out: RoutinesResult = { rows: [], errors: [], warnings: [], newExercises: [] }
  const col = columns(csv, ROUTINES_HEADER, ['rutina'], out)
  if (!col) return out

  const resolver = new ExerciseResolver(exercises)
  const existing = routineMap(routines)
  const drafts = new Map<string, RoutineDraft & { orders: (number | null)[] }>()
  const broken = new Set<string>()

  for (const { line, cells } of csv.rows) {
    const fail = (message: string) => out.errors.push({ line, message })
    const name = col.get(cells, 'rutina')
    if (name === '' || name.length > 60) {
      fail(name === '' ? 'Falta el nombre de la rutina' : 'El nombre de la rutina pasa de 60 caracteres')
      continue
    }
    const key = nameKey(name)
    const bad = (message: string) => {
      fail(message)
      broken.add(key)
    }
    const archivedText = col.get(cells, 'archivada')
    const archived = readYesNo(archivedText)
    if (archived === null) {
      bad(`Archivada «${archivedText}» no válida: va si o no`)
      continue
    }

    let draft = drafts.get(key)
    if (!draft) {
      draft = { line, name, archived, items: [], orders: [] }
      drafts.set(key, draft)
      if (existing.has(key)) {
        out.warnings.push({ line, message: `Ya tienes una rutina «${name}»: se crea otra con el mismo nombre` })
      }
    }

    if (col.get(cells, 'ejercicio') === '') {
      const sobra = ['series', 'reps', 'segundos', 'descanso_s', 'medida', 'equipo'].some((c) => col.get(cells, c) !== '')
      if (sobra) bad('La fila trae la meta de un ejercicio pero no dice cuál')
      continue
    }

    const nums = {
      orden: readInt(col.get(cells, 'orden'), 'Orden', 1, 1000),
      series: readInt(col.get(cells, 'series'), 'Series', 1, 20),
      reps: readInt(col.get(cells, 'reps'), 'Reps', 1, 1000),
      segundos: readInt(col.get(cells, 'segundos'), 'Segundos', 1, 86400),
      descanso: readInt(col.get(cells, 'descanso_s'), 'Descanso', 0, 3600),
      calentamiento: readInt(col.get(cells, 'calentamiento'), 'Calentamiento', 0, 4),
    }
    const problema = Object.values(nums).find((v) => typeof v === 'string')
    if (typeof problema === 'string') {
      bad(problema)
      continue
    }
    const n = (v: number | null | string) => (typeof v === 'number' ? v : null)
    const guess: Measure = n(nums.segundos) !== null && n(nums.reps) === null ? 'time' : 'reps_weight'
    const exercise = resolver.resolve(col, cells, guess, (message) => out.warnings.push({ line, message }))
    if (typeof exercise !== 'string') {
      bad(exercise.error)
      continue
    }
    draft.items.push({
      line,
      exerciseKey: exercise,
      target_sets: n(nums.series),
      target_reps: n(nums.reps),
      target_seconds: n(nums.segundos),
      rest_seconds: n(nums.descanso),
      warmup_sets: n(nums.calentamiento) ?? 0,
    })
    draft.orders.push(n(nums.orden))
  }

  for (const [key, d] of drafts) {
    if (broken.has(key)) continue
    // Con `orden` en todas las filas manda ese número; si no, el orden del archivo.
    if (d.orders.every((o) => o !== null)) {
      const withOrder = d.items.map((item, i) => ({ item, o: d.orders[i] ?? 0 }))
      withOrder.sort((a, b) => a.o - b.o)
      d.items = withOrder.map((x) => x.item)
    }
    out.rows.push({ line: d.line, name: d.name, archived: d.archived, items: d.items })
  }
  out.newExercises = resolver.newExercises
  return out
}

// ── Sesiones ────────────────────────────────────────────────────────────────

export interface SetDraft {
  line: number
  exerciseKey: string
  set_index: number
  reps: number | null
  weight_grams: number | null
  duration_seconds: number | null
  rpe: number | null
  is_warmup: boolean
}

export interface WorkoutDraft {
  line: number
  started_at: string
  ended_at: string
  routine_id: string | null
  notes: string | null
  sets: SetDraft[]
}

export interface WorkoutsResult extends ImportResult<WorkoutDraft> {
  newExercises: NewExercise[]
  /** Cuántas series trae en total (las sesiones son `rows`). */
  setCount: number
}

export function readWorkouts(
  csv: ParsedCsv,
  ctx: ReadContext,
  exercises: readonly NamedExercise[],
  routines: readonly NamedRoutine[],
): WorkoutsResult {
  const out: WorkoutsResult = { rows: [], errors: [], warnings: [], newExercises: [], setCount: 0 }
  const col = columns(csv, WORKOUTS_HEADER, ['inicio'], out)
  if (!col) return out

  const resolver = new ExerciseResolver(exercises)
  const routineByName = routineMap(routines)
  const drafts = new Map<string, WorkoutDraft & { finText: string }>()
  const broken = new Set<string>()

  for (const { line, cells } of csv.rows) {
    const fail = (message: string) => out.errors.push({ line, message })
    const inicioText = col.get(cells, 'inicio')
    const started = readInstant(inicioText, ctx.timeZone)
    if (!started) {
      fail(`Inicio «${inicioText}» no válido: va como 2026-12-08 19:30 o 2026-12-08T19:30:00-03:00`)
      continue
    }
    const bad = (message: string) => {
      fail(message)
      broken.add(started)
    }

    let draft = drafts.get(started)
    if (!draft) {
      const finText = col.get(cells, 'fin')
      let ended = started
      if (finText === '') {
        out.warnings.push({ line, message: 'Sesión sin «fin»: se guarda como terminada al empezar' })
      } else {
        const fin = readInstant(finText, ctx.timeZone)
        if (!fin || fin < started) {
          bad(!fin ? `Fin «${finText}» no válido` : '«fin» es antes que «inicio»')
          continue
        }
        ended = fin
      }
      const nota = col.get(cells, 'nota')
      if (nota.length > 2000) {
        bad('La nota pasa de 2000 caracteres')
        continue
      }
      const rutina = col.get(cells, 'rutina')
      let routineId: string | null = null
      if (rutina !== '') {
        routineId = routineByName.get(nameKey(rutina)) ?? null
        if (!routineId) out.warnings.push({ line, message: `No hay una rutina «${rutina}»: queda como sesión libre` })
      }
      draft = { line, started_at: started, ended_at: ended, routine_id: routineId, notes: nota === '' ? null : nota, sets: [], finText }
      drafts.set(started, draft)
    } else if (col.get(cells, 'fin') !== draft.finText) {
      out.warnings.push({ line, message: `El «fin» no coincide con la primera fila de la sesión (línea ${draft.line}): se usa el de esa` })
    }

    if (col.get(cells, 'ejercicio') === '') {
      const sobra = ['serie', 'reps', 'peso_kg', 'segundos', 'rpe'].some((c) => col.get(cells, c) !== '')
      if (sobra) bad('La fila trae una serie pero no dice de qué ejercicio')
      continue
    }

    const serie = readInt(col.get(cells, 'serie'), 'Serie', 1, 100)
    const reps = readInt(col.get(cells, 'reps'), 'Reps', 0, 1000)
    const segundos = readInt(col.get(cells, 'segundos'), 'Segundos', 1, 86400)
    const rpe = readInt(col.get(cells, 'rpe'), 'RPE', 1, 10)
    const peso = readKg(col.get(cells, 'peso_kg'), ctx.separator)
    const problema = [serie, reps, segundos, rpe, peso].find((v) => typeof v === 'string')
    if (typeof problema === 'string') {
      bad(problema)
      continue
    }
    const n = (v: number | null | string) => (typeof v === 'number' ? v : null)
    if (n(reps) === null && n(segundos) === null) {
      bad('Una serie lleva reps o segundos')
      continue
    }
    const calentamientoText = col.get(cells, 'calentamiento')
    const warmup = readYesNo(calentamientoText)
    if (warmup === null) {
      bad(`Calentamiento «${calentamientoText}» no válido: va si o no`)
      continue
    }
    const guess: Measure = n(reps) === null ? 'time' : n(peso) === null ? 'reps' : 'reps_weight'
    const exercise = resolver.resolve(col, cells, guess, (message) => out.warnings.push({ line, message }))
    if (typeof exercise !== 'string') {
      bad(exercise.error)
      continue
    }
    // Sin número de serie: la que sigue de ese ejercicio en la sesión.
    const index = n(serie) ?? draft.sets.filter((s) => s.exerciseKey === exercise).length + 1
    draft.sets.push({
      line,
      exerciseKey: exercise,
      set_index: index,
      reps: n(reps),
      weight_grams: n(peso),
      duration_seconds: n(segundos),
      rpe: n(rpe),
      is_warmup: warmup,
    })
  }

  for (const [key, { finText: _f, ...d }] of drafts) {
    if (broken.has(key)) continue
    out.rows.push(d)
    out.setCount += d.sets.length
  }
  out.newExercises = resolver.newExercises
  return out
}
