import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { FinishAnimation } from './FinishAnimation'

afterEach(() => {
  vi.useRealTimers()
})

const props = { sub: 'Rutina A', stats: [{ k: 'Series', v: '3' }], record: null }

describe('FinishAnimation', () => {
  it('pasa sola al resumen a los 5 s aunque se vuelva a dibujar cada segundo', () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    // Como en la sesión: el reloj la vuelve a dibujar y cada vez llega un onDone nuevo.
    const { rerender } = render(<FinishAnimation {...props} onDone={() => onDone()} />)
    for (let s = 0; s < 4; s++) {
      act(() => vi.advanceTimersByTime(1000))
      rerender(<FinishAnimation {...props} onDone={() => onDone()} />)
    }
    expect(onDone).not.toHaveBeenCalled()

    act(() => vi.advanceTimersByTime(1000))
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
