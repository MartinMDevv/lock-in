/**
 * Importar (D25): de las filas de un CSV a lo que se guarda, con un error en
 * español por cada fila que no sirve. No toca la base: la pantalla muestra
 * esto como vista previa y recién al confirmar se guarda.
 *
 * Lee el mismo formato que escribe `format.ts` (`docs/FORMATO_CSV.md`) y es
 * tolerante con lo que hace una planilla al guardarlo:
 * - Columnas en cualquier orden, con mayúsculas, y columnas de más (se avisan
 *   y se ignoran).
 * - Fechas `DD-MM-AAAA` o `DD/MM/AAAA`, como las reescribe Excel en español.
 * - Con separador `;`, montos con coma decimal: `12,50`.
 */
import { startOfDayInstant } from '../time/day.ts'
import type { ParsedCsv } from './parse.ts'
import { looksBroken, uncell } from './parse.ts'
import { MOVEMENTS_HEADER, TASKS_HEADER } from './format.ts'
import type { MovementKind } from './format.ts'

/** Más filas que esto no entran de una vez: el tope por cuenta las rechazaría igual. */
export const MAX_IMPORT_ROWS = 5000

/** Los 10 colores de `tag_color`, como en `components/ui/tag-colors.ts`. */
export const TAG_COLOR_KEYS = ['azul', 'cian', 'verde', 'lima', 'ambar', 'naranja', 'rojo', 'rosa', 'violeta', 'gris'] as const
export type TagColorKey = (typeof TAG_COLOR_KEYS)[number]

export interface RowIssue {
  /** Línea del archivo (el encabezado es la 1). */
  line: number
  message: string
}

export interface ImportResult<T> {
  rows: T[]
  errors: RowIssue[]
  warnings: RowIssue[]
}

export interface ReadContext {
  timeZone: string
  currencyDecimals: number
  /** El separador del archivo: con `;` el monto puede venir con coma decimal. */
  separator: ',' | ';'
}

// ── Celdas ──────────────────────────────────────────────────────────────────

/** Normaliza un nombre para compararlo: sin mayúsculas ni espacios de más. */
export const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es')

/** Un monto positivo a unidad mínima, o un mensaje de error. */
export function readAmount(text: string, decimals: number, separator: ',' | ';'): number | string {
  let t = text.trim()
  if (separator === ';') t = t.replace(',', '.')
  const m = /^(\d{1,13})(?:\.(\d+))?$/.exec(t)
  if (!m) return `Monto «${text}» no válido: va sin $ ni puntos de miles, como 12500 o 12.50`
  const frac = m[2] ?? ''
  if (frac.length > decimals) {
    return decimals === 0
      ? `Monto «${text}» no válido: esta moneda no usa decimales (¿un punto de miles?)`
      : `Monto «${text}» no válido: esta moneda usa ${decimals} decimales`
  }
  const minor = Number(m[1]) * 10 ** decimals + Number(frac.padEnd(decimals, '0') || '0')
  if (minor <= 0) return 'El monto tiene que ser mayor que cero'
  if (!Number.isSafeInteger(minor)) return `Monto «${text}» demasiado grande`
  return minor
}

