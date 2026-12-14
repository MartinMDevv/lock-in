import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { newId } from '@/lib/optimistic'
import { CSV_FORMAT_VERSION } from '@/core/csv/format'
import type { MovementDraft, TaskDraft, TagColorKey } from '@/core/csv/read'
import { nameKey } from '@/core/csv/read'
import type { BlockDraft } from '@/core/csv/read-schedule'
import type { NewExercise, RoutineDraft, WorkoutDraft } from '@/core/csv/read-gym'
import { useUserId } from './profile'

/**
 * Importar (F6, D25): guardar lo que ya pasó la vista previa, y deshacerlo.
 *
 * Cada importación es una fila de `imports`, y cada fila importada apunta a
 * ella con `import_id … on delete cascade`: deshacer es borrar esa fila, y se
 * lleva exactamente lo que trajo el archivo, nada de lo anotado a mano.
 *
 * No pasa por la cola sin conexión: son cientos de filas de una vez, y si algo
 * falla a la mitad se deshace todo (borrando la importación) para no dejar un
 * archivo cargado a medias.
 */

export type ImportArea = 'movements' | 'tasks' | 'schedule' | 'routines' | 'workouts'

const importsKey = (userId: string) => ['imports', userId] as const

/** Filas por llamada: holgado bajo el límite de tamaño de un pedido a la API. */
const CHUNK = 500

export function useImports() {
  const userId = useUserId()
  return useQuery({
    queryKey: importsKey(userId),
    enabled: userId !== '',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('imports')
        .select('id, area, file_name, row_count, created_at')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export type ImportPlan =
  | { area: 'movements'; fileName: string; rows: MovementDraft[] }
  | { area: 'tasks'; fileName: string; rows: TaskDraft[]; newCategories: { name: string; color: TagColorKey }[] }
  | { area: 'schedule'; fileName: string; rows: BlockDraft[] }
  | { area: 'routines'; fileName: string; rows: RoutineDraft[]; newExercises: NewExercise[] }
  | { area: 'workouts'; fileName: string; rows: WorkoutDraft[]; newExercises: NewExercise[] }

/**
 * Cuántas filas del archivo entraron: en horario, rutinas y sesiones cada fila
 * es un horario, un ejercicio o una serie, y el bloque, la rutina o la sesión
 * sin ninguno ocupa una fila igual.
 */
export function planRowCount(plan: ImportPlan): number {
  switch (plan.area) {
    case 'movements':
    case 'tasks':
      return plan.rows.length
    case 'schedule':
      return plan.rows.reduce((n, b) => n + Math.max(1, b.slots.length), 0)
    case 'routines':
      return plan.rows.reduce((n, r) => n + Math.max(1, r.items.length), 0)
    case 'workouts':
      return plan.rows.reduce((n, w) => n + Math.max(1, w.sets.length), 0)
  }
}

type ChunkTable = 'movements' | 'tasks' | 'schedule_blocks' | 'schedule_slots' | 'routines' | 'routine_exercises' | 'workouts' | 'workout_sets'

async function insertChunks<T>(table: ChunkTable, rows: T[], insert: (chunk: T[]) => PromiseLike<{ error: unknown }>) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error } = await insert(rows.slice(i, i + CHUNK))
    if (error) throw Object.assign(new Error(`No se pudo guardar en ${table}`), { cause: error })
  }
}

