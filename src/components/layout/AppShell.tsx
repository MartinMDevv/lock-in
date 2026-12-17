import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { AREAS } from './areas'
import { RegisterSheet } from './RegisterSheet'
import { Sidebar } from './Sidebar'
import { useMediaQuery, useTyping } from '@/lib/media'
import { useShortcuts } from './shortcuts'
import { useAreaSwipe } from './swipe'
import { TodayPage } from '@/features/today/TodayPage'
import { SchedulePage } from '@/features/schedule/SchedulePage'
import { TasksPage } from '@/features/tasks/TasksPage'
import { GymPage } from '@/features/gym/GymPage'
import { MoneyPage } from '@/features/money/MoneyPage'
import { IconoMas } from '@/components/ui/icons'
import { Avatar } from '@/components/ui/Avatar'
import { iniciales } from '@/lib/initials'
import { SyncStatus } from './SyncStatus'
import { useAuth } from '@/features/auth/auth-context'
import { useFirstRunTimezone, useProfile, useProfileTheme } from '@/features/settings/profile'
import { FabTip } from '@/features/welcome/FabTip'
import { Welcome } from '@/features/welcome/Welcome'
import { useWelcome } from '@/features/welcome/welcome'

/** Las pantallas de las áreas, en el orden de AREAS: las vecinas quedan armadas a los costados para deslizar. */
const PAGINAS = [TodayPage, SchedulePage, TasksPage, GymPage, MoneyPage] as const

/** Título de la cabecera según dónde estemos parados. */
function tituloDeRuta(pathname: string): string {
  if (pathname.startsWith('/settings')) return 'Ajustes'
  if (pathname.startsWith('/gym/')) return 'Gimnasio'
  return AREAS.find((a) => a.to === pathname)?.etiqueta ?? 'Lock In'
}

/**
 * Ancho del contenido en el escritorio, según el diseño: cada área tiene el
 * que le acomoda (una lista de tareas a lo ancho de 1920 px no se lee).
 */
function anchoDeRuta(pathname: string): string {
  // Ajustes lleva su propia lista de secciones a la izquierda (paquete 6).
  if (pathname.startsWith('/settings')) return 'lg:max-w-340'
  if (pathname === '/tasks') return 'lg:max-w-190'
  if (pathname === '/schedule') return 'lg:max-w-360'
  return 'lg:max-w-320'
}

/**
 * La cáscara: una sola estructura que cambia de forma a los 1024 px.
 *
 * Teléfono: barra inferior de cinco pestañas al alcance del pulgar, con una
 * pastilla que se desliza a la elegida, y el botón + flotante encima.
 * Escritorio: menú lateral de 224 px con los atajos 1–5 y «Registrar · N».
 *
 * Las dos navegaciones están siempre en la página y el CSS muestra una u
 * otra; así no hay que medir la pantalla con JavaScript.
 */
