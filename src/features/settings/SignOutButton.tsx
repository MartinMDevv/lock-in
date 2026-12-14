import { useState } from 'react'
import type { ReactNode } from 'react'
import { useOutbox } from '@/lib/outbox'
import { signOutAndForget } from '@/features/auth/sign-out'
import { useAuth } from '@/features/auth/auth-context'

/**
 * Cerrar sesión. Lo creado sin señal que todavía no llega a la base se borra
 * del teléfono al salir (D32: nada de una persona queda para la siguiente),
 * así que se avisa antes y se pide un segundo toque.
 */
export function SignOutButton({ className, icon }: { className: string; icon?: ReactNode }) {
  const { session } = useAuth()
  const sinEnviar = useOutbox().reduce((n, e) => n + e.rows.length, 0)
  const [confirmar, setConfirmar] = useState(false)
  const [saliendo, setSaliendo] = useState(false)

  async function salir() {
    if (sinEnviar > 0 && !confirmar) {
      setConfirmar(true)
      return
    }
    setSaliendo(true)
    const error = await signOutAndForget(session?.user.id ?? '')
    // Si falla, se vuelve a habilitar el botón en vez de dejarlo muerto. Si
    // sale bien, onAuthStateChange devuelve la app al login.
    if (error) setSaliendo(false)
  }

  return (
    <div className="flex flex-col gap-2">
      {confirmar && sinEnviar > 0 && (
        <p role="alert" className="px-1 text-body-sm text-danger">
          {sinEnviar === 1 ? 'Hay 1 cosa anotada' : `Hay ${sinEnviar} cosas anotadas`} sin señal que todavía no{' '}
          {sinEnviar === 1 ? 'llega' : 'llegan'} a la base. Si cierras sesión ahora, se {sinEnviar === 1 ? 'pierde' : 'pierden'}.
        </p>
      )}
      <button
        type="button"
        onClick={() => void salir()}
        disabled={saliendo}
        className={`transition-colors duration-(--duration-fast) hover:border-line-strong disabled:opacity-60 ${className}`}
      >
        {icon}
        {saliendo ? 'Cerrando…' : confirmar && sinEnviar > 0 ? 'Cerrar sesión igual' : 'Cerrar sesión'}
      </button>
    </div>
  )
}
