import type { ReactNode } from 'react'
import { failedEmpty } from '@/lib/query-status'
import { useProfile } from './profile'
import type { Profile } from './profile'

/** Espera el perfil antes de mostrar una sección que lo edita, y dice si no llegó. */
export function WithProfile({ children }: { children: (perfil: Profile) => ReactNode }) {
  const perfil = useProfile()
  if (perfil.data) return <>{children(perfil.data)}</>
  if (failedEmpty(perfil)) {
    return (
      <p role="alert" className="px-1 text-body-sm text-danger">
        No se pudo cargar el perfil. Revisa la conexión y vuelve a abrir Ajustes.
      </p>
    )
  }
  return <p className="px-1 text-body-sm text-ink-muted">Cargando…</p>
}