export function AppShell() {
  const { pathname, state } = useLocation()
  const navigate = useNavigate()
  const { session } = useAuth()
  const perfil = useProfile()
  useProfileTheme()
  useFirstRunTimezone()
  const [registrando, setRegistrando] = useState(false)

  const bienvenida = useWelcome()
  const nombre = perfil.data?.display_name
  const avatar = iniciales(nombre, session?.user.email)
  const activa = AREAS.findIndex((a) => a.to === pathname)
  // En la sesión de gimnasio la pantalla es toda para la serie: la barra
  // inferior y el + se esconden hacia abajo (diseño, sección Estructura).
  const enSesion = pathname.startsWith('/gym/session')
  // Escribiendo en un campo de la página: el teclado ocupa la parte de abajo y
  // la barra y el + se esconden igual que en la sesión, para no quedar encima de él.
  const escribiendo = useTyping()
  const esconderAbajo = enSesion || escribiendo
  // Ajustes trae su propio título y no lleva el +: tapaba los interruptores de abajo (Ajustes v2).
  const enAjustes = pathname === '/settings' || pathname.startsWith('/settings/')

  const escritorio = useMediaQuery('(min-width: 1024px)')
  const [menuCerrado, setMenuCerrado] = useState(leerMenuCerrado)
  function alternarMenu() {
    setMenuCerrado(!menuCerrado)
    guardarMenuCerrado(!menuCerrado)
  }

  useShortcuts({
    ...Object.fromEntries(AREAS.map((a, i) => [String(i + 1), () => void navigate(a.to)])),
    n: () => setRegistrando(true),
    '[': alternarMenu,
    '?': () => void navigate('/settings/shortcuts'),
  })

  // Deslizar entre áreas (teléfono). Al llegar se navega sin el fundido de
  // entrada: la pantalla ya entró con el dedo.
  const puedeDeslizar = !escritorio && activa >= 0 && !enSesion
  const {
    track: pista,
    pill: pastilla,
    handlers: gestos,
  } = useAreaSwipe({
    enabled: puedeDeslizar,
    index: activa,
    count: AREAS.length,
    onCommit: (i) => {
      const area = AREAS[i]
      if (!area) return
      // Sin scrollTo aquí: la ruta nueva se dibuja uno o más cuadros después
      // (React Router navega en una transición) y, mientras, la vecina, alineada
      // con el scroll de antes, se veía corrida. El scroll vuelve arriba en
      // useAreaSwipe, en el mismo cuadro en que aparece la pantalla nueva.
      void navigate(area.to, { state: { deslizado: true } })
    },
  })
  const porDeslizar = (state as { deslizado?: boolean } | null)?.deslizado === true
  const vecinas = puedeDeslizar
    ? ([-1, 1] as const).flatMap((lado) => {
        const area = AREAS[activa + lado]
        const Pagina = PAGINAS[activa + lado]
        return area && Pagina ? [{ lado, area, Pagina }] : []
      })
    : []

  // Ctrl K (⌘K en Mac) abre Registrar mientras no exista la paleta de comandos,
  // y Ctrl , abre Ajustes.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const tecla = e.key.toLowerCase()
      if (tecla !== 'k' && tecla !== ',') return
      if (document.querySelector('dialog[open]')) return
      e.preventDefault()
      if (tecla === 'k') setRegistrando(true)
      else void navigate('/settings')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate])

  // overflow-x-clip: durante el fundido de entrada el contenido se corre
  // 10 px a la derecha. Sin recortarlo, Chrome en Android agranda la
  // ventana y la barra inferior y el + se van hacia abajo, fuera de vista.
  return (
    <div className="min-h-dvh overflow-x-clip lg:grid lg:grid-cols-[auto_1fr]">
      {/* ── Menú lateral: solo escritorio. En el teléfono ni se monta: pide
          datos de las cinco áreas que ahí no se muestran. ── */}
      {escritorio && (
        <Sidebar
          pathname={pathname}
          closed={menuCerrado}
          onToggle={alternarMenu}
          onRegister={() => setRegistrando(true)}
          avatar={<Avatar iniciales={avatar} className="size-8.5" />}
          name={nombre ?? session?.user.email ?? ''}
        />
      )}

      <div
        className="relative flex min-h-dvh flex-col"
        // pan-y: el scroll vertical sigue siendo del navegador, y lo horizontal
        // llega a los handlers del deslizamiento.
        style={puedeDeslizar ? { touchAction: 'pan-y' } : undefined}
        {...gestos}
      >
        {/* La pista: lo que se mueve con el dedo. Las vecinas van a los costados,
            ya armadas, para que al deslizar no haya que construir nada. */}
        <div ref={pista} className="relative flex grow flex-col">
          {/* Cabecera del teléfono: título del área y el avatar, que abre Ajustes. Ajustes trae la suya. */}
          {!enAjustes && (
            <header className={`flex items-center justify-between px-4 pt-4 pb-2 lg:hidden ${enSesion ? 'hidden' : ''}`}>
              <h1 className="text-title font-semibold">{tituloDeRuta(pathname)}</h1>
              <NavLink to="/settings" aria-label="Ajustes" className="rounded-full">
                <Avatar iniciales={avatar} className="size-11" />
              </NavLink>
            </header>
          )}

          {/* pb en teléfono: aire para que la barra y el + no tapen lo último.
              La key reinicia el contenedor al cambiar de área, y eso dispara el
              fundido con 10 px de desplazamiento del diseño (salvo si se llegó
              deslizando: ahí la pantalla ya entró con el dedo). Ajustes es una sola
              pantalla con su menú: sus secciones se animan adentro. */}
          <main
            key={enAjustes ? '/settings' : pathname}
            className={`mx-auto w-full grow px-4 pt-3 transition-[opacity,translate] ${
              enSesion ? 'pb-[calc(24px+env(safe-area-inset-bottom))]' : 'pb-[calc(160px+env(safe-area-inset-bottom))]'
            } duration-(--duration-base) ease-out ${
              enAjustes ? 'lg:px-16 lg:py-14' : 'lg:px-14 lg:pt-10 lg:pb-10'
            } ${
              porDeslizar ? '' : 'starting:translate-x-2.5 starting:opacity-0'
            } ${anchoDeRuta(pathname)}`}
          >
            {/* Ajustes pone su título sobre su lista de secciones: aquí se repetiría. */}
            {!enAjustes && (
              <h1 className="mb-6 hidden text-title font-semibold lg:block">{tituloDeRuta(pathname)}</h1>
            )}
            <Outlet />
          </main>

          {vecinas.map(({ lado, area, Pagina }) => (
            <div
              key={area.to}
              data-vecina
              aria-hidden="true"
              inert
              className="pointer-events-none absolute top-0 h-dvh overflow-hidden"
              style={{ left: `${lado * 100}%`, right: `${-lado * 100}%` }}
            >
              <div className="flex items-center justify-between px-4 pt-4 pb-2">
                <p className="text-title font-semibold">{area.etiqueta}</p>
                <Avatar iniciales={avatar} className="size-11" />
              </div>
              <div className="px-4 pt-3">
                <Pagina />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Botón + y barra inferior: solo teléfono ── */}
      <button
        type="button"
        aria-label="Registrar"
        aria-expanded={registrando}
        onClick={() => setRegistrando(true)}
        inert={enSesion || enAjustes}
        className={`fixed right-4 bottom-[calc(80px+env(safe-area-inset-bottom))] z-20 grid size-14 place-items-center rounded-2xl bg-accent text-accent-ink shadow-fab transition-[scale,translate] duration-(--duration-moderate) ease-out active:scale-94 lg:hidden ${
          esconderAbajo || enAjustes ? 'translate-y-[calc(100%+120px)]' : ''
        }`}
      >
        <IconoMas
          className={`text-2xl transition-[rotate] duration-(--duration-moderate) ease-glide ${registrando ? 'rotate-45' : ''}`}
          strokeWidth={2}
        />
      </button>

      <nav
        aria-label="Áreas"
        inert={enSesion}
        className={`fixed inset-x-0 bottom-0 z-10 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] transition-[translate] duration-(--duration-moderate) ease-out lg:hidden ${
          esconderAbajo ? 'translate-y-full' : ''
        }`}
      >
        <div className="relative grid h-16 grid-cols-5">
          {/* La pastilla: una sola, que se desliza a la pestaña elegida. */}
          <span
            aria-hidden="true"
            ref={pastilla}
            className={`pointer-events-none absolute top-[9px] left-0 flex w-1/5 justify-center transition-[translate,opacity] duration-(--duration-moderate) ease-glide ${
              activa < 0 ? 'opacity-0' : ''
            }`}
            // Mientras se desliza, la mueve el gesto directo en el DOM, en la misma proporción que la pantalla.
            style={{ translate: `${Math.max(0, activa) * 100}% 0` }}
          >
            <span className="h-7.5 w-14 rounded-full bg-surface-raised" />
          </span>
          {AREAS.map(({ to, etiqueta, Icono }, i) => {
            const elegida = i === activa
            return (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={`relative flex flex-col items-center justify-center gap-1 text-caption transition-colors duration-150 ${
                  elegida ? 'font-semibold text-ink' : 'font-medium text-ink-muted'
                }`}
              >
                <span className="grid h-7.5 w-14 place-items-center">
                  <Icono
                    className={`text-[22px] transition-colors duration-150 ${elegida ? 'text-accent-text' : ''}`}
                    strokeWidth={1.6}
                  />
                </span>
                {etiqueta}
              </NavLink>
            )
          })}
        </div>
      </nav>

      {/* La primera vez (o al pedirla): la bienvenida sobre Hoy, y al llegar un consejo sobre el +. */}
      {bienvenida.show && <Welcome startAt={bienvenida.show} onDone={bienvenida.finish} />}
      {bienvenida.showTip && !registrando && <FabTip desktop={escritorio} onDone={bienvenida.markTip} />}

      <RegisterSheet
        open={registrando}
        onClose={() => {
          setRegistrando(false)
          // Quien ya abrió Registrar no necesita el consejo.
          bienvenida.markTip()
        }}
      />
      {/* Sin señal, lo pendiente de sincronizar y lo que no se pudo guardar (F5). */}
      <SyncStatus />
    </div>
  )
}

const CLAVE_MENU = 'lock-in:sidebar-closed'

/** Si el menú lateral quedó cerrado la última vez. Es una comodidad de este navegador. */
function leerMenuCerrado(): boolean {
  try {
    return localStorage.getItem(CLAVE_MENU) === '1'
  } catch {
    return false
  }
}

function guardarMenuCerrado(cerrado: boolean) {
  try {
    localStorage.setItem(CLAVE_MENU, cerrado ? '1' : '0')
  } catch {
    // Sin almacenamiento (incógnito estricto): el menú abre abierto la próxima vez.
  }
}
