/**
 * Las herramientas del MCP de Lock In (D39, `docs/MCP.md`), compartidas por
 * las dos formas de conectarse:
 * - remota: la Edge Function `index.ts`, para claude.ai, el celular y ChatGPT;
 * - local: `mcp-local/main.ts`, que corre en el PC de la persona (Claude Code,
 *   Codex, Cursor…) y le habla directo a la base, sin invocaciones.
 *
 * Reciben un cliente de Supabase ya autenticado con el token de la persona:
 * RLS, los topes y el nivel que eligió para la IA (migración 12) los hace
 * cumplir la base. Nunca se usa service_role.
 *
 * Nombres y formatos como en el CSV (`docs/FORMATO_CSV.md`): sobres,
 * categorías y ejercicios por nombre; montos en la moneda del perfil, sin
 * miles; días 'AAAA-MM-DD'.
 */
import { McpServer } from 'npm:@modelcontextprotocol/server@^2.0.0'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@^4.3.6'

import type { Database } from '../../../src/types/database.ts'
// Las mismas reglas que usa la app (`src/core` es puro: Deno lo lee tal cual).
import { allocateIncome } from '../../../src/core/money/allocate.ts'
import { balances, receivedIn, spendable, spentIn } from '../../../src/core/money/balance.ts'
import { addDays, dayOf, startOfDayInstant, startOfMonth, startOfNextMonth, weekdayOf } from '../../../src/core/time/day.ts'

export type Db = SupabaseClient<Database>

const PAGE = 1000

// ── Respuestas ──────────────────────────────────────────────────────────────

const json = (data: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] })

/** Los errores de la base, en palabras que la IA le pueda repetir a la persona. */
function explain(error: { code?: string; message: string }): never {
  if (error.code === '42501') {
    throw new Error(
      'Tu nivel de permiso para esta IA no deja hacer esto. Se cambia en Lock In › Ajustes › Conexiones.',
    )
  }
  if (error.message.includes('LKCAP')) throw new Error('Llegaste al límite de filas de esta cuenta.')
  throw new Error(error.message)
}

/** Un update o delete que no tocó filas: no existe, o el nivel no deja (RLS filtra sin error). */
function touched(n: number, what: string) {
  if (n === 0) {
    throw new Error(
      `No se encontró ${what}, o tu nivel de permiso para esta IA no deja editarlo (Ajustes › Conexiones).`,
    )
  }
}

// ── Formatos ────────────────────────────────────────────────────────────────

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'AAAA-MM-DD')

/** «12500» o «12.50» → unidad mínima. Sin coma flotante (regla 3). */
function toMinor(text: string, decimals: number): number {
  const m = /^(\d{1,12})(?:\.(\d+))?$/.exec(text.trim())
  if (!m) throw new Error(`Monto inválido: «${text}». Escríbelo sin miles, con punto decimal: 12500 o 12.50`)
  const frac = (m[2] ?? '').padEnd(decimals, '0')
  if (frac.length > decimals) throw new Error(`Esta moneda usa ${decimals} decimales`)
  return Number(m[1]) * 10 ** decimals + Number(frac || '0')
}

function fromMinor(minor: number, decimals: number): string {
  if (decimals === 0) return String(minor)
  const unit = 10 ** decimals
  const sign = minor < 0 ? '-' : ''
  const abs = Math.abs(minor)
  return `${sign}${Math.floor(abs / unit)}.${String(abs % unit).padStart(decimals, '0')}`
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const
const PRIORITY = ['normal', 'alta', 'urgente'] as const

// ── Lecturas compartidas ────────────────────────────────────────────────────

async function profileOf(db: Db) {
  const { data, error } = await db
    .from('profiles')
    .select('id, currency, currency_decimals, timezone, weight_unit, gym_rest_seconds')
    .single()
  if (error) explain(error)
  return data
}

async function allMovements(db: Db) {
  const all: Database['public']['Tables']['movements']['Row'][] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from('movements').select('*').order('id').range(from, from + PAGE - 1)
    if (error) explain(error)
    all.push(...data)
    if (data.length < PAGE) return all
  }
}

async function envelopeByName(db: Db, name: string) {
  const { data, error } = await db.from('envelopes').select('id, name').is('archived_at', null).ilike('name', name)
  if (error) explain(error)
  if (data.length === 0) throw new Error(`No hay un sobre activo llamado «${name}». Usa la herramienta «sobres» para ver los nombres.`)
  if (data.length > 1) throw new Error(`Hay más de un sobre llamado «${name}».`)
  return data[0]
}

async function categoryByName(db: Db, name: string) {
  const { data, error } = await db.from('task_categories').select('id').ilike('name', name)
  if (error) explain(error)
  if (data.length === 0) throw new Error(`No hay una categoría llamada «${name}».`)
  return data[0].id
}

// ── Gimnasio: nombres de la persona ↔ columnas ──────────────────────────────

type Measure = Database['public']['Enums']['exercise_measure']

const MEDIDA = { peso_y_reps: 'reps_weight', reps: 'reps', tiempo: 'time' } as const
const MEDIDA_DE: Record<Measure, keyof typeof MEDIDA> = { reps_weight: 'peso_y_reps', reps: 'reps', time: 'tiempo' }
const EQUIPO = { libre: 'free_weight', maquina: 'machine' } as const

/** Un ejercicio dentro de una rutina. Sin valores, los mismos que pone la app al agregarlo. */
const routineItem = z.object({
  ejercicio: z.string(),
  series: z.number().int().min(1).max(20).optional(),
  reps: z.number().int().min(1).max(1000).optional(),
  segundos: z.number().int().min(1).max(3600).optional(),
  descanso_segundos: z.number().int().min(0).max(600).optional(),
  calentamiento: z.number().int().min(0).max(4).optional(),
})

const hhmm = z.string().regex(/^\d{2}:\d{2}$/, 'HH:MM')

/** Los ejercicios activos por nombre (sin mayúsculas). Falla nombrando los que no existen. */
async function exercisesByName(db: Db, names: string[]) {
  const { data, error } = await db.from('exercises').select('id, name, measure').is('archived_at', null)
  if (error) explain(error)
  const porNombre = new Map(data.map((e) => [e.name.toLowerCase(), e]))
  const faltan = [...new Set(names.filter((n) => !porNombre.has(n.toLowerCase())))]
  if (faltan.length > 0) {
    throw new Error(
      `Estos ejercicios no existen en la cuenta: ${faltan.join(', ')}. Usa «ejercicios» para ver los nombres o «crear_ejercicio» para agregarlos.`,
    )
  }
  return porNombre
}

