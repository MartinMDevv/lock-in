import { describe, expect, it } from 'vitest'
import { dueOnFor, stepsProgress } from './steps.ts'

const NADA = { import: false, ai: false, task: false, routine: false, envelopes: false }

describe('stepsProgress', () => {
  it('cuenta los hechos y propone el primero que falta, aunque se hagan en desorden', () => {
    expect(stepsProgress(NADA)).toEqual({ count: 0, total: 5, next: 'import' })
    expect(stepsProgress({ ...NADA, import: true, task: true })).toEqual({ count: 2, total: 5, next: 'ai' })
  })

  it('con todos hechos no queda siguiente', () => {
    const todo = { import: true, ai: true, task: true, routine: true, envelopes: true }
    expect(stepsProgress(todo)).toEqual({ count: 5, total: 5, next: null })
  })
})

describe('dueOnFor', () => {
  it('hoy, mañana (también a fin de mes) y sin fecha', () => {
    expect(dueOnFor('today', '2026-12-31', 1)).toBe('2026-12-31')
    expect(dueOnFor('tomorrow', '2026-12-31', 1)).toBe('2027-01-01')
    expect(dueOnFor('none', '2026-12-31', 1)).toBeNull()
  })

  it('«Esta semana» respeta el día en que parte la semana y nunca queda en el pasado', () => {
    // 2026-12-16 es miércoles; 2026-12-20, domingo.
    expect(dueOnFor('week', '2026-12-16', 1)).toBe('2026-12-20')
    expect(dueOnFor('week', '2026-12-16', 0)).toBe('2026-12-19')
    expect(dueOnFor('week', '2026-12-20', 1)).toBe('2026-12-20')
  })
})
