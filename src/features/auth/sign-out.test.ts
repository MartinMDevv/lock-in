import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthApiError } from '@supabase/supabase-js'
import type { Session } from '@supabase/supabase-js'

/**
 * Cerrar sesión a pedido: cuándo se olvida lo guardado en el teléfono.
 * Supabase va simulado para imitar el cierre con y sin red.
 */
let respuestaSignOut: { error: Error | null } = { error: null }
let sesionDespues: Session | null = null
let errorGetUser: Error | null = null

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signOut: () => Promise.resolve(respuestaSignOut),
      getSession: () => Promise.resolve({ data: { session: sesionDespues } }),
      getUser: () => Promise.resolve({ data: { user: null }, error: errorGetUser }),
    },
  },
}))

const { signOutAndForget, signOutIfAccountGone, takeForgetRequest } = await import('./sign-out')

beforeEach(() => {
  respuestaSignOut = { error: null }
  sesionDespues = null
  errorGetUser = null
  takeForgetRequest()
})

describe('signOutAndForget', () => {
  it('con red: cierra y pide olvidar la cuenta', async () => {
    expect(await signOutAndForget('yo')).toBeNull()
    expect(takeForgetRequest()).toBe('yo')
  })

  it('sin red: Supabase cierra igual en el teléfono, así que también se olvida', async () => {
    respuestaSignOut = { error: new Error('Failed to fetch') }
    sesionDespues = null

    expect(await signOutAndForget('yo')).toBeNull()
    expect(takeForgetRequest()).toBe('yo')
  })

  it('si la sesión sigue abierta, el cierre falló de verdad y no se borra nada', async () => {
    respuestaSignOut = { error: new Error('falló') }
    sesionDespues = { user: { id: 'yo' } } as Session

    expect(await signOutAndForget('yo')).toBeInstanceOf(Error)
    expect(takeForgetRequest()).toBeNull()
  })

  it('el pedido se lee una sola vez', async () => {
    await signOutAndForget('yo')
    takeForgetRequest()
    expect(takeForgetRequest()).toBeNull()
  })
})

describe('signOutIfAccountGone', () => {
  it('si la cuenta se borró en otro dispositivo, cierra la sesión y olvida lo guardado', async () => {
    errorGetUser = new AuthApiError('User from sub claim in JWT does not exist', 403, 'user_not_found')
    expect(await signOutIfAccountGone('yo')).toBe(true)
    expect(takeForgetRequest()).toBe('yo')
  })

  it('con la cuenta viva no hace nada', async () => {
    expect(await signOutIfAccountGone('yo')).toBe(false)
    expect(takeForgetRequest()).toBeNull()
  })

  it('sin señal no cierra la sesión: la app sigue funcionando sin conexión', async () => {
    errorGetUser = new Error('Failed to fetch')
    expect(await signOutIfAccountGone('yo')).toBe(false)
    expect(takeForgetRequest()).toBeNull()
  })

  it('otro error de la API tampoco la cierra', async () => {
    errorGetUser = new AuthApiError('Algo falló', 500, 'unexpected_failure')
    expect(await signOutIfAccountGone('yo')).toBe(false)
    expect(takeForgetRequest()).toBeNull()
  })
})
