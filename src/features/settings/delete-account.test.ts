import { describe, expect, it } from 'vitest'
import { confirmsDeletion } from './delete-account'

describe('confirmsDeletion', () => {
  it('acepta BORRAR aunque venga en minúsculas o con espacios', () => {
    expect(confirmsDeletion('BORRAR')).toBe(true)
    expect(confirmsDeletion(' borrar ')).toBe(true)
  })

  it('no acepta nada más', () => {
    expect(confirmsDeletion('')).toBe(false)
    expect(confirmsDeletion('BORRA')).toBe(false)
    expect(confirmsDeletion('BORRAR TODO')).toBe(false)
    expect(confirmsDeletion('sí')).toBe(false)
  })
})