function validDay(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** 'AAAA-MM-DD', 'DD-MM-AAAA' o 'DD/MM/AAAA' a 'AAAA-MM-DD'; null si no es un día que exista. */
export function readDay(text: string): string | null {
  const t = text.trim()
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  if (m) return validDay(Number(m[1]), Number(m[2]), Number(m[3]))
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(t)
  if (m) return validDay(Number(m[3]), Number(m[2]), Number(m[1]))
  return null
}

/** 'HH:MM' (o 'H:MM', o con segundos) a 'HH:MM'; null si no es una hora. */
export function readTime(text: string): string | null {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

/**
 * Un instante, como ISO en UTC. Acepta:
 * - con desfase o Z: `2026-12-08T13:42:05-03:00` (lo que exporta Lock In);
 * - sin desfase, en la zona del perfil: `2026-12-08 13:42`, `08-12-2026 13:42`;
 * - solo el día: se toma el mediodía, para que ningún desfase lo cambie de día.
 */
export function readInstant(text: string, timeZone: string): string | null {
  const t = text.trim()
  const conZona = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})$/.exec(t)
  if (conZona) {
    if (!readDay(conZona[1] ?? '')) return null
    const ms = Date.parse(t)
    return Number.isNaN(ms) ? null : new Date(ms).toISOString()
  }
  const m = /^(\S+?)(?:[T ](\d{1,2}:\d{2}(?::\d{2})?))?$/.exec(t)
  if (!m) return null
  const day = readDay(m[1] ?? '')
  if (!day) return null
  const time = m[2] === undefined ? '12:00' : readTime(m[2])
  if (!time) return null
  const [h, min] = time.split(':').map(Number)
  return new Date(startOfDayInstant(day, timeZone).getTime() + ((h ?? 0) * 60 + (min ?? 0)) * 60_000).toISOString()
}

// ── Encabezado ──────────────────────────────────────────────────────────────

export interface Columns {
  get: (cells: string[], name: string) => string
}

/** Ubica cada columna por su nombre. Devuelve los errores si falta una obligatoria. */
export function columns(
  csv: ParsedCsv,
  known: readonly string[],
  required: readonly string[],
  out: ImportResult<unknown>,
): Columns | null {
  const index = new Map<string, number>()
  csv.header.forEach((h, i) => {
    if (!index.has(h)) index.set(h, i)
  })
  const faltan = required.filter((c) => !index.has(c))
  if (csv.header.length === 0) {
    out.errors.push({ line: 1, message: 'El archivo está vacío' })
    return null
  }
  if (faltan.length > 0 && looksBroken(csv.header)) {
    out.errors.push({
      line: 1,
      message: 'El archivo se dañó en el camino: otra app le cambió las letras al guardarlo. Pásalo de nuevo dentro de un .zip',
    })
    return null
  }
  if (faltan.length > 0) {
    out.errors.push({
      line: 1,
      // Lo que trae, a la vista: un nombre mal escrito o con un carácter raro se nota al tiro.
      message: `Faltan columnas: ${faltan.join(', ')}. La primera fila tiene que ser: ${known.join(',')}. El archivo trae: ${csv.header.join(',').slice(0, 120)}`,
    })
    return null
  }
  const sobran = csv.header.filter((h) => h !== '' && !known.includes(h))
  if (sobran.length > 0) out.warnings.push({ line: 1, message: `Se ignoran las columnas: ${sobran.join(', ')}` })
  if (csv.rows.length > MAX_IMPORT_ROWS) {
    out.errors.push({ line: 1, message: `Son ${csv.rows.length} filas; de una vez entran hasta ${MAX_IMPORT_ROWS}. Divide el archivo` })
    return null
  }
  return {
    get: (cells, name) => {
      const i = index.get(name)
      return i === undefined ? '' : uncell((cells[i] ?? '').trim())
    },
  }
}

// ── Movimientos ─────────────────────────────────────────────────────────────

export interface NamedEnvelope {
  id: string
  name: string
  archived: boolean
}

export interface MovementDraft {
  line: number
  kind: MovementKind
  amount_minor: number
  envelope_from: string | null
  envelope_to: string | null
  note: string | null
  occurred_at: string
  /** El texto de `lote`: las filas con el mismo comparten `batch_id` al guardar. */
  batchKey: string | null
}

const KIND_OF: Record<string, MovementKind> = { gasto: 'expense', ingreso: 'income', transferencia: 'transfer' }

export interface MovementsResult extends ImportResult<MovementDraft> {
  /** Sobres nombrados en el archivo que no existen: hay que crearlos antes. */
  missingEnvelopes: string[]
}

