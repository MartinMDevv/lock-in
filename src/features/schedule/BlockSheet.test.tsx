import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { showToast } from '@/components/ui/toast'
import { BlockSheet } from './BlockSheet'
import type { Block } from './schedule'

const guardar = vi.hoisted(() => vi.fn())
vi.mock('./schedule', () => ({
  useSaveBlock: () => ({ mutate: guardar }),
  useDeleteBlock: () => ({ mutate: vi.fn() }),
}))
vi.mock('@/components/ui/toast', () => ({ showToast: vi.fn() }))

const block: Block = {
  id: 'b',
  user_id: 'u',
  title: 'Lectura',
  color: 'azul',
  location: null,
  category: null,
  valid_from: '2026-03-01',
  valid_until: '2026-07-01',
  import_id: null,
  created_at: '2026-03-01T00:00:00Z',
  updated_at: '2026-03-01T00:00:00Z',
}

it('deshacer el borrado de un bloque conserva su vigencia', async () => {
  render(<BlockSheet open block={block} slots={[]} defaultWeekday={1} onClose={vi.fn()} />)
  await userEvent.setup().click(screen.getByRole('button', { name: 'Borrar' }))

  vi.mocked(showToast).mock.calls[0]?.[0].undo?.()
  expect(guardar).toHaveBeenCalledWith(
    expect.objectContaining({
      block: expect.objectContaining({ valid_from: '2026-03-01', valid_until: '2026-07-01' }),
    }),
  )
})
