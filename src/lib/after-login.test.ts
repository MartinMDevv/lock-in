import { beforeEach, describe, expect, it } from 'vitest'
import { rememberReturn, takeReturn } from './after-login'

describe('volver tras el login', () => {
  beforeEach(() => sessionStorage.clear())

  it('recuerda la pantalla de permiso con su authorization_id, una sola vez', () => {
    rememberReturn({ pathname: '/oauth/consent', search: '?authorization_id=abc' })
    expect(takeReturn()).toBe('/oauth/consent?authorization_id=abc')
    expect(takeReturn()).toBeNull()
  })

  it('no recuerda otras rutas', () => {
    rememberReturn({ pathname: '/money', search: '' })
    rememberReturn({ pathname: '/oauth/consentimiento', search: '' })
    expect(takeReturn()).toBeNull()
  })

  it('ignora lo que alguien haya escrito a mano en el almacén', () => {
    sessionStorage.setItem('lockin:after-login', 'https://otro.sitio/robar')
    expect(takeReturn()).toBeNull()
  })
})
