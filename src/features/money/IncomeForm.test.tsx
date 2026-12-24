import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { showToast } from '@/components/ui/toast'
import { IncomeForm } from './IncomeForm'

const datos = vi.hoisted(() => ({
  agregar: vi.fn(),
  sobres: [] as unknown[],
  movimientos: undefined as unknown[] | undefined,
}))

vi.mock('@/components/ui/toast', () => ({ showToast: vi.fn() }))
vi.mock('@/features/settings/profile', () => ({
  usePrefs: () => ({ currency: 'CLP', currency_decimals: 0, locale: 'es-CL' }),
  useToday: () => ({ today: '2026-03-10', timezone: 'UTC', now: new Date('2026-03-10T12:00:00Z') }),
}))
vi.mock('./money', () => ({
  useEnvelopes: () => ({ data: datos.sobres, isSuccess: true, isError: false, refetch: vi.fn() }),
  useMovements: () => ({ data: datos.movimientos, isError: false, refetch: vi.fn() }),
  useAddMovements: () => ({ mutate: datos.agregar }),
  useDeleteMovements: () => ({ mutate: vi.fn() }),
}))

const fijo = {
  id: 'a',
  name: 'Cuentas',
  fill_rule: 'fixed',
  fill_value: 5,
  sort_order: 0,
  archived_at: null,
}
const recibido = (amount_minor: number) => ({
  id: 'm',
  kind: 'income',
  envelope_from: null,
  envelope_to: 'a',
  amount_minor,
  occurred_at: '2026-03-02T12:00:00Z',
})

async function escribirNueve() {
  const user = userEvent.setup()
  render(<IncomeForm onDone={vi.fn()} />)
  await user.click(screen.getByRole('button', { name: '9' }))
  return user
}

describe('IncomeForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    datos.sobres = [fijo]
    datos.movimientos = []
  })

  it('si ningún sobre puede recibir el ingreso, no deja confirmar', async () => {
    datos.movimientos = [recibido(5)]
    const user = await escribirNueve()
    await user.click(screen.getByRole('button', { name: 'Ver reparto' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Ningún sobre puede recibir este ingreso')
    const confirmar = screen.getByRole('button', { name: 'Confirmar' })
    expect(confirmar).toBeDisabled()
    await user.click(confirmar)
    expect(datos.agregar).not.toHaveBeenCalled()
    expect(showToast).not.toHaveBeenCalled()
  })

  it('si se reparte solo una parte, el aviso dice cuánto se guardó', async () => {
    const user = await escribirNueve()
    await user.click(screen.getByRole('button', { name: 'Ver reparto' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(datos.agregar).toHaveBeenCalledWith([expect.objectContaining({ envelope_to: 'a', amount_minor: 5 })])
    expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringMatching(/\b5\b.*repartido/) }))
  })

  it('sin los movimientos cargados no se puede repartir', async () => {
    datos.movimientos = undefined
    await escribirNueve()
    expect(screen.getByRole('button', { name: 'Ver reparto' })).toBeDisabled()
  })
})
