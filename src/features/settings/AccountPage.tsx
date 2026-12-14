import { useState } from 'react'
import { Link } from 'react-router'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { IconoSalir } from '@/components/ui/icons'
import { useAuth } from '@/features/auth/auth-context'
import { iniciales } from '@/lib/initials'
import { useOnline } from '@/lib/online'
import { useDeleteAccount } from './delete-account'
import { CONFIRM_WORD, confirmsDeletion } from './delete-confirm'
import { useProfile } from './profile'
import { Block } from './SettingsParts'
import { SignOutButton } from './SignOutButton'

/** Ajustes › Cuenta: quién entró, cerrar sesión y borrar la cuenta. */
export function AccountPage() {
  const { session } = useAuth()
  const nombre = useProfile().data?.display_name
  const correo = session?.user.email

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-4.5">
        <Avatar iniciales={iniciales(nombre, correo)} className="size-14 text-xl" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {nombre && <p className="truncate text-lg font-semibold">{nombre}</p>}
          <p className="text-body-sm break-all text-ink-muted">{correo}</p>
          <p className="text-caption text-ink-faint">Sesión iniciada en este dispositivo</p>
        </div>
      </div>

      <Block title="Sesión">
        <SignOutButton
          icon={<IconoSalir className="text-xl text-ink-muted" />}
          className="flex min-h-15 items-center gap-3.5 rounded-xl border border-line bg-surface px-4 text-left text-body font-medium"
        />
      </Block>

      <Block title="Zona de peligro" danger>
        <BorrarCuenta />
      </Block>
    </div>
  )
}

/**
 * Borrar mi cuenta (F7, D30), con doble confirmación: primero se dice qué se
 * pierde y se ofrece exportar; después hay que escribir «BORRAR». Es un
 * derecho de la persona (Ley 21.719): gratis siempre (D40).
 */
function BorrarCuenta() {
  const enLinea = useOnline()
  const borrar = useDeleteAccount()
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-danger/35 bg-surface p-4">
      <div className="flex items-start gap-3">
        <div className="flex flex-1 flex-col gap-1">
          <p className="text-body font-medium">Borrar mi cuenta</p>
          <p className="text-body-sm text-ink-muted">
            Se borran tu horario, tareas, gimnasio, plata y ajustes. No se puede deshacer. Antes, puedes{' '}
            <Link to="/settings/export" className="underline underline-offset-2 hover:text-ink">
              exportar tus datos
            </Link>
            .
          </p>
        </div>
        {!abierto && (
          <Button
            variant="danger"
            aria-label="Borrar mi cuenta…"
            className="shrink-0 border-danger/55!"
            onClick={() => setAbierto(true)}
          >
            Borrar…
          </Button>
        )}
      </div>

      {abierto && (
        <form
          className="settings-rise flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (confirmsDeletion(texto) && enLinea) borrar.mutate()
          }}
        >
          <Field label={`Escribe ${CONFIRM_WORD} para confirmar`}>
            {(id, describedBy) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                autoFocus
              />
            )}
          </Field>
          {!enLinea && (
            <p role="status" className="text-body-sm text-ink-muted">
              Sin conexión. Borrar la cuenta necesita llegar a la base.
            </p>
          )}
          {borrar.isError && (
            <p role="alert" className="text-body-sm text-danger">
              No se pudo borrar la cuenta. Revisa la conexión y vuelve a intentarlo.
            </p>
          )}
          <div className="flex gap-2">
            <Button
              className="flex-1"
              onClick={() => {
                setAbierto(false)
                setTexto('')
              }}
              disabled={borrar.isPending}
            >
              Cancelar
            </Button>
            <button
              type="submit"
              disabled={!confirmsDeletion(texto) || !enLinea || borrar.isPending}
              className="h-11 flex-[1.4] rounded-lg bg-danger px-4 text-body-sm font-semibold text-bg transition-colors duration-200 disabled:bg-surface-raised disabled:text-ink-faint lg:h-9 lg:rounded-md"
            >
              {borrar.isPending ? 'Borrando…' : 'Borrar para siempre'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
