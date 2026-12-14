import { useLayoutEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { Avatar } from '@/components/ui/Avatar'
import { IconoIzquierda } from '@/components/ui/icons'
import { useAuth } from '@/features/auth/auth-context'
import { iniciales } from '@/lib/initials'
import { useMediaQuery } from '@/lib/media'
import { useArchivedCount } from './archived'
import { useProfile } from './profile'
import { GROUPS, SECTIONS, sectionOf } from './sections'
import type { Section } from './sections'
import { SignOutButton } from './SignOutButton'

/**
 * Ajustes v2 (paquete de diseño del 13-dic): una sección por pantalla.
 *
 * Teléfono: `/settings` es un índice y cada fila abre su sección, que trae
 * «‹ Ajustes» arriba. Escritorio: el menú de secciones queda a la izquierda y
 * a la derecha se ve solo la elegida, con un ancho de lectura de 720 px.
 *
 * Las secciones solo ponen su contenido: el título, la descripción, volver y
 * la animación de entrada son de acá.
 */
export function SettingsLayout() {
  const { pathname } = useLocation()
  const escritorio = useMediaQuery('(min-width: 1024px)')
  const seccion = sectionOf(pathname)

  // Para saber si al índice se llega desde una sección (entra desde la
  // izquierda) o desde otra área (ahí ya anima la cáscara).
  const [visita, setVisita] = useState({ pathname, movida: false })
  if (visita.pathname !== pathname) setVisita({ pathname, movida: true })

  // Cada sección parte arriba, aunque el índice haya quedado a media página.
  useLayoutEffect(() => {
    if (document.documentElement.scrollTop > 0) document.documentElement.scrollTop = 0
  }, [pathname])

  if (escritorio) {
    return (
      <div className="grid grid-cols-[240px_minmax(0,720px)] items-start justify-center gap-10 xl:grid-cols-[280px_minmax(0,720px)] xl:gap-16">
        <Menu actual={seccion} />
        <div key={pathname} className="settings-fade flex min-w-0 flex-col gap-5.5">
          {seccion && (
            <header className="flex min-h-18.5 flex-col gap-1.5 px-1">
              <h2 className="text-[30px] leading-tight font-semibold tracking-[-0.02em]">{seccion.label}</h2>
              <p className="text-[15px] text-ink-muted">{seccion.desc}</p>
            </header>
          )}
          <Outlet />
        </div>
      </div>
    )
  }

  if (!seccion) {
    return (
      <div key={pathname} className={visita.movida ? 'settings-back' : ''}>
        <Outlet />
      </div>
    )
  }

  return (
    <div key={pathname} className="settings-in flex flex-col gap-4.5">
      <header className="flex flex-col gap-1">
        <Link
          to="/settings"
          className="-ml-2 flex h-12 w-fit items-center gap-1 pr-3 text-[15px] text-ink-muted hover:text-ink"
        >
          <IconoIzquierda className="text-[22px]" />
          Ajustes
        </Link>
        <h1 className="px-1 text-[26px] leading-tight font-semibold tracking-[-0.02em]">{seccion.label}</h1>
        <p className="px-1 text-body-sm text-ink-muted">{seccion.desc}</p>
      </header>
      <Outlet />
    </div>
  )
}

function Menu({ actual }: { actual: Section | null }) {
  const { session } = useAuth()
  const nombre = useProfile().data?.display_name
  const correo = session?.user.email
  const archivados = useArchivedCount()

  return (
    <div className="sticky top-14 flex h-[calc(100dvh-7rem)] flex-col gap-4.5 overflow-y-auto">
      <h1 className="px-3 text-[30px] leading-tight font-semibold tracking-[-0.02em]">Ajustes</h1>
      <nav aria-label="Secciones de Ajustes" className="flex flex-col gap-4.5">
        {GROUPS.map((grupo) => (
          <div key={grupo} className="flex flex-col gap-0.5">
            <p className="px-3 pb-1.5 text-caption font-semibold text-ink-faint">{grupo}</p>
            {SECTIONS.filter((s) => s.group === grupo).map((s) => {
              const elegida = s.id === actual?.id
              return (
                <Link
                  key={s.id}
                  to={`/settings/${s.id}`}
                  aria-current={elegida ? 'page' : undefined}
                  className={`relative flex h-11.5 shrink-0 items-center gap-3 rounded-lg px-3 text-[15px] transition-colors duration-(--duration-fast) -outline-offset-2 ${
                    elegida ? 'bg-surface-raised font-semibold' : 'hover:bg-surface'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-3 left-0 w-0.75 rounded-r-[3px] bg-accent transition-opacity duration-(--duration-fast) ${
                      elegida ? '' : 'opacity-0'
                    }`}
                  />
                  <s.Icono className={`text-lg ${elegida ? 'text-accent-text' : 'text-ink-faint'}`} />
                  <span className="flex-1">{s.label}</span>
                  {s.id === 'archived' && archivados > 0 && (
                    <span
                      aria-hidden="true"
                      className="grid h-5.5 min-w-5.5 place-items-center rounded-full bg-surface-raised px-1.5 text-[11px] font-semibold text-ink-muted"
                    >
                      {archivados}
                    </span>
                  )}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-2 pt-2">
        <Link
          to="/settings/account"
          aria-label="Tu cuenta"
          className="flex items-center gap-2.5 rounded-[14px] border border-line bg-surface px-3 py-2.5 hover:border-line-strong"
        >
          <Avatar iniciales={iniciales(nombre, correo)} className="size-9" />
          <span className="flex min-w-0 flex-1 flex-col">
            {nombre && <span className="truncate text-body-sm font-medium">{nombre}</span>}
            <span className="truncate text-caption text-ink-faint">{correo}</span>
          </span>
        </Link>
        <SignOutButton className="h-10.5 rounded-lg border border-line text-body-sm font-medium text-danger" />
      </div>
    </div>
  )
}
