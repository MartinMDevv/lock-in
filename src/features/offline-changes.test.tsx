import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider, onlineManager } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'

/**
 * Completar una tarea, terminar una sesión y escribir su nota sin señal (D41), con los hooks y
 * la cola de verdad. Supabase es una base mínima en memoria: `sinRed` la corta.
 */
type Fila = Record<string, unknown> & { id: string }
let base: Record<string, Fila[]> = {}
let sinRed = false
let escrituras: string[] = []

function consulta(tabla: string) {
  let filas = () => base[tabla] ?? []
  let id = ''
  let hacer: () => unknown = () => filas()
  const c = {
    select: () => c,
    is: (col: string, v: unknown) => {
      const antes = filas
      filas = () => antes().filter((f) => f[col] === v)
      return c
    },
    gte: () => c,
    order: () => c,
    eq: (_col: string, v: string) => {
      id = v
      return c
    },
    insert: (nuevas: Fila[]) => {
      hacer = () => {
        escrituras.push(`insert ${tabla}`)
        base[tabla] = [...(base[tabla] ?? []), ...nuevas.map((f) => ({ completed_at: null, ended_at: null, ...f }))]
        return null
      }
      return c
    },
    update: (cambios: Record<string, unknown>) => {
      hacer = () => {
        escrituras.push(`update ${tabla}`)
        base[tabla] = (base[tabla] ?? []).map((f) => (f.id === id ? { ...f, ...cambios } : f))
        return (base[tabla] ?? []).filter((f) => f.id === id).map((f) => ({ id: f.id }))
      }
      return c
    },
    delete: () => {
      hacer = () => {
        escrituras.push(`delete ${tabla}`)
        base[tabla] = (base[tabla] ?? []).filter((f) => f.id !== id)
        return null
      }
      return c
    },
    then: (bien: (r: unknown) => unknown, mal: (e: unknown) => unknown) =>
      (sinRed
        ? Promise.reject(new TypeError('Failed to fetch'))
        : Promise.resolve().then(() => ({ data: hacer(), error: null, status: 200 }))
      ).then(bien, mal),
  }
  return c
}

vi.mock('@/lib/supabase', () => ({ supabase: { from: consulta } }))
vi.mock('@/features/settings/profile', () => ({ useUserId: () => 'yo' }))

const outbox = await import('@/lib/outbox')
const { createQueryClient } = await import('@/lib/query-client')
const { createTaskInput, useCreateTask, useDeleteTask, useSetTaskDone, useTasks } = await import('./tasks/tasks')
const { useFinishWorkout, useStartWorkout, useWorkoutNote, useWorkouts } = await import('./gym/gym')

const tarea = { id: 't1', title: 'Leer', completed_at: null }

let cliente: QueryClient