export function readMovements(csv: ParsedCsv, ctx: ReadContext, envelopes: readonly NamedEnvelope[]): MovementsResult {
  const out: MovementsResult = { rows: [], errors: [], warnings: [], missingEnvelopes: [] }
  const col = columns(csv, MOVEMENTS_HEADER, ['fecha', 'tipo', 'monto', 'sobre_origen', 'sobre_destino'], out)
  if (!col) return out

  // Un nombre lleva al sobre activo si hay uno; si no, al archivado (datos viejos).
  const byName = new Map<string, NamedEnvelope>()
  for (const e of [...envelopes].sort((a, b) => Number(b.archived) - Number(a.archived))) byName.set(nameKey(e.name), e)
  const missing = new Map<string, string>()

  for (const { line, cells } of csv.rows) {
    const fail = (message: string) => out.errors.push({ line, message })
    const tipoText = col.get(cells, 'tipo')
    const kind = KIND_OF[tipoText.toLocaleLowerCase('es')]
    if (!kind) {
      fail(`Tipo «${tipoText}» no válido: va gasto, ingreso o transferencia`)
      continue
    }
    const amount = readAmount(col.get(cells, 'monto'), ctx.currencyDecimals, ctx.separator)
    if (typeof amount === 'string') {
      fail(amount)
      continue
    }
    const occurred = readInstant(col.get(cells, 'fecha'), ctx.timeZone)
    if (!occurred) {
      fail(`Fecha «${col.get(cells, 'fecha')}» no válida: va como 2026-12-08 o 2026-12-08T13:42:05-03:00`)
      continue
    }

    const sobre = (name: string) => {
      if (name === '') return null
      const e = byName.get(nameKey(name))
      if (!e) missing.set(nameKey(name), name)
      return e?.id ?? undefined
    }
    const origenText = col.get(cells, 'sobre_origen')
    const destinoText = col.get(cells, 'sobre_destino')
    const from = sobre(origenText)
    const to = sobre(destinoText)
    if (from === undefined || to === undefined) {
      fail(`No hay un sobre llamado «${from === undefined ? origenText : destinoText}»`)
      continue
    }
    if (kind === 'expense' && (from === null || to !== null)) {
      fail('Un gasto lleva sobre_origen y deja sobre_destino vacío')
      continue
    }
    if (kind === 'income' && (to === null || from !== null)) {
      fail('Un ingreso lleva sobre_destino y deja sobre_origen vacío')
      continue
    }
    if (kind === 'transfer' && (from === null || to === null || from === to)) {
      fail('Una transferencia lleva dos sobres distintos')
      continue
    }
    const note = col.get(cells, 'nota')
    if (note.length > 200) {
      fail('La nota pasa de 200 caracteres')
      continue
    }
    const lote = col.get(cells, 'lote')
    out.rows.push({
      line,
      kind,
      amount_minor: amount,
      envelope_from: from,
      envelope_to: to,
      note: note === '' ? null : note,
      occurred_at: occurred,
      batchKey: lote === '' ? null : lote,
    })
  }
  out.missingEnvelopes = [...missing.values()]
  return out
}

// ── Tareas ──────────────────────────────────────────────────────────────────

export interface NamedCategory {
  id: string
  name: string
}

export interface NamedBlock {
  id: string
  title: string
}

export interface TaskDraft {
  line: number
  title: string
  notes: string | null
  /** Por nombre: al guardar se usa la categoría existente o se crea con `categoryColor`. */
  category: string | null
  categoryColor: TagColorKey
  schedule_block_id: string | null
  due_on: string | null
  due_time: string | null
  priority: 0 | 1 | 2
  completed_at: string | null
}

export interface TasksResult extends ImportResult<TaskDraft> {
  /** Categorías que se van a crear al importar, con su color. */
  newCategories: { name: string; color: TagColorKey }[]
}

const PRIORITY_OF: Record<string, 0 | 1 | 2> = { '': 0, normal: 0, alta: 1, urgente: 2 }

