/**
 * Importar el Horario (D25): de `horario.csv` a bloques con sus horarios.
 *
 * El archivo trae un horario por fila y repite los datos del bloque: las filas
 * con el mismo `ramo` son un solo bloque. Los datos del bloque se toman de su
 * primera fila; si otra fila dice algo distinto, es aviso y manda la primera.
 */
import type { ParsedCsv } from './parse.ts'
import { SCHEDULE_HEADER } from './format.ts'
import type { ImportResult, ReadContext, TagColorKey } from './read.ts'
import { columns, nameKey, readDay, readTime, TAG_COLOR_KEYS } from './read.ts'

/** 0 = domingo, como `schedule_slots.weekday`. Con y sin tilde. */
const WEEKDAY_OF: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
}

/** Quita tildes y mayúsculas: «Miércoles» → «miercoles», «Ámbar» → «ambar». */
export const plain = (text: string) =>
  text
    .trim()
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

/** Una de las 10 claves de color, o null si no es ninguna. */
export function readColor(text: string): TagColorKey | null {
  const t = plain(text)
  return TAG_COLOR_KEYS.find((c) => c === t) ?? null
}

export interface NamedRoutine {
  id: string
  name: string
  archived: boolean
}

export interface SlotDraft {
  line: number
  weekday: number
  starts_at: string
  ends_at: string
  routine_id: string | null
}

export interface BlockDraft {
  /** Línea de la primera fila del bloque. */
  line: number
  title: string
  category: string | null
  color: TagColorKey
  location: string | null
  valid_from: string
  valid_until: string | null
  slots: SlotDraft[]
}

/** `rows` son los bloques; cada uno lleva sus horarios. */
export type ScheduleResult = ImportResult<BlockDraft>

/** Cuántos horarios entran en total, como el tope de `schedule_slots` por cuenta. */
export const MAX_SLOTS = 2000

/**
 * `today` es el día (en la zona del perfil) que vale como `desde` cuando la
 * fila no lo trae: el bloque rige desde hoy, como al crearlo a mano.
 * `existingTitles` son los bloques que ya están en el Horario: repetir uno es
 * aviso, no error (puede ser otro semestre).
 */