/** Abre la app: la cola se lee del teléfono y la caché parte vacía. */
async function abrirApp() {
  cliente = createQueryClient()
  await outbox.openOutbox('yo', (tablas) => {
    for (const t of tablas) void cliente.invalidateQueries({ queryKey: [t, 'yo'] })
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
  )
  return renderHook(
    () => ({
      tareas: useTasks(),
      crear: useCreateTask(),
      completar: useSetTaskDone(),
      borrar: useDeleteTask(),
      sesiones: useWorkouts(),
      empezar: useStartWorkout(),
      terminar: useFinishWorkout(),
      anotar: useWorkoutNote(),
    }),
    { wrapper },
  )
}

function red(hay: boolean) {
  sinRed = !hay
  act(() => {
    onlineManager.setOnline(hay)
    if (hay) window.dispatchEvent(new Event('online'))
  })
}

const vacia = () => waitFor(() => expect(outbox.outboxSnapshotForTests()).toEqual([]))

beforeEach(async () => {
  base = { tasks: [{ ...tarea }], workouts: [] }
  escrituras = []
  sinRed = false
  onlineManager.setOnline(true)
  outbox.resetOutboxForTests()
  await outbox.forgetOutbox('yo')
})

afterEach(() => {
  outbox.closeOutbox()
  onlineManager.setOnline(true)
})

describe('completar una tarea sin señal', () => {
  it('sobrevive a cerrar la app y llega con la hora en que se tocó', async () => {
    const app = await abrirApp()
    await waitFor(() => expect(app.result.current.tareas.data).toHaveLength(1))
    const [t] = app.result.current.tareas.data ?? []
    if (!t) throw new Error('falta la tarea')

    red(false)
    await act(() => app.result.current.completar.mutateAsync({ task: t, done: true }))
    await waitFor(() => expect(app.result.current.tareas.data).toEqual([]))
    const [entrada] = outbox.outboxSnapshotForTests()
    const hora = entrada?.op === 'update' && entrada.table === 'tasks' ? entrada.rows[0].completed_at : null
    expect(hora).not.toBeNull()

    app.unmount()
    outbox.closeOutbox()
    red(true)
    await abrirApp()
    await vacia()
    expect(base.tasks?.[0]?.completed_at).toBe(hora)
  })

  it('mientras espera, volver a pedir la lista no la hace reaparecer', async () => {
    const app = await abrirApp()
    await waitFor(() => expect(app.result.current.tareas.data).toHaveLength(1))
    const [t] = app.result.current.tareas.data ?? []
    if (!t) throw new Error('falta la tarea')
    red(false)
    await act(() => app.result.current.completar.mutateAsync({ task: t, done: true }))

    // La lectura funciona, pero la cola todavía no se envía.
    sinRed = false
    onlineManager.setOnline(true)
    await act(() => app.result.current.tareas.refetch())
    expect(app.result.current.tareas.data).toEqual([])
  })

  it('completar y Deshacer la deja pendiente, y se ve una sola vez', async () => {
    const app = await abrirApp()
    await waitFor(() => expect(app.result.current.tareas.data).toHaveLength(1))
    red(false)
    const nueva = createTaskInput({ title: 'Comprar pan' })
    await act(() => app.result.current.crear.mutateAsync(nueva))
    await waitFor(() => expect(app.result.current.tareas.data).toHaveLength(2))
    const t = app.result.current.tareas.data?.find((x) => x.id === nueva.id)
    if (!t) throw new Error('falta la tarea nueva')
    await act(() => app.result.current.completar.mutateAsync({ task: t, done: true }))
    await act(() => app.result.current.completar.mutateAsync({ task: t, done: false }))
    await waitFor(() => expect(app.result.current.tareas.data?.map((x) => x.title)).toEqual(['Leer', 'Comprar pan']))

    red(true)
    await vacia()
    expect(escrituras).toEqual(['insert tasks', 'update tasks', 'update tasks'])
    expect(base.tasks?.find((x) => x.id === nueva.id)?.completed_at).toBeNull()
  })

  it('borrarla con su cambio en espera también la borra de la base', async () => {
    const app = await abrirApp()
    await waitFor(() => expect(app.result.current.tareas.data).toHaveLength(1))
    const [t] = app.result.current.tareas.data ?? []
    if (!t) throw new Error('falta la tarea')
    red(false)
    await act(() => app.result.current.completar.mutateAsync({ task: t, done: true }))
    sinRed = false
    await act(() => app.result.current.borrar.mutateAsync(t))
    expect(base.tasks).toEqual([])
    expect(outbox.outboxSnapshotForTests()).toEqual([])
  })

  it('si se borró desde otro dispositivo, queda a la vista en vez de perderse callada', async () => {
    const app = await abrirApp()
    await waitFor(() => expect(app.result.current.tareas.data).toHaveLength(1))
    const [t] = app.result.current.tareas.data ?? []
    if (!t) throw new Error('falta la tarea')
    red(false)
    await act(() => app.result.current.completar.mutateAsync({ task: t, done: true }))
    base.tasks = []
    red(true)
    await waitFor(() =>
      expect(outbox.outboxSnapshotForTests()).toMatchObject([{ state: 'dead', error: { code: 'LKGONE' } }]),
    )
  })
})

describe('terminar una sesión sin señal', () => {
  it('se ve terminada al tiro, y con su nota llega después de la sesión', async () => {
    const app = await abrirApp()
    await waitFor(() => expect(app.result.current.sesiones.data).toEqual([]))
    red(false)
    await act(() => app.result.current.empezar.mutateAsync({ id: 'w1', routineId: null }))
    await waitFor(() => expect(app.result.current.sesiones.data).toHaveLength(1))
    const w = app.result.current.sesiones.data?.[0]
    if (!w) throw new Error('falta la sesión')
    await act(() => app.result.current.terminar.mutateAsync(w))
    await waitFor(() => expect(app.result.current.sesiones.data?.[0]?.ended_at).toEqual(expect.any(String)))
    const terminada = app.result.current.sesiones.data?.[0]
    if (!terminada) throw new Error('falta la sesión terminada')
    await act(() => app.result.current.anotar.mutateAsync({ workout: terminada, notes: 'Bien' }))
    await waitFor(() => expect(app.result.current.sesiones.data?.[0]?.notes).toBe('Bien'))

    app.unmount()
    outbox.closeOutbox()
    red(true)
    await abrirApp()
    await vacia()
    expect(escrituras).toEqual(['insert workouts', 'update workouts', 'update workouts'])
    // La nota no pisa la hora de término, ni al revés.
    expect(base.workouts?.[0]).toMatchObject({ ended_at: expect.any(String), notes: 'Bien' })
  })
})
