import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useProfile, useUpdateProfile } from '@/features/settings/profile'

/**
 * Cuándo va la bienvenida y cuándo el consejo del +. Los dos, solo en Hoy.
 *
 * La bienvenida sale sola si el perfil nunca la vio, o si se pide navegando a
 * Hoy con `{ state: { welcome: 'hello' | 'tour' } }` (Ajustes › Ayuda y «Ver
 * el recorrido»).
 *
 * Se compara con `null` y no con «vacío»: un perfil guardado en el teléfono
 * antes de la migración 13 no trae las columnas, y ahí no hay que mostrar nada.
 */
export function useWelcome() {
  const { pathname, state } = useLocation()
  const navigate = useNavigate()
  const perfil = useProfile().data
  const { mutate } = useUpdateProfile()
  // Si guardar falla, que no vuelva a aparecer encima en esta misma visita.
  const [vista, setVista] = useState(false)

  const pedida = (state as { welcome?: unknown } | null)?.welcome
  const primeraVez = perfil?.onboarding_seen_at === null && !vista
  const enHoy = pathname === '/'
  const show: 'hello' | 'tour' | null = !enHoy
    ? null
    : pedida === 'tour' || pedida === 'hello'
      ? pedida
      : primeraVez
        ? 'hello'
        : null

  const faltaConsejo = Array.isArray(perfil?.tips_seen) && !perfil.tips_seen.includes('fab')

  function finish() {
    setVista(true)
    if (perfil?.onboarding_seen_at === null) mutate({ onboarding_seen_at: new Date().toISOString() })
    // Se limpia el pedido, o recargar la página la abriría de nuevo.
    if (pedida !== undefined) void navigate('/', { replace: true, state: null })
  }

  return {
    show,
    finish,
    showTip: enHoy && show === null && faltaConsejo,
    markTip() {
      if (faltaConsejo) mutate({ tips_seen: [...perfil.tips_seen, 'fab'] })
    },
  }
}
