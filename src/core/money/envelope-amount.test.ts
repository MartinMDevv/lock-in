import { describe, expect, it } from 'vitest'
import { envelopeAmount } from './balance.ts'

const base = { cap_amount: null, cap_period: 'none', target_minor: null }
const conTope = { ...base, cap_amount: 300, cap_period: 'month' }

describe('envelopeAmount', () => {
  it('con tope muestra lo que se puede gastar, no el saldo', () => {
    expect(envelopeAmount(conTope, 1000, 250)).toBe(50)
  })

  it('sin tope muestra el saldo, y nunca un negativo', () => {
    expect(envelopeAmount(base, 1000, 250)).toBe(1000)
    expect(envelopeAmount(base, -20, 250)).toBe(0)
  })

  it('en una meta muestra lo juntado, aunque tenga tope', () => {
    expect(envelopeAmount({ ...conTope, target_minor: 5000 }, 1000, 250)).toBe(1000)
  })
})