export function useRunImport() {
  const userId = useUserId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (plan: ImportPlan) => {
      const importId = newId()
      const { error } = await supabase.from('imports').insert({
        id: importId,
        user_id: userId,
        area: plan.area,
        file_name: plan.fileName.slice(0, 255) || 'archivo.csv',
        row_count: planRowCount(plan),
        format_version: CSV_FORMAT_VERSION,
      })
      if (error) throw error

      try {
        if (plan.area === 'movements') {
          // Las filas con el mismo «lote» del archivo comparten un batch_id nuevo.
          const lotes = new Map<string, string>()
          const filas = plan.rows.map((m) => {
            let batch: string | null = null
            if (m.batchKey !== null) {
              batch = lotes.get(m.batchKey) ?? newId()
              lotes.set(m.batchKey, batch)
            }
            return {
              user_id: userId,
              import_id: importId,
              kind: m.kind,
              amount_minor: m.amount_minor,
              envelope_from: m.envelope_from,
              envelope_to: m.envelope_to,
              note: m.note,
              occurred_at: m.occurred_at,
              batch_id: batch,
            }
          })
          await insertChunks('movements', filas, (c) => supabase.from('movements').insert(c))
        } else if (plan.area === 'tasks') {
          // Las categorías nuevas se crean primero y se quedan aunque se deshaga
          // la importación: son de la persona, no del archivo.
          const { data: existentes, error: e1 } = await supabase.from('task_categories').select('id, name')
          if (e1) throw e1
          const porNombre = new Map(existentes.map((c) => [c.name.trim().toLocaleLowerCase('es'), c.id]))
          const faltan = plan.newCategories.filter((c) => !porNombre.has(c.name.trim().toLocaleLowerCase('es')))
          if (faltan.length > 0) {
            const { data: creadas, error: e2 } = await supabase
              .from('task_categories')
              .insert(faltan.map((c, i) => ({ user_id: userId, name: c.name.trim(), color: c.color, sort_order: existentes.length + i })))
              .select('id, name')
            if (e2) throw e2
            for (const c of creadas) porNombre.set(c.name.trim().toLocaleLowerCase('es'), c.id)
          }
          const filas = plan.rows.map((t) => ({
            user_id: userId,
            import_id: importId,
            title: t.title,
            notes: t.notes,
            category_id: t.category === null ? null : (porNombre.get(t.category.trim().toLocaleLowerCase('es')) ?? null),
            schedule_block_id: t.schedule_block_id,
            due_on: t.due_on,
            due_time: t.due_time,
            priority: t.priority,
            completed_at: t.completed_at,
          }))
          await insertChunks('tasks', filas, (c) => supabase.from('tasks').insert(c))
        } else if (plan.area === 'schedule') {
          // Los horarios no llevan import_id: se van con su bloque (on delete cascade).
          const bloques = plan.rows.map((b) => ({ draft: b, id: newId() }))
          await insertChunks(
            'schedule_blocks',
            bloques.map(({ draft: b, id }) => ({
              id,
              user_id: userId,
              import_id: importId,
              title: b.title,
              category: b.category,
              color: b.color,
              location: b.location,
              valid_from: b.valid_from,
              valid_until: b.valid_until,
            })),
            (c) => supabase.from('schedule_blocks').insert(c),
          )
          const horarios = bloques.flatMap(({ draft: b, id }) =>
            b.slots.map((s) => ({
              user_id: userId,
              block_id: id,
              weekday: s.weekday,
              starts_at: s.starts_at,
              ends_at: s.ends_at,
              routine_id: s.routine_id,
            })),
          )
          await insertChunks('schedule_slots', horarios, (c) => supabase.from('schedule_slots').insert(c))
        } else if (plan.area === 'routines') {
          const ejercicio = await ensureExercises(userId, plan.newExercises)
          const { count, error: e1 } = await supabase.from('routines').select('id', { count: 'exact', head: true })
          if (e1) throw e1
          const ahora = new Date().toISOString()
          const rutinas = plan.rows.map((r, i) => ({ draft: r, id: newId(), sort_order: (count ?? 0) + i }))
          await insertChunks(
            'routines',
            rutinas.map(({ draft: r, id, sort_order }) => ({
              id,
              user_id: userId,
              import_id: importId,
              name: r.name,
              sort_order,
              archived_at: r.archived ? ahora : null,
            })),
            (c) => supabase.from('routines').insert(c),
          )
          // Los ejercicios de la rutina se van con ella (on delete cascade).
          const items = rutinas.flatMap(({ draft: r, id }) =>
            r.items.map((item, i) => ({
              user_id: userId,
              routine_id: id,
              exercise_id: ejercicio(item.exerciseKey),
              sort_order: i,
              target_sets: item.target_sets,
              target_reps: item.target_reps,
              target_seconds: item.target_seconds,
              rest_seconds: item.rest_seconds,
              warmup_sets: item.warmup_sets,
            })),
          )
          await insertChunks('routine_exercises', items, (c) => supabase.from('routine_exercises').insert(c))
        } else {
          const ejercicio = await ensureExercises(userId, plan.newExercises)
          const sesiones = plan.rows.map((w) => ({ draft: w, id: newId() }))
          await insertChunks(
            'workouts',
            sesiones.map(({ draft: w, id }) => ({
              id,
              user_id: userId,
              import_id: importId,
              routine_id: w.routine_id,
              started_at: w.started_at,
              ended_at: w.ended_at,
              notes: w.notes,
            })),
            (c) => supabase.from('workouts').insert(c),
          )
          // created_at = el inicio más un segundo por serie: la «vez pasada» y
          // los récords ordenan por created_at, y así cada serie queda en el día
          // en que se hizo y en el orden del archivo, no en el de la importación.
          const series = sesiones.flatMap(({ draft: w, id }) =>
            w.sets.map((s, i) => ({
              user_id: userId,
              workout_id: id,
              exercise_id: ejercicio(s.exerciseKey),
              set_index: s.set_index,
              reps: s.reps,
              weight_grams: s.weight_grams,
              duration_seconds: s.duration_seconds,
              rpe: s.rpe,
              is_warmup: s.is_warmup,
              created_at: new Date(Date.parse(w.started_at) + i * 1000).toISOString(),
            })),
          )
          await insertChunks('workout_sets', series, (c) => supabase.from('workout_sets').insert(c))
        }
      } catch (e) {
        // Nada a medias: borrar la importación se lleva lo que alcanzó a entrar.
        await supabase.from('imports').delete().eq('id', importId)
        throw e
      }
      return { importId, rows: planRowCount(plan) }
    },
    // Lo importado aparece en todas las áreas: se refresca todo.
    onSettled: () => qc.invalidateQueries(),
  })
}

