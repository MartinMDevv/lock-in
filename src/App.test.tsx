import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@supabase/supabase-js'
import { dayOf } from './core/time/day'

/**
 * Verifica el cableado del esqueleto: que sin sesión se vea el login, que con
 * sesión aparezcan las cinco áreas, y que cada pestaña lleve a su pantalla.
 *
 * Supabase va simulado: la prueba mira el armado de la aplicación, no la red.
 */
const sesionSimulada = {
  user: { id: 'usuario-1', email: 'persona@ejemplo.com' },
} as Session

const perfilSimulado = {
  id: 'usuario-1',
  display_name: 'Persona',
  currency: 'CLP',
  currency_decimals: 0,
  timezone: 'America/Santiago',
  weight_unit: 'kg',
  week_starts_on: 1,
  theme: 'system',
  onboarded_at: '2026-01-01T00:00:00Z',
  gym_welcome_seen_at: '2026-01-01T00:00:00Z',
  gym_checklist_hidden_at: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

// Imita la cadena de supabase-js: from().select().eq()…, que se espera con
// await o termina en single(). Un update del perfil devuelve el perfil con
// los cambios, como hace la base; los inserts quedan anotados en `inserts`.
let cambios: Record<string, unknown> = {}
// Lo que una prueba cambia del perfil guardado, antes de cualquier update.
let perfilBase: Record<string, unknown> = {}
let inserts: { tabla: string; fila: unknown }[] = []
// Las tablas de cada update y delete que no son del perfil, en orden.
let escrituras: string[] = []
// Lo que devuelve cada tabla al leerla. Vacío salvo que la prueba lo llene.
let filas: Record<string, unknown[]> = {}

// Sin red: los inserts fallan como falla fetch cuando no hay señal.
let sinRed = false

function consultaSimulada(tabla: string) {
  let leyendo = true
  const respuesta = () =>
    sinRed && !leyendo
      ? Promise.reject(new TypeError('Failed to fetch'))
      : Promise.resolve({ data: leyendo ? (filas[tabla] ?? []) : null, error: null })
  const consulta = {
    select: () => consulta,
    insert: (fila: unknown) => {
      leyendo = false
      if (!sinRed) inserts.push({ tabla, fila })
      return consulta
    },
    upsert: (fila: unknown) => {
      leyendo = false
      inserts.push({ tabla, fila })
      return consulta
    },
    update: (c: Record<string, unknown>) => {
      leyendo = false
      if (tabla === 'profiles') cambios = c
      else escrituras.push(`update ${tabla}`)
      return consulta
    },
    delete: () => {
      leyendo = false
      escrituras.push(`delete ${tabla}`)
      return consulta
    },
    eq: () => consulta,
    or: () => consulta,
    is: () => consulta,
    in: () => consulta,
    gte: () => consulta,
    lt: () => consulta,
    range: () => consulta,
    order: () => consulta,
    limit: () => consulta,
    single: () => Promise.resolve({ data: { ...perfilSimulado, ...perfilBase, ...cambios }, error: null }),
    then: (bien: (r: unknown) => unknown, mal: (e: unknown) => unknown) => respuesta().then(bien, mal),
  }
  return consulta
}

let sesion: Session | null = null
// Las funciones de la base llamadas por RPC, en orden.
let llamadasRpc: string[] = []
const signInWithOAuth = vi.fn(() => Promise.resolve({ error: null }))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: sesion } }),
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
      signOut: () => Promise.resolve({ error: null }),
      signInWithOAuth,
      oauth: {
        getAuthorizationDetails: (id: string) =>
          Promise.resolve({
            data: {
              authorization_id: id,
              redirect_uri: 'https://ia.ejemplo.com/callback',
              client: { id: 'c1', name: 'Claude', uri: '', logo_uri: '' },
              user: { id: 'usuario-1', email: 'persona@ejemplo.com' },
              scope: 'email',
            },
            error: null,
          }),
        approveAuthorization: (id: string) =>
          Promise.resolve({ data: { redirect_url: `https://ia.ejemplo.com/callback?code=${id}` }, error: null }),
        denyAuthorization: () => Promise.resolve({ data: { redirect_url: 'https://ia.ejemplo.com/callback?error=access_denied' }, error: null }),
        listGrants: () =>
          Promise.resolve({
            data: [{ client: { id: 'c1', name: 'Claude', uri: '', logo_uri: '' }, scopes: ['email'], granted_at: '2026-12-08T12:00:00Z' }],
            error: null,
          }),
        revokeGrant: (o: { clientId: string }) => {
          llamadasRpc.push(`revokeGrant ${o.clientId}`)
          return Promise.resolve({ data: {}, error: null })
        },
      },
    },
    from: consultaSimulada,
    rpc: (nombre: string) => {
      llamadasRpc.push(nombre)
      return Promise.resolve({ data: null, error: null })
    },
  },
}))

// Salir hacia la IA tras el permiso del MCP: se anota a dónde.
let salidas: string[] = []
vi.mock('@/lib/leave', () => ({ leaveTo: (url: string) => salidas.push(url) }))

// Los archivos de Exportar no se descargan en la prueba: se anotan.
let descargas: { nombre: string; contenido: string; mime: string }[] = []
let binarios: { nombre: string; blob: Blob }[] = []
vi.mock('@/lib/download', () => ({
  withBom: (contenido: string) => contenido,
  downloadBlob: (nombre: string, blob: Blob) => {
    binarios.push({ nombre, blob })
  },
  downloadText: (nombre: string, contenido: string, mime: string) => {
    descargas.push({ nombre, contenido, mime })
  },
}))

const { App } = await import('./App')