async function routineByName(db: Db, name: string, archived = false) {
  const { data, error } = await db.from('routines').select('id, name, archived_at').ilike('name', name)
  if (error) explain(error)
  const lista = data.filter((r) => (archived ? r.archived_at !== null : r.archived_at === null))
  if (lista.length === 0) {
    throw new Error(`No hay una rutina ${archived ? 'archivada' : 'activa'} llamada «${name}». Usa «rutinas» para ver los nombres.`)
  }
  if (lista.length > 1) throw new Error(`Hay más de una rutina llamada «${name}»; edítala desde la app.`)
  return lista[0]
}

/** Lo que va a `routine_exercises`, con los objetivos según cómo se mide cada ejercicio. */
function routineRows(
  items: z.infer<typeof routineItem>[],
  porNombre: Map<string, { id: string; measure: Measure }>,
  restDefault: number,
) {
  return items.map((it, i) => {
    const ex = porNombre.get(it.ejercicio.toLowerCase())
    if (!ex) throw new Error(`No existe el ejercicio «${it.ejercicio}».`)
    const porTiempo = ex.measure === 'time'
    return {
      exercise_id: ex.id,
      sort_order: i,
      target_sets: it.series ?? 3,
      target_reps: porTiempo ? null : (it.reps ?? 10),
      target_seconds: porTiempo ? (it.segundos ?? 45) : null,
      rest_seconds: it.descanso_segundos ?? restDefault,
      // Los calentamientos se calculan del peso de trabajo: solo tienen sentido con peso.
      warmup_sets: ex.measure === 'reps_weight' ? (it.calentamiento ?? 0) : 0,
    }
  })
}

/**
 * Los días de una rutina viven en el Horario (D22): horarios del bloque
 * «Gimnasio» que apuntan a la rutina. Igual que `useSetRoutineDays` de la app:
 * si el bloque no existe se crea, los días que siguen conservan su fila y los
 * que sobran se borran. Sin días, solo se borran (la rutina sale del Horario).
 */
async function setRoutineDays(
  db: Db,
  userId: string,
  routineId: string,
  dias: (typeof WEEKDAYS)[number][],
  inicio: string,
  fin: string,
) {
  const weekdays = [...new Set(dias)].map((d) => WEEKDAYS.indexOf(d))
  const actuales = await db.from('schedule_slots').select('id, weekday').eq('routine_id', routineId)
  if (actuales.error) explain(actuales.error)
  if (weekdays.length > 0) {
    if (fin <= inicio) throw new Error('La hora de fin tiene que ser después de la de inicio.')
    const bloques = await db.from('schedule_blocks').select('id').eq('category', 'gimnasio').limit(1)
    if (bloques.error) explain(bloques.error)
    let blockId = bloques.data[0]?.id
    if (!blockId) {
      const b = await db
        .from('schedule_blocks')
        .insert({ user_id: userId, title: 'Gimnasio', category: 'gimnasio', color: 'lima' })
        .select('id')
        .single()
      if (b.error) explain(b.error)
      blockId = b.data.id
    }
    // Los días que ya tenía se actualizan; los nuevos se insertan (así alcanza
    // el nivel «Leer y anotar» al crear una rutina).
    const porDia = new Map(actuales.data.map((s) => [s.weekday, s.id]))
    const fila = (weekday: number, block_id: string) => ({
      user_id: userId,
      block_id,
      routine_id: routineId,
      weekday,
      starts_at: inicio,
      ends_at: fin,
    })
    const siguen = weekdays.filter((w) => porDia.has(w))
    const nuevos = weekdays.filter((w) => !porDia.has(w))
    if (siguen.length > 0) {
      const u = await db.from('schedule_slots').upsert(siguen.map((w) => ({ id: porDia.get(w), ...fila(w, blockId) })))
      if (u.error) explain(u.error)
    }
    if (nuevos.length > 0) {
      const i = await db.from('schedule_slots').insert(nuevos.map((w) => fila(w, blockId)))
      if (i.error) explain(i.error)
    }
  }
  const sobran = actuales.data.filter((s) => !weekdays.includes(s.weekday)).map((s) => s.id)
  if (sobran.length > 0) {
    const d = await db.from('schedule_slots').delete().in('id', sobran)
    if (d.error) explain(d.error)
  }
}

/** Una rutina como la ve la persona: ejercicios con su objetivo y sus días. */
async function routinesView(db: Db, ids?: string[]) {
  let q = db
    .from('routines')
    .select(
      'id, name, archived_at, routine_exercises(sort_order, target_sets, target_reps, target_seconds, rest_seconds, warmup_sets, exercises(name)), schedule_slots(weekday, starts_at, ends_at)',
    )
    .order('sort_order')
    .order('created_at')
  if (ids) q = q.in('id', ids)
  const { data, error } = await q
  if (error) explain(error)
  return data.map((r) => ({
    nombre: r.name,
    archivada: r.archived_at !== null,
    dias: [...r.schedule_slots]
      .sort((a, b) => a.weekday - b.weekday)
      .map((s) => ({ dia: WEEKDAYS[s.weekday], inicio: s.starts_at.slice(0, 5), fin: s.ends_at.slice(0, 5) })),
    ejercicios: [...r.routine_exercises]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((it) => ({
        ejercicio: it.exercises?.name,
        series: it.target_sets,
        reps: it.target_reps,
        segundos: it.target_seconds,
        descanso_segundos: it.rest_seconds,
        calentamiento: it.warmup_sets,
      })),
  }))
}

// ── El servidor ─────────────────────────────────────────────────────────────

