import { describe, expect, it } from 'vitest'
import { changeBp, monthlySummaries, previousMonth, spentToDate } from './monthly.ts'

const TZ = 'America/Santiago'
const gasto = (sobre: string, monto: number, cuando: string) => ({
  kind: 'expense' as const,
  envelope_from: sobre,
  envelope_to: null,
  amount_minor: monto,
  occurred_at: cuando,
})
const ingreso = (sobre: string, monto: number, cuando: string) => ({
  kind: 'income' as const,
  envelope_from: null,
  envelope_to: sobre,
  amount_minor: monto,
  occurred_at: cuando,
})

describe('previousMonth', () => {
  it('cruza el año', () => {
    expect(previousMonth('2026-01-15')).toBe('2025-12-01')
    expect(previousMonth('2026-03-01')).toBe('2026-02-01')
  })
})

describe('monthlySummaries', () => {
  const movs = [
    ingreso('s1', 300000, '2026-11-01T13:00:00Z'),
    gasto('s1', 4500, '2026-11-03T16:00:00Z'),
    gasto('s2', 10000, '2026-11-20T16:00:00Z'),
    gasto('s1', 2000, '2026-12-02T16:00:00Z'),
    // 30-nov 23:30 en Santiago es 1-dic en UTC: cuenta en noviembre.
    gasto('s1', 1000, '2026-12-01T02:30:00Z'),
    // Una transferencia no es ni ingreso ni gasto.
    { kind: 'transfer' as const, envelope_from: 's1', envelope_to: 's2', amount_minor: 50000, occurred_at: '2026-12-05T12:00:00Z' },
    // Fuera de la ventana.
    gasto('s1', 99999, '2026-01-10T12:00:00Z'),
  ]

  it('un mes por fila, del más viejo al actual, con los vacíos en cero', () => {
    const r = monthlySummaries(movs, TZ, '2026-12-09', 3)
    expect(r.map((m) => [m.month, m.incomeMinor, m.expenseMinor, m.expenseCount])).toEqual([
      ['2026-10-01', 0, 0, 0],
      ['2026-11-01', 300000, 15500, 3],
      ['2026-12-01', 0, 2000, 1],
    ])
    expect(r[1]?.expenseByEnvelope).toEqual(new Map([['s1', 5500], ['s2', 10000]]))
  })
})

describe('changeBp', () => {
  it('en puntos base, null si antes era 0', () => {
    expect(changeBp(15000, 10000)).toBe(5000)
    expect(changeBp(5000, 10000)).toBe(-5000)
    expect(changeBp(100, 0)).toBeNull()
  })
})

describe('spentToDate', () => {
  it('hasta el mismo día del mes pasado, inclusive', () => {
    const movs = [
      gasto('s1', 100, '2026-11-09T15:00:00Z'), // 9-nov: entra
      gasto('s1', 200, '2026-11-10T15:00:00Z'), // 10-nov: después del mismo día
      gasto('s1', 300, '2026-12-09T15:00:00Z'), // hoy
      gasto('s2', 400, '2026-12-01T15:00:00Z'),
    ]
    expect(spentToDate(movs, TZ, '2026-12-09')).toEqual({ currentMinor: 700, previousMinor: 100 })
    expect(spentToDate(movs, TZ, '2026-12-09', 's1')).toEqual({ currentMinor: 300, previousMinor: 100 })
  })

  it('si el mes pasado era más corto, se compara con el mes entero', () => {
    const movs = [gasto('s1', 100, '2026-02-28T15:00:00Z'), gasto('s1', 50, '2026-03-31T15:00:00Z')]
    expect(spentToDate(movs, TZ, '2026-03-31')).toEqual({ currentMinor: 50, previousMinor: 100 })
    expect(spentToDate(movs, TZ, '2026-03-28')).toEqual({ currentMinor: 0, previousMinor: 100 })
    expect(spentToDate(movs, TZ, '2026-03-27')).toEqual({ currentMinor: 0, previousMinor: 0 })
  })
})