describe('esqueleto de la aplicación', () => {
  beforeEach(() => {
    sesion = null
    cambios = {}
    perfilBase = {}
    inserts = []
    escrituras = []
    filas = {}
    sinRed = false
    descargas = []
    binarios = []
    localStorage.clear()
    llamadasRpc = []
    salidas = []
    sessionStorage.clear()
    // Si una prueba sin señal se corta a la mitad, la siguiente parte con red.
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
    window.history.pushState({}, '', '/')
  })

  it('sin sesión muestra el login con Google', async () => {
    render(<App />)
    expect(await screen.findByRole('button', { name: /Continuar con Google/ })).toBeInTheDocument()
    expect(screen.queryByLabelText('Contraseña')).not.toBeInTheDocument()
  })

  it('el botón pide el login a Google y vuelve al mismo origen', async () => {
    render(<App />)
    const usuario = userEvent.setup()

    await usuario.click(await screen.findByRole('button', { name: /Continuar con Google/ }))
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
  })

  it('si Google rechaza el login, lo dice y limpia la URL', async () => {
    window.history.pushState({}, '', '/?error=access_denied&error_description=Acceso%20denegado')
    render(<App />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Acceso denegado')
    expect(window.location.search).toBe('')
  })

  it('con sesión muestra las cinco áreas y parte en Hoy', async () => {
    sesion = sesionSimulada
    render(<App />)

    // En el teléfono, cada área está una vez: en la barra inferior. El menú
    // lateral ni se monta (pide datos de todo y ahí no se ve).
    for (const area of ['Hoy', 'Horario', 'Tareas', 'Gimnasio', 'Plata']) {
      expect(await screen.findAllByRole('link', { name: area })).toHaveLength(1)
    }
    expect(screen.queryByRole('button', { name: 'Cerrar el menú' })).not.toBeInTheDocument()
    expect(await screen.findByText('Qué vence')).toBeInTheDocument()
  })

  it('en el escritorio, el menú lateral da contexto de cada área y se cierra con [', async () => {
    const ancho = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query.includes('min-width: 1024px'),
          media: query,
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
          dispatchEvent: () => false,
        }) as MediaQueryList,
    )
    try {
      const t = '2026-10-01T00:00:00Z'
      filas = {
        tasks: [
          {
            id: 't1',
            user_id: 'usuario-1',
            title: 'Pagar la luz',
            notes: null,
            category_id: null,
            schedule_block_id: null,
            due_on: '2026-01-05',
            due_time: null,
            priority: 0,
            completed_at: null,
            import_id: null,
            created_at: t,
            updated_at: t,
          },
        ],
      }
      sesion = sesionSimulada
      window.history.pushState({}, '', '/tasks')
      render(<App />)
      const usuario = userEvent.setup()

      // La línea de contexto de Tareas avisa la atrasada, y «Vence pronto» la deja completar ahí.
      const tareas = await screen.findByRole('link', { name: /^Tareas.*1 atrasada/ })
      expect(tareas).toBeInTheDocument()
      expect(screen.getByText('Resto del día')).toBeInTheDocument()
      expect(screen.getAllByRole('checkbox', { name: 'Completar: Pagar la luz' }).length).toBeGreaterThan(0)

      await usuario.keyboard('[[')
      expect(await screen.findByRole('button', { name: 'Abrir el menú' })).toBeInTheDocument()
      expect(localStorage.getItem('lock-in:sidebar-closed')).toBe('1')
      await usuario.keyboard('[[')
      expect(await screen.findByRole('button', { name: 'Cerrar el menú' })).toBeInTheDocument()
    } finally {
      ancho.mockRestore()
    }
  })

  it('cada pestaña lleva a su pantalla', async () => {
    sesion = sesionSimulada
    render(<App />)
    const usuario = userEvent.setup()

    const [pestañaPlata] = await screen.findAllByRole('link', { name: 'Plata' })
    await usuario.click(pestañaPlata!)
    expect(await screen.findByText('¿Cómo te entra la plata?')).toBeInTheDocument()

    const [pestañaGimnasio] = await screen.findAllByRole('link', { name: 'Gimnasio' })
    await usuario.click(pestañaGimnasio!)
    expect(await screen.findByText('Pendientes para empezar')).toBeInTheDocument()
  })

  it('el avatar lleva a Ajustes, que no es una pestaña', async () => {
    sesion = sesionSimulada
    render(<App />)

    await usuarioHaceClicEn('Ajustes')
    expect(await screen.findByRole('link', { name: /^Persona/ })).toHaveAttribute('href', '/settings/account')
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument()
    // En el teléfono no hay teclado físico: los atajos no están en el índice.
    expect(screen.queryByRole('link', { name: /Atajos/ })).not.toBeInTheDocument()
  })

  it('el índice de Ajustes resume cada sección, y de una sección se vuelve a él', async () => {
    sesion = sesionSimulada
    filas = { envelopes: [{ id: 's1', name: 'Viejo', archived_at: '2026-12-01T12:00:00Z' }] }
    window.history.pushState({}, '', '/settings')
    render(<App />)
    const usuario = userEvent.setup()

    const preferencias = await screen.findByRole('link', { name: /^Preferencias/ })
    await waitFor(() => expect(preferencias).toHaveTextContent('CLP · kg · semana desde el lunes'))
    expect(screen.getByRole('link', { name: /^Gimnasio.*Descanso/ })).toHaveTextContent('Descanso 90 s · salto 2,5 kg')
    await waitFor(() => expect(screen.getByRole('link', { name: /^Archivados/ })).toHaveTextContent('1 elemento'))
    await waitFor(() => expect(screen.getByRole('link', { name: /^Conexiones/ })).toHaveTextContent('1 conectada · Claude'))

    await usuario.click(preferencias)
    expect(await screen.findByRole('heading', { name: 'Preferencias', level: 1 })).toBeInTheDocument()
    await usuario.click(screen.getAllByRole('link', { name: 'Ajustes' })[0]!)
    expect(await screen.findByRole('heading', { name: 'Ajustes', level: 1 })).toBeInTheDocument()
  })

  it('en el escritorio, Ajustes abre Preferencias y el menú muestra una sección a la vez', async () => {
    sesion = sesionSimulada
    const ancho = vi
      .spyOn(window, 'matchMedia')
      .mockImplementation(
        (query: string) =>
          ({ matches: query.includes('min-width: 1024px'), media: query, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList,
      )
    try {
      window.history.pushState({}, '', '/settings')
      render(<App />)
      const usuario = userEvent.setup()
      const menu = within(await screen.findByRole('navigation', { name: 'Secciones de Ajustes' }))
      await waitFor(() => expect(menu.getByRole('link', { name: 'Preferencias' })).toHaveAttribute('aria-current', 'page'))
      expect(await screen.findByLabelText('Nombre')).toBeInTheDocument()

      await usuario.click(menu.getByRole('link', { name: 'Apariencia' }))
      expect(await screen.findByRole('radio', { name: 'Claro' })).toBeInTheDocument()
      expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument()

      // «?» abre la lista de atajos y Ctrl , vuelve a Ajustes.
      await usuario.keyboard('?')
      expect(await screen.findByRole('heading', { name: 'Atajos de teclado', level: 2 })).toBeInTheDocument()
      await usuario.keyboard('{Control>},{/Control}')
      expect(await screen.findByRole('heading', { name: 'Preferencias', level: 2 })).toBeInTheDocument()
    } finally {
      ancho.mockRestore()
    }
  })

  it('Ajustes muestra las preferencias guardadas en el perfil', async () => {
    sesion = sesionSimulada
    render(<App />)

    await usuarioHaceClicEn('Ajustes')
    await usuarioHaceClicEn(/^Preferencias/)
    expect(await screen.findByLabelText('Nombre')).toHaveValue('Persona')
    expect(screen.getByRole('button', { name: 'Moneda: CLP · Peso chileno' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zona horaria: Santiago · América' })).toBeInTheDocument()
  })

  it('Ajustes guarda al elegir, sin botón, y avisa que quedó guardado', async () => {
    sesion = sesionSimulada
    render(<App />)
    const usuario = userEvent.setup()

    await usuarioHaceClicEn('Ajustes')
    await usuarioHaceClicEn(/^Preferencias/)
    expect(screen.queryByRole('button', { name: 'Guardar' })).not.toBeInTheDocument()

    await usuario.click(await screen.findByRole('button', { name: 'Moneda: CLP · Peso chileno' }))
    await usuario.click(await screen.findByRole('radio', { name: 'USD · Dólar estadounidense' }))

    // Moneda y decimales viajan juntos (D5).
    expect(cambios).toEqual({ currency: 'USD', currency_decimals: 2 })
    expect(await screen.findByText('Guardado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Moneda: USD · Dólar estadounidense' })).toBeInTheDocument()
  })

  it('la zona horaria se elige en dos pasos: región y ciudad', async () => {
    sesion = sesionSimulada
    render(<App />)
    const usuario = userEvent.setup()

    await usuarioHaceClicEn('Ajustes')
    await usuarioHaceClicEn(/^Preferencias/)
    await usuario.click(await screen.findByRole('button', { name: 'Zona horaria: Santiago · América' }))
    await usuario.click(screen.getByRole('button', { name: /^Europa/ }))
    const ciudades = within(screen.getByRole('radiogroup', { name: 'Ciudades de Europa' }))
    await usuario.click(ciudades.getByRole('radio', { name: /^Madrid/ }))
    expect(cambios).toEqual({ timezone: 'Europe/Madrid' })
  })

  it('la primera vez, la zona se toma del dispositivo', async () => {
    perfilBase = { onboarded_at: null }
    const zona = vi
      .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
      .mockReturnValue({ timeZone: 'America/Mexico_City' } as Intl.ResolvedDateTimeFormatOptions)
    try {
      sesion = sesionSimulada
      render(<App />)
      await waitFor(() => expect(cambios).toMatchObject({ timezone: 'America/Mexico_City' }))
      expect(cambios.onboarded_at).toEqual(expect.any(String))
    } finally {
      zona.mockRestore()
    }
  })

  it('la zona horaria se busca y el nombre se guarda al salir del campo', async () => {
    sesion = sesionSimulada
    render(<App />)
    const usuario = userEvent.setup()

    await usuarioHaceClicEn('Ajustes')
    await usuarioHaceClicEn(/^Preferencias/)
    await usuario.click(await screen.findByRole('button', { name: 'Zona horaria: Santiago · América' }))
    await usuario.type(screen.getByRole('searchbox', { name: 'Buscar ciudad' }), 'lima')
    const zonas = within(screen.getByRole('radiogroup', { name: 'Zona horaria' }))
    expect(zonas.getAllByRole('radio')).toHaveLength(1)
    await usuario.click(zonas.getByRole('radio', { name: /^Lima/ }))
    expect(cambios).toEqual({ timezone: 'America/Lima' })

    const nombre = screen.getByLabelText('Nombre')
    await usuario.clear(nombre)
    await usuario.type(nombre, '  Otra  {Enter}')
    expect(cambios).toEqual({ display_name: 'Otra' })
  })

  it('el tema del perfil se aplica al entrar y cambia al tocarlo en Ajustes', async () => {
    sesion = sesionSimulada
    render(<App />)

    await usuarioHaceClicEn('Ajustes')
    await usuarioHaceClicEn(/^Apariencia/)
    const claro = await screen.findByRole('radio', { name: 'Claro' })
    expect(document.documentElement.dataset.theme).toBe('system')
    expect(screen.getByRole('radio', { name: 'Sistema' })).toBeChecked()

    await userEvent.setup().click(claro)
    expect(document.documentElement.dataset.theme).toBe('light')
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Claro' })).toBeChecked())
    expect(cambios).toEqual({ theme: 'light' })
  })
})

describe('cáscara', () => {
  beforeEach(() => {
    sesion = sesionSimulada
    cambios = {}
    perfilBase = {}
    inserts = []
    escrituras = []
    filas = {}
    sinRed = false
    descargas = []
    binarios = []
    localStorage.clear()
    llamadasRpc = []
    salidas = []
    sessionStorage.clear()
    // Si una prueba sin señal se corta a la mitad, la siguiente parte con red.
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
    window.history.pushState({}, '', '/')
  })

  it('+ → Tarea → escribir → Enter crea la tarea sin salir de la pantalla', async () => {
    render(<App />)
    const usuario = userEvent.setup()

    await usuario.click(await screen.findByRole('button', { name: 'Registrar', expanded: false }))
    const hoja = await screen.findByRole('dialog', { name: 'Registrar' })
    expect(hoja).toHaveAttribute('open')

    await usuario.click(screen.getByRole('button', { name: /^Tarea/ }))
    const campo = await screen.findByRole('textbox', { name: 'Agregar tarea' })
    expect(campo).toHaveFocus()
    await usuario.keyboard('Leer cap. 4{Enter}')

    expect(inserts).toEqual([
      // La cola (lib/outbox.ts) manda siempre una lista, aunque sea de una fila.
      { tabla: 'tasks', fila: [expect.objectContaining({ title: 'Leer cap. 4', user_id: 'usuario-1', priority: 0 })] },
    ])
    // Sigue en Hoy: la tarea se creó desde donde se estaba.
    expect(await tituloDelArea()).toBe('Hoy')
  })

  it('sin señal, la tarea se anota igual, avisa que está pendiente y se envía sola al volver la red', async () => {
    render(<App />)
    const usuario = userEvent.setup()
    await screen.findByRole('button', { name: 'Registrar', expanded: false })
    sinRed = true
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    window.dispatchEvent(new Event('offline'))

    await usuario.click(screen.getByRole('button', { name: 'Registrar', expanded: false }))
    await usuario.click(await screen.findByRole('button', { name: /^Tarea/ }))
    await screen.findByRole('textbox', { name: 'Agregar tarea' })
    await usuario.keyboard('Comprar pan{Enter}')

    // No hubo error: quedó en la cola y el aviso lo dice.
    expect(await screen.findByText('Sin conexión · 1 pendiente de sincronizar')).toBeInTheDocument()
    expect(inserts).toEqual([])
    expect(screen.queryByText(/no se pud(o|ieron) guardar$/)).not.toBeInTheDocument()

    // Vuelve la señal: la cola la envía sola y el aviso desaparece.
    sinRed = false
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
    window.dispatchEvent(new Event('online'))
    await waitFor(() => expect(inserts).toEqual([{ tabla: 'tasks', fila: [expect.objectContaining({ title: 'Comprar pan' })] }]))
    await waitFor(() => expect(screen.queryByText(/de sincronizar|Sincronizando/)).not.toBeInTheDocument())
  })

  it('+ → Gasto viene con el último sobre elegido y registra en 4 toques', async () => {
    const sobre = (id: string, name: string, sort_order: number) => ({
      id,
      user_id: 'usuario-1',
      name,
      fill_rule: 'residual',
      fill_value: 0,
      cap_amount: null,
      cap_period: 'none',
      rollover: true,
      sweep_to_envelope_id: null,
      sort_order,
      target_minor: null,
      target_date: null,
      achieved_at: null,
      group_id: null,
      archived_at: null,
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-10-01T00:00:00Z',
    })
    filas = {
      envelopes: [sobre('ahorro', 'Ahorro', 0), sobre('vida', 'Vida diaria', 1)],
      movements: [
        {
          id: 'm1',
          user_id: 'usuario-1',
          kind: 'expense',
          envelope_from: 'vida',
          envelope_to: null,
          amount_minor: 2000,
          note: null,
          occurred_at: '2026-10-28T12:00:00Z',
          batch_id: null,
          import_id: null,
          created_at: '2026-10-28T12:00:00Z',
          updated_at: '2026-10-28T12:00:00Z',
        },
      ],
    }
    render(<App />)
    const usuario = userEvent.setup()

    await usuario.click(await screen.findByRole('button', { name: 'Registrar', expanded: false }))
    await usuario.click(screen.getByRole('button', { name: /^Gasto/ }))
    expect(await screen.findByRole('radio', { name: /^Vida diaria/, checked: true })).toBeInTheDocument()

    for (const tecla of ['4', '5', '0', '0']) await usuario.click(screen.getByRole('button', { name: tecla }))
    // La línea bajo los chips dice cómo queda el sobre, y nunca impide guardar.
    expect(screen.getByText(/^Vida diaria queda en/)).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Guardar $4.500' }))

    expect(inserts).toEqual([
      {
        tabla: 'movements',
        fila: [
          expect.objectContaining({ kind: 'expense', envelope_from: 'vida', amount_minor: 4500, user_id: 'usuario-1' }),
        ],
      },
    ])
    expect(await screen.findByText('Gasto de $4.500 en Vida diaria')).toBeInTheDocument()
  })

  it('Plata: borrar un sobre pide mantenerlo presionado, avisa que no se recupera y suelta sus referencias', async () => {
    filas = {
      envelopes: [
        {
          id: 'vida',
          user_id: 'usuario-1',
          name: 'Vida diaria',
          fill_rule: 'residual',
          fill_value: 0,
          cap_amount: null,
          cap_period: 'none',
          rollover: true,
          sweep_to_envelope_id: null,
          sort_order: 0,
          target_minor: null,
          target_date: null,
          achieved_at: null,
          group_id: null,
          archived_at: null,
          created_at: '2026-10-01T00:00:00Z',
          updated_at: '2026-10-01T00:00:00Z',
        },
      ],
      movements: [
        {
          id: 'm1',
          user_id: 'usuario-1',
          kind: 'income',
          envelope_from: null,
          envelope_to: 'vida',
          amount_minor: 10000,
          note: null,
          occurred_at: '2026-10-28T12:00:00Z',
          batch_id: null,
          import_id: null,
          created_at: '2026-10-28T12:00:00Z',
          updated_at: '2026-10-28T12:00:00Z',
        },
      ],
    }
    window.history.pushState({}, '', '/money')
    render(<App />)
    const usuario = userEvent.setup()

    // Un toque abre la edición, y ahí no hay «Borrar».
    const tarjeta = await screen.findByRole('button', { name: /^Vida diaria/ })
    await usuario.click(tarjeta)
    expect(await screen.findByRole('dialog', { name: 'Editar sobre' })).toHaveAttribute('open')
    expect(screen.queryByRole('button', { name: /Borrar/ })).not.toBeInTheDocument()
    await usuario.keyboard('{Escape}')

    // Clic derecho en el escritorio abre el menú (en el teléfono, mantener presionado abre el borrado).
    fireEvent.contextMenu(tarjeta)
    await usuario.click(await screen.findByRole('menuitem', { name: /^Borrar…/ }))
    expect(await screen.findByRole('dialog', { name: '¿Borrar «Vida diaria»?' })).toHaveAttribute('open')
    expect(screen.getByText('su único movimiento')).toBeInTheDocument()
    expect(screen.getByText('No se puede recuperar.')).toBeInTheDocument()
    // Archivar va primero, como acción principal.
    expect(screen.getByRole('button', { name: /^Archivar en su lugar/ })).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Borrar para siempre' }))
    await waitFor(() =>
      expect(escrituras).toEqual([
        'update envelopes',
        'update envelopes',
        'delete period_closures',
        'delete movements',
        'delete envelopes',
      ]),
    )
  })

  it('Plata: archivar un sobre con saldo pide pasarlo a otro y guarda la transferencia', async () => {
    const sobre = (id: string, name: string, sort_order: number) => ({
      id,
      user_id: 'usuario-1',
      name,
      fill_rule: sort_order === 0 ? 'residual' : 'percent',
      fill_value: sort_order === 0 ? 0 : 2000,
      cap_amount: null,
      cap_period: 'none',
      rollover: true,
      sweep_to_envelope_id: null,
      sort_order,
      target_minor: null,
      target_date: null,
      achieved_at: null,
      group_id: null,
      archived_at: null,
      created_at: '2026-10-01T00:00:00Z',
      updated_at: '2026-10-01T00:00:00Z',
    })
    filas = {
      envelopes: [sobre('ahorro', 'Ahorro', 0), sobre('gustos', 'Gustos', 1)],
      movements: [
        {
          id: 'm1',
          user_id: 'usuario-1',
          kind: 'income',
          envelope_from: null,
          envelope_to: 'gustos',
          amount_minor: 2500,
          note: null,
          occurred_at: '2026-10-28T12:00:00Z',
          batch_id: null,
          import_id: null,
          created_at: '2026-10-28T12:00:00Z',
          updated_at: '2026-10-28T12:00:00Z',
        },
      ],
    }
    window.history.pushState({}, '', '/money')
    render(<App />)
    const usuario = userEvent.setup()

    await usuario.click(await screen.findByRole('button', { name: /^Gustos/ }))
    await usuario.click(await screen.findByRole('button', { name: 'Archivar este sobre' }))
    expect(await screen.findByRole('dialog', { name: 'Archivar «Gustos»' })).toHaveAttribute('open')
    // Ahorro viene elegido: es el que recibe lo que sobra.
    expect(screen.getByRole('radio', { name: /^Ahorro/ })).toHaveAttribute('aria-checked', 'true')

    await usuario.click(screen.getByRole('button', { name: 'Mover $2.500 y archivar' }))
    await waitFor(() => expect(escrituras).toEqual(['update envelopes']))
    expect(inserts).toEqual([
      {
        tabla: 'movements',
        fila: [
          expect.objectContaining({
            kind: 'transfer',
            envelope_from: 'gustos',
            envelope_to: 'ahorro',
            amount_minor: 2500,
          }),
        ],
      },
    ])
  })

  it('Horario: un bloque nuevo se guarda con su horario', async () => {
    window.history.pushState({}, '', '/schedule')
    render(<App />)
    const usuario = userEvent.setup()

    await usuario.click(await screen.findByRole('button', { name: 'Nuevo bloque' }))
    await usuario.type(await screen.findByLabelText('Título'), 'Cálculo II')
    await usuario.click(screen.getByRole('radio', { name: 'Martes' }))
    await usuario.click(screen.getByRole('button', { name: 'Guardar bloque' }))

    await waitFor(() => expect(inserts.map((i) => i.tabla)).toEqual(['schedule_blocks', 'schedule_slots']))
    expect(inserts[0]?.fila).toMatchObject({ title: 'Cálculo II', color: 'azul', user_id: 'usuario-1' })
    expect(inserts[1]?.fila).toEqual([
      expect.objectContaining({ weekday: 2, starts_at: '08:30', ends_at: '10:00', user_id: 'usuario-1' }),
    ])
  })

  it('Gimnasio: la primera vez muestra la bienvenida, y «Saltar» la marca vista', async () => {
    perfilBase = { gym_welcome_seen_at: null }
    window.history.pushState({}, '', '/gym')
    render(<App />)
    const usuario = userEvent.setup()

    expect(await screen.findByRole('heading', { name: 'Arma tu rutina una vez' })).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Saltar' }))
    expect(await screen.findByText('Pendientes para empezar')).toBeInTheDocument()
  })

  it('Gimnasio: un preset crea los ejercicios, la rutina y sus ejercicios', async () => {
    window.history.pushState({}, '', '/gym')
    render(<App />)
    const usuario = userEvent.setup()

    await usuario.click(await screen.findByRole('button', { name: /^Cuerpo completo/ }))

    await waitFor(() => expect(inserts.map((i) => i.tabla)).toEqual(['exercises', 'routines', 'routine_exercises']))
    expect(inserts[0]?.fila).toHaveLength(6)
    expect(inserts[1]?.fila).toEqual([expect.objectContaining({ name: 'Cuerpo completo', user_id: 'usuario-1' })])
    // La plancha es por tiempo: lleva segundos, no repeticiones.
    expect(inserts[2]?.fila).toContainEqual(
      expect.objectContaining({ target_seconds: 45, target_reps: null, target_sets: 3 }),
    )
  })

  it('Sesión: sin barra inferior, y «Listo» anota la serie con lo de los steppers', async () => {
    const t = '2026-10-29T19:00:00Z'
    filas = {
      workouts: [
        {
          id: 'w1',
          user_id: 'usuario-1',
          routine_id: 'r1',
          started_at: t,
          ended_at: null,
          notes: null,
          import_id: null,
          created_at: t,
          updated_at: t,
        },
      ],
      routines: [
        {
          id: 'r1',
          user_id: 'usuario-1',
          name: 'Torso',
          sort_order: 0,
          archived_at: null,
          import_id: null,
          created_at: t,
          updated_at: t,
        },
      ],
      routine_exercises: [
        {
          id: 'ri1',
          user_id: 'usuario-1',
          routine_id: 'r1',
          exercise_id: 'e1',
          sort_order: 0,
          target_sets: 3,
          target_reps: 8,
          target_seconds: null,
          rest_seconds: 120,
          created_at: t,
          updated_at: t,
        },
      ],
      exercises: [
        {
          id: 'e1',
          user_id: 'usuario-1',
          name: 'Press banca',
          muscle_group: 'Pecho',
          is_custom: false,
          measure: 'reps_weight',
          archived_at: null,
          created_at: t,
          updated_at: t,
        },
      ],
    }
    window.history.pushState({}, '', '/gym/session/w1')
    render(<App />)
    const usuario = userEvent.setup()

    expect(await screen.findByRole('heading', { name: 'Press banca' })).toBeInTheDocument()
    // La barra del teléfono queda inerte (escondida); el menú lateral del escritorio no.
    const navs = screen.getAllByRole('navigation', { name: 'Áreas', hidden: true })
    expect(navs.filter((n) => n.hasAttribute('inert'))).toHaveLength(1)

    await usuario.click(screen.getByRole('button', { name: 'Más 2,5 kg' }))
    await usuario.click(screen.getByRole('button', { name: 'Listo · serie 1 de 3' }))

    expect(inserts).toEqual([
      {
        tabla: 'workout_sets',
        fila: [
          expect.objectContaining({
            workout_id: 'w1',
            exercise_id: 'e1',
            set_index: 1,
            reps: 8,
            weight_grams: 2500,
            is_warmup: false,
          }),
        ],
      },
    ])
    expect(await screen.findByRole('timer')).toHaveTextContent('2:00')
  })

  it('Sesión: los calentamientos salen del peso de la vez pasada y van antes de las efectivas', async () => {
    const t = '2026-10-29T19:00:00Z'
    const antes = '2026-10-25T19:00:00Z'
    filas = {
      workouts: [
        { id: 'w0', user_id: 'usuario-1', routine_id: 'r1', started_at: antes, ended_at: antes, notes: null, import_id: null, created_at: antes, updated_at: antes },
        { id: 'w1', user_id: 'usuario-1', routine_id: 'r1', started_at: t, ended_at: null, notes: null, import_id: null, created_at: t, updated_at: t },
      ],
      routines: [{ id: 'r1', user_id: 'usuario-1', name: 'Torso', sort_order: 0, archived_at: null, import_id: null, created_at: t, updated_at: t }],
      routine_exercises: [
        { id: 'ri1', user_id: 'usuario-1', routine_id: 'r1', exercise_id: 'e1', sort_order: 0, warmup_sets: 2, target_sets: 3, target_reps: 8, target_seconds: null, rest_seconds: 120, created_at: t, updated_at: t },
      ],
      exercises: [
        { id: 'e1', user_id: 'usuario-1', name: 'Press banca', muscle_group: 'Pecho', is_custom: false, measure: 'reps_weight', equipment: 'free_weight', archived_at: null, created_at: t, updated_at: t },
      ],
      workout_sets: [
        { id: 's0', user_id: 'usuario-1', workout_id: 'w0', exercise_id: 'e1', set_index: 1, reps: 8, weight_grams: 60_000, duration_seconds: null, rpe: null, is_warmup: false, created_at: antes, updated_at: antes },
      ],
    }
    window.history.pushState({}, '', '/gym/session/w1')
    render(<App />)
    const usuario = userEvent.setup()

    expect(await screen.findByRole('heading', { name: 'Press banca' })).toBeInTheDocument()
    // 60 kg de trabajo: 50 % y 75 % → 30 y 45 kg, con 8 y 5 repeticiones.
    expect(await screen.findByRole('button', { name: /^C · 50 %: 8 × 30, la que sigue/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /^C · 75 %: 5 × 45/ })).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Listo · calentamiento 1' }))

    expect(inserts[0]).toEqual({
      tabla: 'workout_sets',
      fila: [expect.objectContaining({ reps: 8, weight_grams: 30_000, is_warmup: true })],
    })
    // Después de un calentamiento se descansa 60 s, no lo de la rutina.
    expect(await screen.findByRole('timer')).toHaveTextContent('1:00')
  })

  it('Gimnasio en el escritorio: tablero sin empezar sesiones, y rutinas en tabla que se edita', async () => {
    const ancho = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query.includes('min-width: 1024px'),
          media: query,
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
          dispatchEvent: () => false,
        }) as MediaQueryList,
    )
    try {
      const t = '2026-10-29T19:00:00Z'
      filas = {
        routines: [{ id: 'r1', user_id: 'usuario-1', name: 'Torso A', sort_order: 0, archived_at: null, import_id: null, created_at: t, updated_at: t }],
        routine_exercises: [
          { id: 'ri1', user_id: 'usuario-1', routine_id: 'r1', exercise_id: 'e1', sort_order: 0, warmup_sets: 2, target_sets: 3, target_reps: 8, target_seconds: null, rest_seconds: 120, created_at: t, updated_at: t },
        ],
        exercises: [
          { id: 'e1', user_id: 'usuario-1', name: 'Press banca', muscle_group: 'Pecho', is_custom: false, measure: 'reps_weight', equipment: 'free_weight', archived_at: null, created_at: t, updated_at: t },
        ],
      }
      window.history.pushState({}, '', '/gym')
      render(<App />)
      const usuario = userEvent.setup()

      expect(await screen.findByText('Semanas cumpliendo')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Empezar sesión' })).not.toBeInTheDocument()

      await usuario.click(screen.getByRole('radio', { name: 'Rutinas' }))
      expect(await screen.findByText('Series efectivas')).toBeInTheDocument()
      expect(screen.getByText('Press banca')).toBeInTheDocument()
      await usuario.click(screen.getByRole('button', { name: 'Editar' }))
      expect(screen.getByRole('textbox', { name: 'Nombre de la rutina' })).toHaveValue('Torso A')
      expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeInTheDocument()
    } finally {
      ancho.mockRestore()
    }
  })

  describe('bienvenida', () => {
    const NUEVA = {
      onboarding_seen_at: null,
      onboarding_hidden_at: null,
      onboarding_dismissed_at: null,
      tips_seen: [],
    }

    beforeEach(() => {
      sesion = sesionSimulada
      perfilBase = NUEVA
    })

    it('una cuenta nueva ve el saludo, el recorrido y el cierre, y llega a Hoy con el consejo del +', async () => {
      render(<App />)
      const usuario = userEvent.setup()

      expect(await screen.findByRole('heading', { name: 'Te damos la bienvenida a Lock In' })).toBeInTheDocument()
      await usuario.click(screen.getByRole('button', { name: 'Ver cómo funciona' }))
      for (const titulo of ['Todo lo de hoy, en una pantalla', 'Cuatro áreas, siempre a mano', 'Anota en segundos', 'Trae lo que ya tienes']) {
        expect(screen.getByRole('heading', { name: titulo })).toBeInTheDocument()
        await usuario.click(screen.getByRole('button', { name: 'Siguiente' }))
      }
      expect(screen.getByRole('heading', { name: 'Ya sabes lo básico' })).toBeInTheDocument()
      expect(cambios).not.toHaveProperty('onboarding_seen_at')
      await usuario.click(screen.getByRole('button', { name: 'Ir a Hoy' }))

      await waitFor(() => expect(cambios).toHaveProperty('onboarding_seen_at', expect.any(String)))
      expect(screen.queryByRole('heading', { name: 'Ya sabes lo básico' })).not.toBeInTheDocument()

      const consejo = await screen.findByRole('note', { name: 'Un consejo' })
      await usuario.click(within(consejo).getByRole('button', { name: 'Entendido' }))
      await waitFor(() => expect(cambios).toEqual({ tips_seen: ['fab'] }))
      expect(screen.queryByRole('note', { name: 'Un consejo' })).not.toBeInTheDocument()
    })

    it('se puede saltar desde cualquier pantalla, también con Esc', async () => {
      render(<App />)
      const usuario = userEvent.setup()
      await usuario.click(await screen.findByRole('button', { name: 'Ver cómo funciona' }))
      const ventana = screen.getByRole('dialog', { name: 'Todo lo de hoy, en una pantalla' })
      // Esc en un <dialog> llega como «cancel».
      fireEvent(ventana, new Event('cancel', { cancelable: true }))
      await waitFor(() => expect(cambios).toHaveProperty('onboarding_seen_at', expect.any(String)))
      expect(ventana).not.toBeInTheDocument()
    })

    it('una cuenta que ya la vio, o un perfil guardado sin las columnas, no la ve', async () => {
      perfilBase = {}
      render(<App />)
      expect(await screen.findByText('Qué vence')).toBeInTheDocument()
      await waitFor(() => expect(screen.getByText(/, Persona$/)).toBeInTheDocument())
      expect(screen.queryByText('Te damos la bienvenida a Lock In')).not.toBeInTheDocument()
      expect(screen.queryByText(/Primeros pasos/)).not.toBeInTheDocument()
      expect(screen.queryByRole('note')).not.toBeInTheDocument()
    })

    it('los primeros pasos salen de los datos, «Ahora no» deja la franja y «No mostrar más» los quita', async () => {
      const t = '2026-12-01T12:00:00Z'
      perfilBase = { ...NUEVA, onboarding_seen_at: t, tips_seen: ['fab'] }
      filas = { routines: [{ id: 'r1', name: 'Torso', sort_order: 0, archived_at: null, created_at: t }] }
      render(<App />)
      const usuario = userEvent.setup()

      // Hay una rutina y una IA conectada; no hay tareas, sobres ni importaciones.
      expect(await screen.findByText('Primeros pasos · 2 de 5')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /^Armar una rutina\s*Hecho/ })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /^Crear tus sobres\s*Opcional/ })).toBeInTheDocument()

      await usuario.click(screen.getByRole('button', { name: 'Ahora no' }))
      await usuario.click(await screen.findByRole('button', { name: /Siguiente: traer datos de otra app/ }))
      await usuario.click(await screen.findByRole('button', { name: 'No mostrar más' }))
      await waitFor(() => expect(screen.queryByText(/Primeros pasos/)).not.toBeInTheDocument())
      expect(cambios).toEqual({ onboarding_dismissed_at: expect.any(String) })

      await usuario.click(screen.getByRole('button', { name: 'Deshacer' }))
      expect(await screen.findByText('Arma Lock In a tu manera')).toBeInTheDocument()
    })

    it('la primera tarea y los sobres se crean desde su hoja', async () => {
      perfilBase = { ...NUEVA, onboarding_seen_at: '2026-12-01T12:00:00Z', tips_seen: ['fab'] }
      render(<App />)
      const usuario = userEvent.setup()

      await usuario.click(await screen.findByRole('button', { name: /^Anotar tu primera tarea/ }))
      expect(screen.getByRole('button', { name: 'Agregar tarea' })).toBeDisabled()
      await usuario.type(screen.getByLabelText('Nueva tarea'), 'Comprar pan')
      await usuario.click(screen.getByRole('button', { name: 'Sin fecha' }))
      await usuario.click(screen.getByRole('button', { name: 'Agregar tarea' }))
      await waitFor(() => expect(inserts.map((i) => i.tabla)).toEqual(['tasks']))
      expect(JSON.stringify(inserts[0]?.fila)).toContain('"due_on":null')

      await usuario.click(screen.getByRole('button', { name: /^Crear tus sobres/ }))
      await usuario.click(await screen.findByRole('checkbox', { name: /^Ocio/ }))
      await usuario.click(screen.getByRole('button', { name: 'Crear 2 sobres' }))
      await waitFor(() => expect(inserts).toHaveLength(2))
      expect(inserts[1]).toMatchObject({
        tabla: 'envelopes',
        fila: [
          { name: 'Comida', fill_rule: 'fixed', sort_order: 0, user_id: 'usuario-1' },
          { name: 'Transporte', fill_rule: 'fixed', sort_order: 1, user_id: 'usuario-1' },
        ],
      })
    })

    it('con todo hecho se despide, y «Cerrar» la quita', async () => {
      const t = '2026-12-01T12:00:00Z'
      perfilBase = { ...NUEVA, onboarding_seen_at: t, tips_seen: ['fab'] }
      filas = {
        imports: [{ id: 'i1', area: 'tasks', file_name: 'a.csv', row_count: 1, created_at: t }],
        // Lo archivado también cuenta.
        routines: [{ id: 'r1', name: 'Torso', sort_order: 0, archived_at: t, created_at: t }],
        envelopes: [{ id: 's1', name: 'Viejo', sort_order: 0, archived_at: t, created_at: t }],
        tasks: [{ id: 't1', title: 'Pagar', due_on: null, category_id: null, priority: 0, completed_at: null, created_at: t }],
      }
      render(<App />)
      expect(await screen.findByText('Lock In ya es tuyo')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
      await waitFor(() => expect(screen.queryByText('Lock In ya es tuyo')).not.toBeInTheDocument())
    })

    it('Ajustes › Ayuda la vuelve a abrir y recupera los primeros pasos', async () => {
      const t = '2026-12-01T12:00:00Z'
      perfilBase = { onboarding_seen_at: t, onboarding_hidden_at: t, onboarding_dismissed_at: t, tips_seen: ['fab'] }
      window.history.pushState({}, '', '/settings/help')
      render(<App />)
      const usuario = userEvent.setup()

      await usuario.click(await screen.findByRole('button', { name: 'Ver la bienvenida' }))
      await usuario.click(await screen.findByRole('button', { name: 'Explorar por mi cuenta' }))
      expect(screen.queryByText('Te damos la bienvenida a Lock In')).not.toBeInTheDocument()
      expect(await screen.findByText('Arma Lock In a tu manera')).toBeInTheDocument()
      expect(cambios).toEqual({ onboarding_hidden_at: null, onboarding_dismissed_at: null })
    })
  })

  it('Hoy: lo que vence hoy se completa con un toque y ofrece Deshacer', async () => {
    const hoy = dayOf(new Date(), 'America/Santiago')
    const t = '2026-10-01T00:00:00Z'
    filas = {
      tasks: [
        {
          id: 't1',
          user_id: 'usuario-1',
          title: 'Entregar informe',
          notes: null,
          category_id: null,
          schedule_block_id: null,
          due_on: hoy,
          due_time: null,
          priority: 1,
          completed_at: null,
          import_id: null,
          created_at: t,
          updated_at: t,
        },
      ],
    }
    render(<App />)
    const usuario = userEvent.setup()

    await usuario.click(await screen.findByRole('checkbox', { name: 'Completar: Entregar informe' }))
    expect(await screen.findByText('Completada: Entregar informe')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeInTheDocument()
  })

  it('en el teléfono, deslizar a la izquierda pasa al área siguiente', async () => {
    render(<App />)
    await screen.findByText('Qué vence')
    const zona = screen.getByRole('main').parentElement!.parentElement!
    const dedo = { pointerId: 1, pointerType: 'touch', isPrimary: true }

    // jsdom mide la pantalla en 1024 px: hay que pasar el 20 % (unos 205 px).
    fireEvent.pointerDown(zona, { ...dedo, clientX: 800, clientY: 400 })
    fireEvent.pointerMove(zona, { ...dedo, clientX: 750, clientY: 402 })
    fireEvent.pointerMove(zona, { ...dedo, clientX: 100, clientY: 405 })
    // La vecina (Horario) ya estaba armada al costado, y la pista se movió con el dedo.
    expect(screen.getByText('Horario', { selector: 'p' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('main').parentElement?.style.translate).toBe('-700px 0'))
    fireEvent.pointerUp(zona, { ...dedo, clientX: 100, clientY: 405 })

    // Llega cuando termina la animación de soltar.
    await waitFor(() => expect(screen.getAllByRole('heading', { level: 1 })[0]).toHaveTextContent('Horario'))
  })

  it('en el escritorio, Archivados va dentro de Ajustes y vacío explica cómo archivar', async () => {
    const ancho = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query.includes('min-width: 1024px'),
          media: query,
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
          dispatchEvent: () => false,
        }) as MediaQueryList,
    )
    try {
      window.history.pushState({}, '', '/settings/archived')
      render(<App />)

      expect(await screen.findByRole('heading', { name: 'Archivados', level: 2 })).toBeInTheDocument()
      const secciones = screen.getByRole('navigation', { name: 'Secciones de Ajustes' })
      expect(within(secciones).getByRole('link', { name: 'Archivados' })).toHaveAttribute('aria-current', 'page')
      // Vacío: dice de dónde sale lo archivado y no muestra el buscador.
      expect(await screen.findByText('No hay sobres archivados')).toBeInTheDocument()
      expect(screen.queryByRole('searchbox', { name: 'Buscar en archivados' })).not.toBeInTheDocument()
    } finally {
      ancho.mockRestore()
    }
  })

  it('Archivados: una rutina se restaura con un toque y ofrece Deshacer', async () => {
    const t = '2026-12-01T12:00:00Z'
    filas = { routines: [{ id: 'r1', name: 'Torso viejo', sort_order: 0, archived_at: t, created_at: t }], routine_exercises: [] }
    window.history.pushState({}, '', '/settings/archived')
    render(<App />)

    await userEvent.click(await screen.findByRole('radio', { name: 'Rutinas · 1' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Restaurar Torso viejo' }))
    await waitFor(() => expect(escrituras).toEqual(['update routines']))
    expect(await screen.findByText('Restauraste Torso viejo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeInTheDocument()
  })

  it('en el escritorio, 1–5 cambian de área y N abre Registrar', async () => {
    render(<App />)
    const usuario = userEvent.setup()
    await screen.findByText('Qué vence')

    await usuario.keyboard('5')
    expect(await tituloDelArea()).toBe('Plata')

    await usuario.keyboard('n')
    expect(await screen.findByRole('dialog', { name: 'Registrar' })).toHaveAttribute('open')
  })

  it('los atajos no se disparan mientras se escribe', async () => {
    window.history.pushState({}, '', '/settings/preferences')
    render(<App />)
    const usuario = userEvent.setup()

    await usuario.type(await screen.findByLabelText('Nombre'), '5')
    expect(screen.getByLabelText('Nombre')).toHaveValue('Persona5')
    expect(await tituloDelArea()).toBe('Preferencias')
  })

  it('el avatar muestra las iniciales del nombre del perfil', async () => {
    render(<App />)
    expect((await screen.findAllByText('P')).length).toBeGreaterThan(0)
  })

  it('Exportar descarga lo elegido: un CSV suelto, un .zip o un JSON', async () => {
    sesion = sesionSimulada
    filas = {
      envelopes: [{ id: 'sobre-1', name: 'Vida diaria' }],
      movements: [
        {
          id: 'm1',
          kind: 'expense',
          envelope_from: 'sobre-1',
          envelope_to: null,
          amount_minor: 4500,
          note: '=1+1',
          occurred_at: '2026-12-08T16:42:00Z',
          batch_id: null,
        },
      ],
    }
    window.history.pushState({}, '', '/settings')
    render(<App />)

    await userEvent.click(await screen.findByRole('link', { name: /^Exportar/ }))
    expect(await screen.findByRole('heading', { name: 'Exportar', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Último: nunca')).toBeInTheDocument()

    // Todo en CSV va en un .zip con un archivo por área.
    await userEvent.click(screen.getByRole('button', { name: 'Descargar lock-in.zip' }))
    await waitFor(() => expect(binarios).toHaveLength(1))
    expect(binarios[0]?.nombre).toMatch(/^lock-in-\d{4}-\d{2}-\d{2}\.zip$/)
    expect(await screen.findByText('Último: hoy')).toBeInTheDocument()

    // Solo Plata baja suelto, listo para volver a importarlo.
    for (const area of ['Horario', 'Tareas', 'Gimnasio', 'Ajustes']) {
      await userEvent.click(screen.getByRole('checkbox', { name: area }))
    }
    await userEvent.click(screen.getByRole('button', { name: 'Descargar lock-in-movimientos.csv' }))
    await waitFor(() => expect(descargas).toHaveLength(1))
    const csv = descargas[0]
    expect(csv?.nombre).toMatch(/^lock-in-movimientos-\d{4}-\d{2}-\d{2}\.csv$/)
    expect(csv?.mime).toBe('text/csv')
    // La nota que parece fórmula sale protegida.
    expect(csv?.contenido).toBe(
      'fecha,tipo,monto,sobre_origen,sobre_destino,nota,lote\r\n' +
        "2026-12-08T13:42:00-03:00,gasto,4500,Vida diaria,,'=1+1,\r\n",
    )
    // El JSON lleva las tablas de lo elegido: solo Plata, y después todo.
    await userEvent.click(screen.getByRole('radio', { name: 'JSON' }))
    await userEvent.click(screen.getByRole('button', { name: 'Descargar lock-in.json' }))
    await waitFor(() => expect(descargas).toHaveLength(2))
    expect(Object.keys(JSON.parse(descargas[1]?.contenido ?? '{}').tables).sort()).toEqual(['envelopes', 'movements', 'period_closures'])
    for (const area of ['Horario', 'Tareas', 'Gimnasio', 'Ajustes']) {
      await userEvent.click(screen.getByRole('checkbox', { name: area }))
    }
    await userEvent.click(await screen.findByRole('button', { name: 'Descargar lock-in.json' }))
    await waitFor(() => expect(descargas).toHaveLength(3))
    const json = descargas[2]
    expect(json?.nombre).toMatch(/^lock-in-\d{4}-\d{2}-\d{2}\.json$/)
    const respaldo = JSON.parse(json?.contenido ?? '{}')
    expect(respaldo.app).toBe('lock-in')
    expect(respaldo.format_version).toBe(1)
    expect(Object.keys(respaldo.tables)).toHaveLength(15)
    expect(respaldo.tables.movements).toHaveLength(1)
  })

  it('Importar muestra los errores por línea, guarda con su import_id y se puede deshacer', async () => {
    sesion = sesionSimulada
    filas = {
      envelopes: [{ id: 'sobre-1', name: 'Vida diaria', archived_at: null }],
      imports: [{ id: 'imp-viejo', area: 'movements', file_name: 'enero.csv', row_count: 3, created_at: '2026-12-01T12:00:00Z' }],
    }
    window.history.pushState({}, '', '/settings')
    render(<App />)

    await userEvent.click(await screen.findByRole('link', { name: /^Importar/ }))
    expect(await screen.findByRole('heading', { name: 'Importar', level: 1 })).toBeInTheDocument()
    const campo = screen.getByLabelText('Archivo CSV')
    // Hasta elegir el área no se puede subir nada.
    expect(campo).toBeDisabled()
    await userEvent.click(screen.getByRole('radio', { name: 'Plata' }))
    await waitFor(() => expect(campo).toBeEnabled())

    // Un archivo con un sobre que no existe: no deja importar y dice qué crear.
    const malo = 'fecha,tipo,monto,sobre_origen,sobre_destino\n2026-12-08,gasto,4500,Salidas,\n'
    await userEvent.upload(campo, new File([malo], 'malo.csv', { type: 'text/csv' }))
    expect(await screen.findByText(/Hay 1 fila con problemas/)).toBeInTheDocument()
    expect(screen.getByText(/No hay un sobre llamado «Salidas»/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Importar \d/ })).not.toBeInTheDocument()

    // Uno bueno, guardado desde un Excel en español (punto y coma, día primero).
    const bueno = '\uFEFFfecha;tipo;monto;sobre_origen;sobre_destino;nota\n08-12-2026;gasto;4500;vida diaria;;Almuerzo\n09-12-2026;gasto;1200;Vida diaria;;\n'
    await userEvent.upload(campo, new File([bueno], 'diciembre.csv', { type: 'text/csv' }))
    expect(await screen.findByText('2 filas listas.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Importar 2 filas a Plata' }))
    expect(await screen.findByText('Importaste 2 filas a Plata')).toBeInTheDocument()

    const importacion = inserts.find((i) => i.tabla === 'imports')?.fila as { id: string; area: string; row_count: number }
    expect(importacion).toMatchObject({ area: 'movements', file_name: 'diciembre.csv', row_count: 2 })
    const movimientos = inserts.find((i) => i.tabla === 'movements')?.fila as { import_id: string; amount_minor: number; envelope_from: string }[]
    expect(movimientos).toHaveLength(2)
    expect(movimientos[0]).toMatchObject({ import_id: importacion.id, amount_minor: 4500, envelope_from: 'sobre-1', note: 'Almuerzo' })

    // Recién importado se deshace con un toque.
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    await waitFor(() => expect(escrituras).toEqual(['delete imports']))
    expect(await screen.findByText('Importación deshecha')).toBeInTheDocument()
    escrituras = []

    // Una más vieja, desde la lista, pide una segunda confirmación.
    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }))
    expect(escrituras).not.toContain('delete imports')
    await userEvent.click(screen.getByRole('button', { name: 'Sí, deshacer' }))
    await waitFor(() => expect(escrituras).toContain('delete imports'))
  })

  it('Borrar mi cuenta ofrece exportar, pide escribir BORRAR y recién ahí llama a la base', async () => {
    sesion = sesionSimulada
    // La ruta vieja lleva a Cuenta, donde vive ahora.
    window.history.pushState({}, '', '/settings/delete-account')
    render(<App />)
    const usuario = userEvent.setup()

    expect(await screen.findByRole('link', { name: 'exportar tus datos' })).toHaveAttribute('href', '/settings/export')
    await usuario.click(screen.getByRole('button', { name: 'Borrar mi cuenta…' }))

    const borrar = screen.getByRole('button', { name: 'Borrar para siempre' })
    const campo = screen.getByLabelText('Escribe BORRAR para confirmar')
    await usuario.type(campo, 'borra')
    expect(borrar).toBeDisabled()
    await usuario.type(campo, 'r{Enter}')
    await waitFor(() => expect(llamadasRpc).toEqual(['delete_my_account']))
  })

  it('MCP: la pantalla de permiso muestra quién pide entrar y «Permitir» vuelve a la IA con el código', async () => {
    sesion = sesionSimulada
    window.history.pushState({}, '', '/oauth/consent?authorization_id=auth-1')
    render(<App />)

    expect(await screen.findByRole('heading', { name: '¿Dejar que Claude use tu Lock In?' })).toBeInTheDocument()
    expect(screen.getByText('ia.ejemplo.com')).toBeInTheDocument()
    // El correo ya va en «Entraría con tu cuenta …»: no se repite como si fuera leer mensajes.
    expect(screen.queryByText(/correo/)).not.toBeInTheDocument()
    expect(screen.queryByText('Además verá')).not.toBeInTheDocument()
    // Sin la cáscara: no hay barra de áreas.
    expect(screen.queryByRole('link', { name: 'Plata' })).not.toBeInTheDocument()

    // Parte en «Solo leer»; la persona elige control total.
    expect(screen.getByRole('radio', { name: 'Solo leer' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Control total' }))
    await userEvent.click(screen.getByRole('button', { name: 'Permitir' }))
    await waitFor(() => expect(salidas).toEqual(['https://ia.ejemplo.com/callback?code=auth-1']))
    // El nivel quedó guardado antes de volver a la IA.
    expect(inserts).toContainEqual({
      tabla: 'mcp_grants',
      fila: { user_id: 'usuario-1', client_id: 'c1', level: 'full' },
    })
  })

  it('Conexiones lista las IA con su nivel, lo cambia y quita el acceso con confirmación', async () => {
    filas = { mcp_grants: [{ client_id: 'c1', level: 'write' }] }
    window.history.pushState({}, '', '/settings/connections')
    render(<App />)

    expect(await screen.findByText('Claude')).toBeInTheDocument()
    expect(await screen.findByRole('radio', { name: 'Leer y anotar' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Solo leer' }))
    await waitFor(() =>
      expect(inserts).toContainEqual({ tabla: 'mcp_grants', fila: { user_id: 'usuario-1', client_id: 'c1', level: 'read' } }),
    )

    await userEvent.click(screen.getByRole('button', { name: 'Desconectar Claude' }))
    expect(llamadasRpc).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Sí, desconectar Claude' }))
    await waitFor(() => expect(llamadasRpc).toEqual(['revokeGrant c1']))
    await waitFor(() => expect(escrituras).toContain('delete mcp_grants'))
  })

  it('MCP: sin sesión pide entrar y, al volver de Google, regresa a la pantalla de permiso', async () => {
    sesion = null
    window.history.pushState({}, '', '/oauth/consent?authorization_id=auth-2')
    const { unmount } = render(<App />)
    await userEvent.click(await screen.findByRole('button', { name: /Google/ }))
    expect(signInWithOAuth).toHaveBeenCalled()
    unmount()

    // Google devuelve al origen, ya con sesión.
    sesion = sesionSimulada
    window.history.pushState({}, '', '/')
    render(<App />)
    expect(await screen.findByRole('heading', { name: '¿Dejar que Claude use tu Lock In?' })).toBeInTheDocument()
  })
})

// El título del área: va dos veces (cabecera del teléfono y del escritorio).
async function tituloDelArea() {
  const [titulo] = await screen.findAllByRole('heading', { level: 1 })
  return titulo?.textContent
}

async function usuarioHaceClicEn(nombre: string | RegExp) {
  const usuario = userEvent.setup()
  await usuario.click(await screen.findByRole('link', { name: nombre }))
}