export function readSchedule(
  csv: ParsedCsv,
  _ctx: ReadContext,
  routines: readonly NamedRoutine[],
  existingTitles: readonly string[],
  today: string,
): ScheduleResult {
  const out: ScheduleResult = { rows: [], errors: [], warnings: [] }
  const col = columns(csv, SCHEDULE_HEADER, ['ramo'], out)
  if (!col) return out

  // Una rutina por nombre: la activa si hay una, si no la archivada.
  const routineByName = new Map<string, string>()
  for (const r of [...routines].sort((a, b) => Number(b.archived) - Number(a.archived))) {
    routineByName.set(nameKey(r.name), r.id)
  }
  const existing = new Set(existingTitles.map(nameKey))
  const blocks = new Map<string, BlockDraft>()
  /** Bloques con alguna fila con error: no entran aunque sus otras filas estén bien. */
  const broken = new Set<string>()
  let slotCount = 0

  for (const { line, cells } of csv.rows) {
    const fail = (message: string) => out.errors.push({ line, message })
    const title = col.get(cells, 'ramo')
    if (title === '' || title.length > 80) {
      fail(title === '' ? 'Falta el nombre del ramo' : 'El nombre del ramo pasa de 80 caracteres')
      continue
    }
    const key = nameKey(title)

    // Los datos del bloque.
    const category = col.get(cells, 'categoria')
    const location = col.get(cells, 'lugar')
    const colorText = col.get(cells, 'color')
    const color = colorText === '' ? 'azul' : readColor(colorText)
    const desdeText = col.get(cells, 'desde')
    const desde = desdeText === '' ? today : readDay(desdeText)
    const hastaText = col.get(cells, 'hasta')
    const hasta = hastaText === '' ? null : readDay(hastaText)
    if (category.length > 40) {
      fail('La categoría pasa de 40 caracteres')
      broken.add(key)
      continue
    }
    if (location.length > 120) {
      fail('El lugar pasa de 120 caracteres')
      broken.add(key)
      continue
    }
    if (!color) {
      fail(`Color «${colorText}» no válido: va uno de ${TAG_COLOR_KEYS.join(', ')}`)
      broken.add(key)
      continue
    }
    if (!desde || (hastaText !== '' && !hasta)) {
      fail(`Día «${!desde ? desdeText : hastaText}» no válido: va como 2026-08-01`)
      broken.add(key)
      continue
    }
    if (hasta !== null && hasta < desde) {
      fail('«hasta» es antes que «desde»')
      broken.add(key)
      continue
    }

    // El horario de esta fila, si trae uno.
    const diaText = col.get(cells, 'dia')
    const inicioText = col.get(cells, 'inicio')
    const finText = col.get(cells, 'fin')
    let slot: SlotDraft | null = null
    if (diaText !== '' || inicioText !== '' || finText !== '') {
      const weekday = WEEKDAY_OF[plain(diaText)]
      if (weekday === undefined) {
        fail(`Día «${diaText}» no válido: va lunes, martes, miercoles, jueves, viernes, sabado o domingo`)
        broken.add(key)
        continue
      }
      const inicio = readTime(inicioText)
      const fin = readTime(finText)
      if (!inicio || !fin) {
        fail(`Hora «${!inicio ? inicioText : finText}» no válida: va como 08:30`)
        broken.add(key)
        continue
      }
      if (fin <= inicio) {
        fail('«fin» tiene que ser después de «inicio»')
        broken.add(key)
        continue
      }
      const rutina = col.get(cells, 'rutina')
      let routineId: string | null = null
      if (rutina !== '') {
        routineId = routineByName.get(nameKey(rutina)) ?? null
        if (!routineId) {
          out.warnings.push({ line, message: `No hay una rutina «${rutina}»: el horario queda sin rutina` })
        }
      }
      slot = { line, weekday, starts_at: inicio, ends_at: fin, routine_id: routineId }
    } else if (col.get(cells, 'rutina') !== '') {
      fail('Una rutina necesita día, inicio y fin')
      broken.add(key)
      continue
    }

    let block = blocks.get(key)
    if (!block) {
      block = {
        line,
        title,
        category: category === '' ? null : category,
        color,
        location: location === '' ? null : location,
        valid_from: desde,
        valid_until: hasta,
        slots: [],
      }
      blocks.set(key, block)
      if (existing.has(key)) {
        out.warnings.push({ line, message: `Ya tienes un ramo «${title}»: se crea otro con el mismo nombre` })
      }
    } else if (
      (category !== '' && category !== block.category) ||
      (location !== '' && location !== block.location) ||
      (colorText !== '' && color !== block.color) ||
      (desdeText !== '' && desde !== block.valid_from) ||
      hasta !== block.valid_until
    ) {
      out.warnings.push({
        line,
        message: `Los datos de «${title}» no coinciden con su primera fila (línea ${block.line}): se usan los de esa`,
      })
    }
    if (slot) {
      const nuevo = slot
      const repetido = block.slots.some(
        (s) => s.weekday === nuevo.weekday && s.starts_at === nuevo.starts_at && s.ends_at === nuevo.ends_at,
      )
      if (repetido) {
        out.warnings.push({ line, message: 'Este horario está repetido: se guarda una vez' })
      } else {
        block.slots.push(nuevo)
        slotCount++
      }
    }
  }

  if (slotCount > MAX_SLOTS) {
    out.errors.push({ line: 1, message: `Son ${slotCount} horarios; caben hasta ${MAX_SLOTS}` })
  }
  out.rows = [...blocks.entries()].filter(([k]) => !broken.has(k)).map(([, b]) => b)
  return out
}