export function buildServer(db: Db) {
  const server = new McpServer({ name: 'lock-in', version: '1.0.0' })

  // ─ Leer ─

  server.registerTool(
    'sobres',
    {
      title: 'Sobres de plata',
      description:
        'Los sobres activos con su saldo, lo gastado este mes, su tope mensual y su meta. «disponible» es lo que se puede gastar sin pasar el tope ni quedar en negativo.',
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const perfil = await profileOf(db)
      const { data: sobres, error } = await db.from('envelopes').select('*').is('archived_at', null).order('sort_order')
      if (error) explain(error)
      const movs = await allMovements(db)
      const hoy = dayOf(new Date(), perfil.timezone)
      const desde = startOfDayInstant(startOfMonth(hoy), perfil.timezone)
      const hasta = startOfDayInstant(startOfNextMonth(hoy), perfil.timezone)
      const saldos = balances(movs)
      const d = perfil.currency_decimals
      return json(
        sobres.map((s) => {
          const saldo = saldos.get(s.id) ?? 0
          const gastadoMes = spentIn(movs, s.id, desde, hasta)
          const tope = s.cap_period === 'month' ? s.cap_amount : null
          const disponible = spendable(saldo, tope, gastadoMes)
          return {
            nombre: s.name,
            saldo: fromMinor(saldo, d),
            gastado_este_mes: fromMinor(gastadoMes, d),
            tope_mensual: tope === null ? null : fromMinor(tope, d),
            disponible: fromMinor(disponible, d),
            meta: s.target_minor === null ? null : { monto: fromMinor(s.target_minor, d), para: s.target_date },
          }
        }),
      )
    },
  )

  server.registerTool(
    'movimientos',
    {
      title: 'Movimientos de plata',
      description: 'Gastos, ingresos y transferencias entre dos días (incluidos), opcionalmente de un sobre. Del más nuevo al más viejo.',
      inputSchema: z.object({ desde: day, hasta: day, sobre: z.string().optional() }),
      annotations: { readOnlyHint: true },
    },
    async ({ desde, hasta, sobre }) => {
      const perfil = await profileOf(db)
      const fin = startOfDayInstant(addDays(hasta, 1), perfil.timezone)
      let q = db
        .from('movements')
        .select('id, kind, amount_minor, note, occurred_at, envelope_from, envelope_to')
        .gte('occurred_at', startOfDayInstant(desde, perfil.timezone).toISOString())
        .lt('occurred_at', fin.toISOString())
        .order('occurred_at', { ascending: false })
        .limit(500)
      if (sobre) {
        const s = await envelopeByName(db, sobre)
        q = q.or(`envelope_from.eq.${s.id},envelope_to.eq.${s.id}`)
      }
      const [{ data, error }, nombres] = await Promise.all([q, db.from('envelopes').select('id, name')])
      if (error) explain(error)
      if (nombres.error) explain(nombres.error)
      const nombre = new Map(nombres.data.map((e) => [e.id, e.name]))
      const tipo = { income: 'ingreso', expense: 'gasto', transfer: 'transferencia' } as const
      return json(
        data.map((m) => ({
          id: m.id,
          tipo: tipo[m.kind],
          monto: fromMinor(m.amount_minor, perfil.currency_decimals),
          desde_sobre: m.envelope_from ? nombre.get(m.envelope_from) : null,
          a_sobre: m.envelope_to ? nombre.get(m.envelope_to) : null,
          nota: m.note,
          fecha: m.occurred_at,
        })),
      )
    },
  )

  server.registerTool(
    'tareas',
    {
      title: 'Tareas',
      description: 'Las tareas pendientes (o también las completadas), con su categoría, vencimiento y prioridad.',
      inputSchema: z.object({ incluir_completadas: z.boolean().default(false) }),
      annotations: { readOnlyHint: true },
    },
    async ({ incluir_completadas }) => {
      let q = db
        .from('tasks')
        .select('id, title, notes, due_on, due_time, priority, completed_at, task_categories(name)')
        .order('due_on', { ascending: true, nullsFirst: false })
        .limit(500)
      if (!incluir_completadas) q = q.is('completed_at', null)
      const { data, error } = await q
      if (error) explain(error)
      return json(
        data.map((t) => ({
          id: t.id,
          titulo: t.title,
          notas: t.notes,
          categoria: t.task_categories?.name ?? null,
          vence: t.due_on,
          hora: t.due_time?.slice(0, 5) ?? null,
          prioridad: PRIORITY[t.priority] ?? 'normal',
          completada: t.completed_at,
        })),
      )
    },
  )

  server.registerTool(
    'horario_del_dia',
    {
      title: 'Horario de un día',
      description: 'Los bloques del horario de un día (por defecto hoy, en la zona de la persona), ordenados por hora.',
      inputSchema: z.object({ dia: day.optional() }),
      annotations: { readOnlyHint: true },
    },
    async ({ dia }) => {
      const perfil = await profileOf(db)
      const fecha = dia ?? dayOf(new Date(), perfil.timezone)
      const weekday = weekdayOf(fecha)
      const { data, error } = await db
        .from('schedule_slots')
        .select('starts_at, ends_at, schedule_blocks(title, location, valid_from, valid_until), routines(name)')
        .eq('weekday', weekday)
        .order('starts_at')
      if (error) explain(error)
      return json({
        dia: fecha,
        dia_de_la_semana: WEEKDAYS[weekday],
        bloques: data
          .filter((s) => {
            const b = s.schedule_blocks
            return b && b.valid_from <= fecha && (b.valid_until === null || b.valid_until >= fecha)
          })
          .map((s) => ({
            titulo: s.schedule_blocks?.title,
            lugar: s.schedule_blocks?.location,
            inicio: s.starts_at.slice(0, 5),
            fin: s.ends_at.slice(0, 5),
            rutina: s.routines?.name ?? null,
          })),
      })
    },
  )

  server.registerTool(
    'gimnasio',
    {
      title: 'Sesiones de gimnasio',
      description: 'Las sesiones más recientes con sus series (peso en kilos). Sirve para ver el progreso de un ejercicio.',
      inputSchema: z.object({ cuantas: z.number().int().min(1).max(50).default(10) }),
      annotations: { readOnlyHint: true },
    },
    async ({ cuantas }) => {
      const { data, error } = await db
        .from('workouts')
        .select(
          'id, started_at, ended_at, notes, routines(name), workout_sets(set_index, reps, weight_grams, duration_seconds, rpe, is_warmup, exercises(name))',
        )
        .order('started_at', { ascending: false })
        .limit(cuantas)
      if (error) explain(error)
      return json(
        data.map((w) => ({
          id: w.id,
          inicio: w.started_at,
          fin: w.ended_at,
          rutina: w.routines?.name ?? null,
          nota: w.notes,
          series: w.workout_sets.map((s) => ({
            ejercicio: s.exercises?.name,
            serie: s.set_index,
            reps: s.reps,
            peso_kg: s.weight_grams === null ? null : s.weight_grams / 1000,
            segundos: s.duration_seconds,
            rpe: s.rpe,
            calentamiento: s.is_warmup,
          })),
        })),
      )
    },
  )

  // ─ Anotar (nivel «Leer y anotar» o «Control total») ─

  server.registerTool(
    'anotar_gasto',
    {
      title: 'Anotar un gasto',
      description:
        'Registra un gasto que sale de un sobre. Monto sin miles («4500» o «12.50»). Sin fecha, es ahora. Pregunta el sobre si la persona no lo dijo.',
      inputSchema: z.object({
        monto: z.string(),
        sobre: z.string(),
        nota: z.string().max(200).optional(),
        fecha: z.string().datetime({ offset: true }).optional(),
      }),
    },
    async ({ monto, sobre, nota, fecha }) => {
      const perfil = await profileOf(db)
      const s = await envelopeByName(db, sobre)
      const { data, error } = await db
        .from('movements')
        .insert({
          user_id: perfil.id,
          kind: 'expense',
          envelope_from: s.id,
          amount_minor: toMinor(monto, perfil.currency_decimals),
          note: nota ?? null,
          occurred_at: fecha ?? new Date().toISOString(),
        })
        .select('id')
        .single()
      if (error) explain(error)
      return json({ ok: true, id: data.id, anotado: `Gasto de ${monto} en ${s.name}` })
    },
  )

  server.registerTool(
    'crear_tarea',
    {
      title: 'Crear una tarea',
      description: 'Crea una tarea pendiente. La categoría, si se da, tiene que existir.',
      inputSchema: z.object({
        titulo: z.string().min(1).max(200),
        vence: day.optional(),
        hora: z.string().regex(/^\d{2}:\d{2}$/).optional(),
        categoria: z.string().optional(),
        prioridad: z.enum(PRIORITY).default('normal'),
        notas: z.string().max(2000).optional(),
      }),
    },
    async ({ titulo, vence, hora, categoria, prioridad, notas }) => {
      const perfil = await profileOf(db)
      const { data, error } = await db
        .from('tasks')
        .insert({
          user_id: perfil.id,
          title: titulo,
          due_on: vence ?? null,
          due_time: hora ?? null,
          category_id: categoria ? await categoryByName(db, categoria) : null,
          priority: PRIORITY.indexOf(prioridad),
          notes: notas ?? null,
        })
        .select('id')
        .single()
      if (error) explain(error)
      return json({ ok: true, id: data.id })
    },
  )

  server.registerTool(
    'anotar_sesion',
    {
      title: 'Anotar una sesión de gimnasio',
      description:
        'Registra una sesión terminada con sus series. Los ejercicios van por nombre y tienen que existir en la cuenta. Peso en kilos. «rutina» (opcional, por nombre) la liga a una rutina; sin ella es una sesión libre.',
      inputSchema: z.object({
        inicio: z.string().datetime({ offset: true }),
        fin: z.string().datetime({ offset: true }),
        rutina: z.string().optional(),
        nota: z.string().max(500).optional(),
        series: z
          .array(
            z.object({
              ejercicio: z.string(),
              reps: z.number().int().min(0).max(1000).optional(),
              peso_kg: z.number().min(0).max(1000).optional(),
              segundos: z.number().int().min(0).max(36000).optional(),
              calentamiento: z.boolean().default(false),
            }),
          )
          .min(1)
          .max(100),
      }),
    },
    async ({ inicio, fin, rutina, nota, series }) => {
      if (Date.parse(fin) <= Date.parse(inicio)) throw new Error('El fin de la sesión tiene que ser después del inicio.')
      const perfil = await profileOf(db)
      const ejercicios = await exercisesByName(
        db,
        series.map((s) => s.ejercicio),
      )
      const r = rutina ? await routineByName(db, rutina) : null

      const { data: w, error: e2 } = await db
        .from('workouts')
        .insert({ user_id: perfil.id, routine_id: r?.id ?? null, started_at: inicio, ended_at: fin, notes: nota ?? null })
        .select('id')
        .single()
      if (e2) explain(e2)

      // El número de serie se cuenta por ejercicio, en el orden en que vienen.
      const cuenta = new Map<string, number>()
      const filas = series.map((s) => {
        const id = ejercicios.get(s.ejercicio.toLowerCase())?.id ?? ''
        const n = (cuenta.get(id) ?? 0) + 1
        cuenta.set(id, n)
        return {
          user_id: perfil.id,
          workout_id: w.id,
          exercise_id: id,
          set_index: n,
          reps: s.reps ?? null,
          weight_grams: s.peso_kg === undefined ? null : Math.round(s.peso_kg * 1000),
          duration_seconds: s.segundos ?? null,
          is_warmup: s.calentamiento,
        }
      })
      const { error: e3 } = await db.from('workout_sets').insert(filas)
      if (e3) {
        // Sin series la sesión no sirve: se deshace (si el nivel deja borrar; si no, queda vacía).
        await db.from('workouts').delete().eq('id', w.id)
        explain(e3)
      }
      return json({ ok: true, id: w.id, series: filas.length })
    },
  )

  // ─ Editar (nivel «Control total») ─

  server.registerTool(
    'completar_tarea',
    {
      title: 'Completar una tarea',
      description: 'Marca una tarea como completada (o la vuelve a pendiente). Usa el id de la herramienta «tareas».',
      inputSchema: z.object({ id: z.string().uuid(), completada: z.boolean().default(true) }),
    },
    async ({ id, completada }) => {
      const { data, error } = await db
        .from('tasks')
        .update({ completed_at: completada ? new Date().toISOString() : null })
        .eq('id', id)
        .select('id')
      if (error) explain(error)
      touched(data.length, 'esa tarea')
      return json({ ok: true })
    },
  )

  server.registerTool(
    'editar_tarea',
    {
      title: 'Editar una tarea',
      description: 'Cambia el título, el vencimiento, la prioridad o las notas de una tarea. Solo cambia lo que se pasa. Devuelve cómo estaba antes, por si hay que deshacer.',
      inputSchema: z.object({
        id: z.string().uuid(),
        titulo: z.string().min(1).max(200).optional(),
        vence: day.nullable().optional(),
        prioridad: z.enum(PRIORITY).optional(),
        notas: z.string().max(2000).nullable().optional(),
      }),
    },
    async ({ id, titulo, vence, prioridad, notas }) => {
      const { data: antes, error: e1 } = await db.from('tasks').select('title, due_on, priority, notes').eq('id', id).maybeSingle()
      if (e1) explain(e1)
      if (!antes) throw new Error('No se encontró esa tarea.')
      const cambios: Database['public']['Tables']['tasks']['Update'] = {}
      if (titulo !== undefined) cambios.title = titulo
      if (vence !== undefined) cambios.due_on = vence
      if (prioridad !== undefined) cambios.priority = PRIORITY.indexOf(prioridad)
      if (notas !== undefined) cambios.notes = notas
      const { data, error } = await db.from('tasks').update(cambios).eq('id', id).select('id')
      if (error) explain(error)
      touched(data.length, 'esa tarea')
      return json({ ok: true, antes })
    },
  )

  server.registerTool(
    'editar_movimiento',
    {
      title: 'Editar un movimiento',
      description: 'Corrige el monto, la nota o la fecha de un gasto o ingreso. Usa el id de «movimientos». Devuelve cómo estaba antes.',
      inputSchema: z.object({
        id: z.string().uuid(),
        monto: z.string().optional(),
        nota: z.string().max(200).nullable().optional(),
        fecha: z.string().datetime({ offset: true }).optional(),
      }),
    },
    async ({ id, monto, nota, fecha }) => {
      const perfil = await profileOf(db)
      const { data: antes, error: e1 } = await db.from('movements').select('amount_minor, note, occurred_at').eq('id', id).maybeSingle()
      if (e1) explain(e1)
      if (!antes) throw new Error('No se encontró ese movimiento.')
      const cambios: Database['public']['Tables']['movements']['Update'] = {}
      if (monto !== undefined) cambios.amount_minor = toMinor(monto, perfil.currency_decimals)
      if (nota !== undefined) cambios.note = nota
      if (fecha !== undefined) cambios.occurred_at = fecha
      const { data, error } = await db.from('movements').update(cambios).eq('id', id).select('id')
      if (error) explain(error)
      touched(data.length, 'ese movimiento')
      return json({
        ok: true,
        antes: { monto: fromMinor(antes.amount_minor, perfil.currency_decimals), nota: antes.note, fecha: antes.occurred_at },
      })
    },
  )

  // ─ v1.1: plata completa (Anotar / Control total) ─

  server.registerTool(
    'registrar_ingreso',
    {
      title: 'Registrar un ingreso',
      description:
        'Registra un ingreso y lo reparte entre los sobres con las mismas reglas de la app (fijos, porcentajes, resto). Con «solo_ver» devuelve el reparto sin guardar: muéstraselo a la persona antes.',
      inputSchema: z.object({
        monto: z.string(),
        origen: z.string().max(200).optional(),
        solo_ver: z.boolean().default(false),
      }),
    },
    async ({ monto, origen, solo_ver }) => {
      const perfil = await profileOf(db)
      const d = perfil.currency_decimals
      const total = toMinor(monto, d)
      if (total <= 0) throw new Error('El ingreso tiene que ser mayor que cero.')
      const { data: sobres, error } = await db
        .from('envelopes')
        .select('id, name, fill_rule, fill_value, sort_order')
        .is('archived_at', null)
      if (error) explain(error)
      const hoy = dayOf(new Date(), perfil.timezone)
      const ya = receivedIn(
        await allMovements(db),
        startOfDayInstant(startOfMonth(hoy), perfil.timezone),
        startOfDayInstant(startOfNextMonth(hoy), perfil.timezone),
      )
      const reparto = allocateIncome(
        total,
        sobres.map((e) => ({ id: e.id, name: e.name, fillRule: e.fill_rule, fillValue: e.fill_value, sortOrder: e.sort_order })),
        ya,
      )
      const nombre = new Map(sobres.map((e) => [e.id, e.name]))
      const resumen = {
        reparto: reparto.allocations.map((a) => ({ sobre: nombre.get(a.envelopeId), monto: fromMinor(a.amountMinor, d) })),
        sin_repartir: fromMinor(reparto.unallocatedMinor, d),
        faltante_de_fijos: fromMinor(reparto.shortfallMinor, d),
      }
      if (solo_ver) return json({ guardado: false, ...resumen })
      if (reparto.allocations.length === 0) throw new Error('No hay sobres que reciban este ingreso.')
      const lote = crypto.randomUUID()
      const { error: e2 } = await db.from('movements').insert(
        reparto.allocations.map((a) => ({
          user_id: perfil.id,
          kind: 'income' as const,
          envelope_to: a.envelopeId,
          amount_minor: a.amountMinor,
          note: origen ?? null,
          batch_id: lote,
        })),
      )
      if (e2) explain(e2)
      return json({ guardado: true, lote, ...resumen })
    },
  )

  const REGLA = { fijo: 'fixed', porcentaje: 'percent', resto: 'residual' } as const

  server.registerTool(
    'crear_sobre',
    {
      title: 'Crear un sobre',
      description:
        'Crea un sobre. Regla de llenado: «fijo» (valor = monto por mes), «porcentaje» (valor = porcentaje, ej. «15» o «12.5», de lo que dejan los fijos) o «resto» (se reparte lo que sobra, sin valor).',
      inputSchema: z.object({
        nombre: z.string().min(1).max(60),
        regla: z.enum(['fijo', 'porcentaje', 'resto']),
        valor: z.string().optional(),
        tope_mensual: z.string().optional(),
      }),
    },
    async ({ nombre, regla, valor, tope_mensual }) => {
      const perfil = await profileOf(db)
      const d = perfil.currency_decimals
      if (regla !== 'resto' && valor === undefined) throw new Error('Falta el valor de la regla.')
      const fill_value = regla === 'fijo' ? toMinor(valor ?? '0', d) : regla === 'porcentaje' ? toMinor(valor ?? '0', 2) : 0
      if (regla === 'porcentaje' && fill_value > 10_000) throw new Error('Un porcentaje no puede pasar de 100.')
      const { count } = await db.from('envelopes').select('id', { count: 'exact', head: true })
      const { data, error } = await db
        .from('envelopes')
        .insert({
          user_id: perfil.id,
          name: nombre.trim(),
          fill_rule: REGLA[regla],
          fill_value,
          cap_amount: tope_mensual === undefined ? null : toMinor(tope_mensual, d),
          sort_order: count ?? 0,
        })
        .select('id')
        .single()
      if (error) explain(error)
      return json({ ok: true, id: data.id })
    },
  )

  server.registerTool(
    'editar_sobre',
    {
      title: 'Editar un sobre',
      description:
        'Cambia el nombre, el tope mensual o la meta de un sobre (por su nombre actual). «null» quita el tope o la meta. Devuelve cómo estaba antes.',
      inputSchema: z.object({
        sobre: z.string(),
        nuevo_nombre: z.string().min(1).max(60).optional(),
        tope_mensual: z.string().nullable().optional(),
        meta: z.string().nullable().optional(),
        meta_para: day.nullable().optional(),
      }),
    },
    async ({ sobre, nuevo_nombre, tope_mensual, meta, meta_para }) => {
      const perfil = await profileOf(db)
      const d = perfil.currency_decimals
      const s = await envelopeByName(db, sobre)
      const { data: antes, error: e1 } = await db
        .from('envelopes')
        .select('name, cap_amount, target_minor, target_date')
        .eq('id', s.id)
        .single()
      if (e1) explain(e1)
      const cambios: Database['public']['Tables']['envelopes']['Update'] = {}
      if (nuevo_nombre !== undefined) cambios.name = nuevo_nombre.trim()
      if (tope_mensual !== undefined) cambios.cap_amount = tope_mensual === null ? null : toMinor(tope_mensual, d)
      if (meta !== undefined) {
        cambios.target_minor = meta === null ? null : toMinor(meta, d)
        // Sin monto no hay meta (envelopes_target_needs_amount): se va también la fecha.
        if (meta === null) cambios.target_date = null
      }
      if (meta_para !== undefined && meta !== null) cambios.target_date = meta_para
      const { data, error } = await db.from('envelopes').update(cambios).eq('id', s.id).select('id')
      if (error) explain(error)
      touched(data.length, 'ese sobre')
      return json({
        ok: true,
        antes: {
          nombre: antes.name,
          tope_mensual: antes.cap_amount === null ? null : fromMinor(antes.cap_amount, d),
          meta: antes.target_minor === null ? null : fromMinor(antes.target_minor, d),
          meta_para: antes.target_date,
        },
      })
    },
  )

  server.registerTool(
    'archivar_sobre',
    {
      title: 'Archivar o restaurar un sobre',
      description:
        'Archiva un sobre (deja de recibir ingresos y se oculta) o lo restaura. Solo se archiva con saldo cero: si tiene plata, la persona la mueve primero desde la app.',
      inputSchema: z.object({ sobre: z.string(), archivar: z.boolean().default(true) }),
    },
    async ({ sobre, archivar }) => {
      const { data: lista, error: e1 } = await db.from('envelopes').select('id, name, archived_at').ilike('name', sobre)
      if (e1) explain(e1)
      const s = lista.find((e) => (archivar ? e.archived_at === null : e.archived_at !== null))
      if (!s) throw new Error(`No hay un sobre ${archivar ? 'activo' : 'archivado'} llamado «${sobre}».`)
      if (archivar) {
        const saldo = balances(await allMovements(db)).get(s.id) ?? 0
        if (saldo !== 0) {
          throw new Error('Ese sobre tiene saldo. En la app, «Archivar este sobre» lo mueve a otro antes de archivarlo.')
        }
      }
      const { data, error } = await db
        .from('envelopes')
        .update({ archived_at: archivar ? new Date().toISOString() : null })
        .eq('id', s.id)
        .select('id')
      if (error) explain(error)
      touched(data.length, 'ese sobre')
      return json({ ok: true })
    },
  )

  // ─ v1.1: horario ─

  server.registerTool(
    'crear_bloque_horario',
    {
      title: 'Crear un bloque del horario',
      description:
        'Agrega un bloque que se repite cada semana (una clase, el trabajo). Días en español («lunes»…«domingo»), horas «HH:MM».',
      inputSchema: z.object({
        titulo: z.string().min(1).max(80),
        lugar: z.string().max(120).optional(),
        dias: z.array(z.enum(WEEKDAYS)).min(1).max(7),
        inicio: z.string().regex(/^\d{2}:\d{2}$/),
        fin: z.string().regex(/^\d{2}:\d{2}$/),
        desde: day.optional(),
        hasta: day.optional(),
      }),
    },
    async ({ titulo, lugar, dias, inicio, fin, desde, hasta }) => {
      if (fin <= inicio) throw new Error('La hora de fin tiene que ser después de la de inicio.')
      const perfil = await profileOf(db)
      const { data: b, error } = await db
        .from('schedule_blocks')
        .insert({
          user_id: perfil.id,
          title: titulo,
          location: lugar ?? null,
          valid_from: desde ?? dayOf(new Date(), perfil.timezone),
          valid_until: hasta ?? null,
        })
        .select('id')
        .single()
      if (error) explain(error)
      const { error: e2 } = await db.from('schedule_slots').insert(
        [...new Set(dias)].map((dia) => ({
          user_id: perfil.id,
          block_id: b.id,
          weekday: WEEKDAYS.indexOf(dia),
          starts_at: inicio,
          ends_at: fin,
        })),
      )
      if (e2) {
        await db.from('schedule_blocks').delete().eq('id', b.id)
        explain(e2)
      }
      return json({ ok: true, id: b.id })
    },
  )

  // ─ v1.2: rutinas y ejercicios ─
  //
  // Rutinas y ejercicios tienen historia (sesiones y series que los apuntan):
  // se archivan, no se borran (D30). Los días de una rutina son horarios del
  // bloque «Gimnasio» (D22), como en la app.

  server.registerTool(
    'ejercicios',
    {
      title: 'Ejercicios',
      description:
        'El catálogo de ejercicios de la cuenta: nombre, cómo se mide («peso_y_reps», «reps» o «tiempo»), grupo muscular y equipo. Son los nombres que piden las rutinas y las sesiones.',
      inputSchema: z.object({ incluir_archivados: z.boolean().default(false) }),
      annotations: { readOnlyHint: true },
    },
    async ({ incluir_archivados }) => {
      let q = db.from('exercises').select('name, measure, muscle_group, equipment, archived_at').order('name')
      if (!incluir_archivados) q = q.is('archived_at', null)
      const { data, error } = await q
      if (error) explain(error)
      return json(
        data.map((e) => ({
          nombre: e.name,
          medida: MEDIDA_DE[e.measure],
          grupo_muscular: e.muscle_group,
          equipo: e.equipment === 'free_weight' ? 'libre' : e.equipment === 'machine' ? 'maquina' : null,
          archivado: e.archived_at !== null,
        })),
      )
    },
  )

  server.registerTool(
    'rutinas',
    {
      title: 'Rutinas de gimnasio',
      description:
        'Las rutinas con sus ejercicios en orden (series, reps o segundos, descanso, calentamiento) y los días y la hora en que tocan.',
      inputSchema: z.object({ incluir_archivadas: z.boolean().default(false) }),
      annotations: { readOnlyHint: true },
    },
    async ({ incluir_archivadas }) => {
      const todas = await routinesView(db)
      return json(incluir_archivadas ? todas : todas.filter((r) => !r.archivada))
    },
  )

  server.registerTool(
    'crear_ejercicio',
    {
      title: 'Crear un ejercicio',
      description:
        'Agrega un ejercicio al catálogo. Medida: «peso_y_reps» (press banca), «reps» (dominadas; el peso es opcional, para lastre) o «tiempo» (plancha). Equipo «libre» o «maquina», solo con peso_y_reps.',
      inputSchema: z.object({
        nombre: z.string().min(1).max(60),
        medida: z.enum(['peso_y_reps', 'reps', 'tiempo']).default('peso_y_reps'),
        grupo_muscular: z.string().max(40).optional(),
        equipo: z.enum(['libre', 'maquina']).optional(),
      }),
    },
    async ({ nombre, medida, grupo_muscular, equipo }) => {
      if (equipo && medida !== 'peso_y_reps') throw new Error('El equipo solo va con ejercicios de peso y repeticiones.')
      const perfil = await profileOf(db)
      const { data: iguales, error: e1 } = await db.from('exercises').select('archived_at').ilike('name', nombre.trim())
      if (e1) explain(e1)
      if (iguales.some((e) => e.archived_at === null)) throw new Error(`Ya existe un ejercicio llamado «${nombre}».`)
      if (iguales.length > 0) {
        throw new Error(`«${nombre}» está archivado. Se restaura en Lock In › Ajustes › Archivados.`)
      }
      const { data, error } = await db
        .from('exercises')
        .insert({
          user_id: perfil.id,
          name: nombre.trim(),
          measure: MEDIDA[medida],
          muscle_group: grupo_muscular ?? null,
          equipment: equipo ? EQUIPO[equipo] : null,
          is_custom: true,
        })
        .select('id')
        .single()
      if (error) explain(error)
      return json({ ok: true, id: data.id })
    },
  )

  server.registerTool(
    'crear_rutina',
    {
      title: 'Crear una rutina',
      description:
        'Crea una rutina con sus ejercicios en orden (tienen que existir: ver «ejercicios»). Por ejercicio: series (3), reps (10) o segundos (45) si se mide por tiempo, descanso_segundos (el de Ajustes) y calentamiento 0–4 (solo con peso). Opcional: «dias» («lunes»…«domingo») con hora de inicio y fin, que la ponen en el Horario.',
      inputSchema: z.object({
        nombre: z.string().min(1).max(60),
        ejercicios: z.array(routineItem).min(1).max(50),
        dias: z.array(z.enum(WEEKDAYS)).max(7).optional(),
        inicio: hhmm.optional(),
        fin: hhmm.optional(),
      }),
    },
    async ({ nombre, ejercicios, dias, inicio, fin }) => {
      if (dias && dias.length > 0 && (!inicio || !fin)) throw new Error('Con días hace falta la hora de inicio y la de fin.')
      const perfil = await profileOf(db)
      const { data: iguales, error: e0 } = await db.from('routines').select('id').is('archived_at', null).ilike('name', nombre.trim())
      if (e0) explain(e0)
      if (iguales.length > 0) throw new Error(`Ya hay una rutina llamada «${nombre}». Para cambiarla, usa «editar_rutina».`)
      const porNombre = await exercisesByName(
        db,
        ejercicios.map((e) => e.ejercicio),
      )
      const filas = routineRows(ejercicios, porNombre, perfil.gym_rest_seconds)

      const { count } = await db.from('routines').select('id', { count: 'exact', head: true })
      const { data: r, error } = await db
        .from('routines')
        .insert({ user_id: perfil.id, name: nombre.trim(), sort_order: count ?? 0 })
        .select('id')
        .single()
      if (error) explain(error)
      try {
        const { error: e2 } = await db
          .from('routine_exercises')
          .insert(filas.map((f) => ({ ...f, user_id: perfil.id, routine_id: r.id })))
        if (e2) explain(e2)
        if (dias && dias.length > 0 && inicio && fin) await setRoutineDays(db, perfil.id, r.id, dias, inicio, fin)
      } catch (e) {
        // Una rutina a medias confunde: se deshace (si el nivel deja borrar; si no, queda para arreglarla en la app).
        await db.from('routines').delete().eq('id', r.id)
        throw e
      }
      return json({ ok: true, id: r.id, rutina: (await routinesView(db, [r.id]))[0] })
    },
  )

  server.registerTool(
    'editar_rutina',
    {
      title: 'Editar una rutina',
      description:
        'Cambia una rutina (por su nombre actual). Solo cambia lo que se pasa: «nuevo_nombre»; «ejercicios» reemplaza la lista completa, en el orden dado (pásala entera, con lo que se mantiene); «dias» con «inicio» y «fin» reemplaza sus días (una lista vacía la saca del Horario). Devuelve cómo estaba antes.',
      inputSchema: z.object({
        rutina: z.string(),
        nuevo_nombre: z.string().min(1).max(60).optional(),
        ejercicios: z.array(routineItem).min(1).max(50).optional(),
        dias: z.array(z.enum(WEEKDAYS)).max(7).optional(),
        inicio: hhmm.optional(),
        fin: hhmm.optional(),
      }),
    },
    async ({ rutina, nuevo_nombre, ejercicios, dias, inicio, fin }) => {
      const perfil = await profileOf(db)
      const r = await routineByName(db, rutina)
      const [antes] = await routinesView(db, [r.id])

      // Se valida todo antes de escribir nada.
      const filas = ejercicios
        ? routineRows(
            ejercicios,
            await exercisesByName(
              db,
              ejercicios.map((e) => e.ejercicio),
            ),
            perfil.gym_rest_seconds,
          )
        : null
      let horas: { inicio: string; fin: string } | null = null
      if (dias && dias.length > 0) {
        // Sin horas nuevas, se mantienen las que ya tenía.
        const actual = antes.dias[0]
        const i = inicio ?? actual?.inicio
        const f = fin ?? actual?.fin
        if (!i || !f) throw new Error('Con días hace falta la hora de inicio y la de fin.')
        horas = { inicio: i, fin: f }
      }

      if (nuevo_nombre !== undefined && nuevo_nombre.trim().toLowerCase() !== r.name.toLowerCase()) {
        const { data: iguales, error: e0 } = await db
          .from('routines')
          .select('id')
          .is('archived_at', null)
          .ilike('name', nuevo_nombre.trim())
        if (e0) explain(e0)
        if (iguales.length > 0) throw new Error(`Ya hay una rutina llamada «${nuevo_nombre}».`)
      }
      if (nuevo_nombre !== undefined) {
        const { data, error } = await db.from('routines').update({ name: nuevo_nombre.trim() }).eq('id', r.id).select('id')
        if (error) explain(error)
        touched(data.length, 'esa rutina')
      }

      if (filas) {
        // Como la app: cada fila que sigue (mismo ejercicio) conserva su id; las que sobran se borran.
        const { data: actuales, error: e1 } = await db.from('routine_exercises').select('id, exercise_id').eq('routine_id', r.id)
        if (e1) explain(e1)
        const libres = new Map<string, string[]>()
        for (const a of actuales) libres.set(a.exercise_id, [...(libres.get(a.exercise_id) ?? []), a.id])
        const nuevas = filas.map((f) => ({
          ...f,
          id: libres.get(f.exercise_id)?.shift() ?? crypto.randomUUID(),
          user_id: perfil.id,
          routine_id: r.id,
        }))
        const { error: e2 } = await db.from('routine_exercises').upsert(nuevas)
        if (e2) explain(e2)
        const sobran = [...libres.values()].flat()
        if (sobran.length > 0) {
          const { error: e3 } = await db.from('routine_exercises').delete().in('id', sobran)
          if (e3) explain(e3)
        }
      }

      if (dias !== undefined) await setRoutineDays(db, perfil.id, r.id, dias, horas?.inicio ?? '', horas?.fin ?? '')

      return json({ ok: true, antes, ahora: (await routinesView(db, [r.id]))[0] })
    },
  )

  server.registerTool(
    'archivar_rutina',
    {
      title: 'Archivar o restaurar una rutina',
      description:
        'Archiva una rutina (se oculta, sus sesiones pasadas se quedan) o la restaura. Las rutinas no se borran: tienen historia.',
      inputSchema: z.object({ rutina: z.string(), archivar: z.boolean().default(true) }),
    },
    async ({ rutina, archivar }) => {
      const r = await routineByName(db, rutina, !archivar)
      const { data, error } = await db
        .from('routines')
        .update({ archived_at: archivar ? new Date().toISOString() : null })
        .eq('id', r.id)
        .select('id')
      if (error) explain(error)
      touched(data.length, 'esa rutina')
      return json({ ok: true })
    },
  )

  // ─ v1.1: borrar, siempre en dos pasos ─
  //
  // Sin «confirmar», la herramienta solo describe lo que borraría. La IA se lo
  // muestra a la persona y vuelve a llamar con confirmar: true. Además van
  // marcadas `destructiveHint`, para que el cliente pida permiso.

  const BORRAR = { destructiveHint: true, idempotentHint: true }

  server.registerTool(
    'borrar_tarea',
    {
      title: 'Borrar una tarea',
      description:
        'Borra una tarea para siempre. Primero llámala sin «confirmar» y muéstrale a la persona lo que se va a borrar; solo con su sí, vuelve a llamarla con confirmar: true.',
      inputSchema: z.object({ id: z.string().uuid(), confirmar: z.boolean().default(false) }),
      annotations: BORRAR,
    },
    async ({ id, confirmar }) => {
      const { data: t, error } = await db.from('tasks').select('title, due_on, completed_at').eq('id', id).maybeSingle()
      if (error) explain(error)
      if (!t) throw new Error('No se encontró esa tarea.')
      if (!confirmar) return json({ borrado: false, se_borraria: { titulo: t.title, vence: t.due_on }, falta: 'confirmar: true' })
      const { data, error: e2 } = await db.from('tasks').delete().eq('id', id).select('id')
      if (e2) explain(e2)
      touched(data.length, 'esa tarea')
      return json({ borrado: true, era: t })
    },
  )

  server.registerTool(
    'borrar_movimiento',
    {
      title: 'Borrar un movimiento',
      description:
        'Borra un gasto, ingreso o transferencia. Un ingreso repartido se borra entero (todas sus partes). Primero sin «confirmar» para mostrar qué se borraría; con el sí de la persona, confirmar: true.',
      inputSchema: z.object({ id: z.string().uuid(), confirmar: z.boolean().default(false) }),
      annotations: BORRAR,
    },
    async ({ id, confirmar }) => {
      const perfil = await profileOf(db)
      const { data: m, error } = await db.from('movements').select('id, kind, batch_id').eq('id', id).maybeSingle()
      if (error) explain(error)
      if (!m) throw new Error('No se encontró ese movimiento.')
      const q = db.from('movements').select('id, kind, amount_minor, note, occurred_at')
      const { data: filas, error: e2 } = m.batch_id ? await q.eq('batch_id', m.batch_id) : await q.eq('id', id)
      if (e2) explain(e2)
      const detalle = filas.map((f) => ({
        monto: fromMinor(f.amount_minor, perfil.currency_decimals),
        tipo: f.kind,
        nota: f.note,
        fecha: f.occurred_at,
      }))
      if (!confirmar) return json({ borrado: false, se_borrarian: detalle, falta: 'confirmar: true' })
      const { data, error: e3 } = await db
        .from('movements')
        .delete()
        .in(
          'id',
          filas.map((f) => f.id),
        )
        .select('id')
      if (e3) explain(e3)
      touched(data.length, 'ese movimiento')
      return json({ borrado: true, eran: detalle })
    },
  )

  server.registerTool(
    'borrar_sesion',
    {
      title: 'Borrar una sesión de gimnasio',
      description:
        'Borra una sesión con todas sus series. Primero sin «confirmar» para mostrar qué se borraría; con el sí de la persona, confirmar: true.',
      inputSchema: z.object({ id: z.string().uuid(), confirmar: z.boolean().default(false) }),
      annotations: BORRAR,
    },
    async ({ id, confirmar }) => {
      const { data: w, error } = await db
        .from('workouts')
        .select('started_at, routines(name), workout_sets(count)')
        .eq('id', id)
        .maybeSingle()
      if (error) explain(error)
      if (!w) throw new Error('No se encontró esa sesión.')
      const detalle = { inicio: w.started_at, rutina: w.routines?.name ?? null, series: w.workout_sets[0]?.count ?? 0 }
      if (!confirmar) return json({ borrado: false, se_borraria: detalle, falta: 'confirmar: true' })
      const { data, error: e2 } = await db.from('workouts').delete().eq('id', id).select('id')
      if (e2) explain(e2)
      touched(data.length, 'esa sesión')
      return json({ borrado: true, era: detalle })
    },
  )

  server.registerTool(
    'borrar_bloque_horario',
    {
      title: 'Borrar un bloque del horario',
      description:
        'Borra un bloque y todos sus días. Pásale el título. Primero sin «confirmar»; con el sí de la persona, confirmar: true.',
      inputSchema: z.object({ titulo: z.string(), confirmar: z.boolean().default(false) }),
      annotations: BORRAR,
    },
    async ({ titulo, confirmar }) => {
      const { data: bloques, error } = await db
        .from('schedule_blocks')
        .select('id, title, location, schedule_slots(weekday, starts_at, ends_at)')
        .ilike('title', titulo)
      if (error) explain(error)
      if (bloques.length === 0) throw new Error(`No hay un bloque llamado «${titulo}».`)
      if (bloques.length > 1) throw new Error(`Hay ${bloques.length} bloques llamados «${titulo}»; bórralos desde la app.`)
      const b = bloques[0]
      const detalle = {
        titulo: b.title,
        lugar: b.location,
        dias: b.schedule_slots.map((x) => `${WEEKDAYS[x.weekday]} ${x.starts_at.slice(0, 5)}–${x.ends_at.slice(0, 5)}`),
      }
      if (!confirmar) return json({ borrado: false, se_borraria: detalle, falta: 'confirmar: true' })
      const { data, error: e2 } = await db.from('schedule_blocks').delete().eq('id', b.id).select('id')
      if (e2) explain(e2)
      touched(data.length, 'ese bloque')
      return json({ borrado: true, era: detalle })
    },
  )

  return server
}
