/**
 * Servidor MCP de Lock In (D39, `docs/MCP.md`).
 *
 * Una IA (Claude, ChatGPT…) se conecta a esta URL, entra con la cuenta de la
 * persona por OAuth 2.1 y usa estas herramientas. Todo se consulta con el
 * token de la persona: RLS, los topes por cuenta y el NIVEL que eligió para
 * esta IA (migración 12) los hace cumplir la base. Esta función nunca usa
 * service_role.
 *
 * Las herramientas que la persona no tiene permitidas igual aparecen: si la
 * IA intenta una, la base la rechaza y la herramienta lo explica.
 *
 * Nombres y formatos como en el CSV (`docs/FORMATO_CSV.md`): sobres,
 * categorías y ejercicios por nombre; montos en la moneda del perfil, sin
 * miles; días 'AAAA-MM-DD'.
 *
 * Se despliega con:
 *   supabase functions deploy mcp --no-verify-jwt --use-api
 * (`--no-verify-jwt` porque el primer pedido llega sin token y la
 * verificación la hace `withSupabase`.)
 */
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createMcpHandler, McpServer } from 'npm:@modelcontextprotocol/server@^2.0.0'
import { pipeline } from 'npm:@supabase/middleware@1'
import { withOAuthProtectedResource, withSupabase } from 'npm:@supabase/server@^1.6.0'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { z } from 'npm:zod@^4.3.6'

import type { Database } from '../../../src/types/database.ts'
// Las mismas reglas que usa la app (`src/core` es puro: Deno lo lee tal cual).
import { allocateIncome } from '../../../src/core/money/allocate.ts'
import { balances, receivedIn, spendable, spentIn } from '../../../src/core/money/balance.ts'
import { addDays, dayOf, startOfDayInstant, startOfMonth, startOfNextMonth, weekdayOf } from '../../../src/core/time/day.ts'

type Db = SupabaseClient<Database>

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
  const { data, error } = await db.from('profiles').select('id, currency, currency_decimals, timezone, weight_unit').single()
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

// ── El servidor ─────────────────────────────────────────────────────────────

function buildServer(db: Db) {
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
        'Registra una sesión terminada con sus series. Los ejercicios van por nombre y tienen que existir en la cuenta. Peso en kilos.',
      inputSchema: z.object({
        inicio: z.string().datetime({ offset: true }),
        fin: z.string().datetime({ offset: true }),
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
    async ({ inicio, fin, nota, series }) => {
      const perfil = await profileOf(db)
      const { data: ejercicios, error: e1 } = await db.from('exercises').select('id, name').is('archived_at', null)
      if (e1) explain(e1)
      const porNombre = new Map(ejercicios.map((e) => [e.name.toLowerCase(), e.id]))
      const faltan = [...new Set(series.map((s) => s.ejercicio).filter((n) => !porNombre.has(n.toLowerCase())))]
      if (faltan.length > 0) throw new Error(`Estos ejercicios no existen en la cuenta: ${faltan.join(', ')}`)

      const { data: w, error: e2 } = await db
        .from('workouts')
        .insert({ user_id: perfil.id, started_at: inicio, ended_at: fin, notes: nota ?? null })
        .select('id')
        .single()
      if (e2) explain(e2)

      // El número de serie se cuenta por ejercicio, en el orden en que vienen.
      const cuenta = new Map<string, number>()
      const filas = series.map((s) => {
        const id = porNombre.get(s.ejercicio.toLowerCase()) ?? ''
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

// Sin opciones a propósito: en Supabase Edge Functions el recurso y el emisor
// (Supabase Auth del proyecto) se deducen del proxy de Supabase. En local, sin
// ese proxy, la metadata muestra localhost; es esperado.
Deno.serve(
  pipeline([withOAuthProtectedResource(), withSupabase<Database>({ auth: 'user' })], (req, { supabase }) =>
    createMcpHandler(() => buildServer(supabase)).fetch(req),
  ),
)