/**
 * `now` es el instante de «completada: si» (una fila puede decir solo que está
 * hecha, sin cuándo).
 */
export function readTasks(
  csv: ParsedCsv,
  ctx: ReadContext,
  categories: readonly NamedCategory[],
  blocks: readonly NamedBlock[],
  now: Date,
): TasksResult {
  const out: TasksResult = { rows: [], errors: [], warnings: [], newCategories: [] }
  const col = columns(csv, TASKS_HEADER, ['titulo'], out)
  if (!col) return out

  const existing = new Set(categories.map((c) => nameKey(c.name)))
  const nuevas = new Map<string, { name: string; color: TagColorKey }>()
  const blockByTitle = new Map(blocks.map((b) => [nameKey(b.title), b.id]))

  for (const { line, cells } of csv.rows) {
    const fail = (message: string) => out.errors.push({ line, message })
    const title = col.get(cells, 'titulo')
    if (title === '' || title.length > 200) {
      fail(title === '' ? 'Falta el título' : 'El título pasa de 200 caracteres')
      continue
    }
    const notes = col.get(cells, 'notas')
    if (notes.length > 2000) {
      fail('Las notas pasan de 2000 caracteres')
      continue
    }

    const category = col.get(cells, 'categoria')
    const colorText = col.get(cells, 'color_categoria').toLocaleLowerCase('es').replace('á', 'a')
    const color = TAG_COLOR_KEYS.find((c) => c === colorText)
    if (colorText !== '' && !color) {
      fail(`Color «${colorText}» no válido: va uno de ${TAG_COLOR_KEYS.join(', ')}`)
      continue
    }
    if (category.length > 40) {
      fail('El nombre de la categoría pasa de 40 caracteres')
      continue
    }
    if (category !== '' && !existing.has(nameKey(category)) && !nuevas.has(nameKey(category))) {
      nuevas.set(nameKey(category), { name: category, color: color ?? 'gris' })
    }

    const ramo = col.get(cells, 'ramo')
    let block: string | null = null
    if (ramo !== '') {
      block = blockByTitle.get(nameKey(ramo)) ?? null
      if (!block) out.warnings.push({ line, message: `No hay un ramo «${ramo}» en el Horario: la tarea queda sin ramo` })
    }

    const venceText = col.get(cells, 'vence')
    const due = venceText === '' ? null : readDay(venceText)
    if (venceText !== '' && !due) {
      fail(`Vence «${venceText}» no válido: va como 2026-12-08`)
      continue
    }
    const horaText = col.get(cells, 'hora')
    const time = horaText === '' ? null : readTime(horaText)
    if (horaText !== '' && !time) {
      fail(`Hora «${horaText}» no válida: va como 14:30`)
      continue
    }
    if (time && !due) {
      fail('Una hora necesita también el día en «vence»')
      continue
    }

    const prioridadText = col.get(cells, 'prioridad').toLocaleLowerCase('es')
    const priority = PRIORITY_OF[prioridadText]
    if (priority === undefined) {
      fail(`Prioridad «${prioridadText}» no válida: va normal, alta o urgente`)
      continue
    }

    const hecha = col.get(cells, 'completada')
    let completed: string | null = null
    if (hecha.toLocaleLowerCase('es') === 'si' || hecha.toLocaleLowerCase('es') === 'sí') completed = now.toISOString()
    else if (hecha !== '' && hecha.toLocaleLowerCase('es') !== 'no') {
      completed = readInstant(hecha, ctx.timeZone)
      if (!completed) {
        fail(`Completada «${hecha}» no válida: va vacía, «si» o el instante en que se completó`)
        continue
      }
    }

    out.rows.push({
      line,
      title,
      notes: notes === '' ? null : notes,
      category: category === '' ? null : category,
      categoryColor: color ?? 'gris',
      schedule_block_id: block,
      due_on: due,
      due_time: time,
      priority,
      completed_at: completed,
    })
  }
  out.newCategories = [...nuevas.values()]
  return out
}
