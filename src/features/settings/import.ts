import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { newId } from '@/lib/optimistic'
import { CSV_FORMAT_VERSION } from '@/core/csv/format'
import type { MovementDraft, TaskDraft, TagColorKey } from '@/core/csv/read'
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

export type ImportArea = 'movements' | 'tasks'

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

async function insertChunks<T>(table: 'movements' | 'tasks', rows: T[], insert: (chunk: T[]) => PromiseLike<{ error: unknown }>) {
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
        row_count: plan.rows.length,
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
        } else {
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
        }
      } catch (e) {
        // Nada a medias: borrar la importación se lleva lo que alcanzó a entrar.
        await supabase.from('imports').delete().eq('id', importId)
        throw e
      }
      return plan.rows.length
    },
    // Lo importado aparece en todas las áreas: se refresca todo.
    onSettled: () => qc.invalidateQueries(),
  })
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
