import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { TaskRow } from './TaskRow'
import type { Task } from './tasks'

const mutate = vi.hoisted(() => vi.fn())
vi.mock('./tasks', () => ({ useSetTaskDone: () => ({ mutate }) }))
vi.mock('@/components/ui/toast', () => ({ showToast: vi.fn() }))

const task: Task = {
  id: 't',
  user_id: 'u',
  title: 'Leer',
  notes: null,
  category_id: null,
  schedule_block_id: null,
  due_on: null,
  due_time: null,
  priority: 0,
  completed_at: null,
  import_id: null,
  created_at: '2026-03-01T00:00:00Z',
  updated_at: '2026-03-01T00:00:00Z',
}

const abrir = () =>
  render(<TaskRow task={task} category={undefined} today="2026-03-10" showDay={false} onOpen={vi.fn()} />)
const circulo = () => screen.getByRole('checkbox')

describe('TaskRow', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mutate.mockClear()
  })
  afterEach(() => vi.useRealTimers())

  it('se completa una sola vez al cerrarse la fila', () => {
    const { unmount } = abrir()
    fireEvent.click(circulo())
    act(() => vi.advanceTimersByTime(500))
    unmount()
    expect(mutate).toHaveBeenCalledOnce()
    expect(mutate).toHaveBeenCalledWith({ task, done: true })
  })

  it('cambiar de pantalla antes de que se cierre la fila no pierde la tarea', () => {
    const { unmount } = abrir()
    fireEvent.click(circulo())
    act(() => vi.advanceTimersByTime(100))
    unmount()
    expect(mutate).toHaveBeenCalledOnce()
  })

  it('desmarcarla a tiempo no la completa', () => {
    const { unmount } = abrir()
    fireEvent.click(circulo())
    fireEvent.click(circulo())
    act(() => vi.advanceTimersByTime(1000))
    unmount()
    expect(mutate).not.toHaveBeenCalled()
  })
})