/**
 * Crea los ejercicios que el archivo nombra y la cuenta no tiene, y devuelve
 * cómo pasar de un nombre (`nameKey`) a su id. Se quedan aunque se deshaga la
 * importación: son de la persona, no del archivo (como las categorías).
 */
async function ensureExercises(userId: string, nuevos: NewExercise[]): Promise<(key: string) => string> {
  const { data: existentes, error } = await supabase.from('exercises').select('id, name, archived_at')
  if (error) throw error
  const porNombre = new Map<string, string>()
  // El activo gana al archivado con el mismo nombre.
  for (const e of [...existentes].sort((a, b) => Number(b.archived_at !== null) - Number(a.archived_at !== null))) {
    porNombre.set(nameKey(e.name), e.id)
  }
  const faltan = nuevos.filter((e) => !porNombre.has(nameKey(e.name)))
  if (faltan.length > 0) {
    const { data: creados, error: e2 } = await supabase
      .from('exercises')
      .insert(faltan.map((e) => ({ user_id: userId, name: e.name.trim(), measure: e.measure, equipment: e.equipment, muscle_group: e.muscle_group })))
      .select('id, name')
    if (e2) throw e2
    for (const e of creados) porNombre.set(nameKey(e.name), e.id)
  }
  return (key) => {
    const id = porNombre.get(key)
    if (!id) throw new Error('Falta un ejercicio del archivo')
    return id
  }
}

export function useUndoImport() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('imports').delete().eq('id', id)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries(),
  })
}
