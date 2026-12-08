import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { useMediaQuery } from '@/lib/media'
import { useOnline } from '@/lib/online'
import { useAuth } from '@/features/auth/auth-context'
import { useDeleteAccount } from './delete-account'
import { CONFIRM_WORD, confirmsDeletion } from './delete-confirm'
import { SettingsFrame } from './SettingsFrame'

/** Lo que se pierde, dicho por área: la persona tiene que saber qué está borrando. */
const SE_PIERDE = [
  'Plata: sobres, metas y todos los movimientos',
  'Tareas y sus categorías',
  'Horario: bloques y sus días',
  'Gimnasio: ejercicios, rutinas, sesiones y peso corporal',
  'Tus ajustes',
]

/**
 * Ajustes › Borrar mi cuenta (F7, D30), con doble confirmación: primero se
 * ofrece exportar y se dice qué se pierde; después hay que escribir
 * «BORRAR». Es un derecho de la persona (Ley 21.719): gratis siempre (D40).
 */
export function DeleteAccountPage() {
  const escritorio = useMediaQuery('(min-width: 1024px)')
  const { session } = useAuth()
  const enLinea = useOnline()
  const borrar = useDeleteAccount()
  const [paso, setPaso] = useState<1 | 2>(1)
  const [texto, setTexto] = useState('')

  return (
    <SettingsFrame active="cuenta">
      <section className="flex flex-col gap-5 lg:max-w-140">
        <Link to="/settings" className="text-body-sm text-ink-muted hover:text-ink">
          ← Ajustes
        </Link>
        <div className="flex flex-col gap-1.5">
          <h2 className={escritorio ? 'text-[32px] font-semibold tracking-[-0.025em]' : 'text-title font-semibold'}>
            Borrar mi cuenta
          </h2>
          <p className="text-body-sm text-ink-muted">
            Se borra la cuenta <span className="break-all text-ink">{session?.user.email}</span> y todo lo que anotaste
            en Lock In. <strong className="font-semibold text-danger">No se puede deshacer.</strong>
          </p>
        </div>

        {paso === 1 && (
          <>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <p className="mb-2 text-body-sm font-medium">Se pierde para siempre</p>
              <ul className="list-disc space-y-1 pl-5 text-body-sm text-ink-muted">
                {SE_PIERDE.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
            <p className="text-body-sm text-ink-muted">
              Si quieres guardar una copia, descárgala antes. Después de borrar no hay cómo recuperarla.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link
                to="/settings/export"
                className="flex h-11 flex-1 items-center justify-center rounded-xl border border-line bg-surface-raised font-medium hover:border-line-strong lg:h-9"
              >
                Exportar primero
              </Link>
              <Button variant="danger" className="flex-1" onClick={() => setPaso(2)}>
                Continuar
              </Button>
            </div>
          </>
        )}

        {paso === 2 && (
          <form
            className="flex flex-col gap-4"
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
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                className="flex-1"
                onClick={() => {
                  setPaso(1)
                  setTexto('')
                }}
                disabled={borrar.isPending}
              >
                Volver
              </Button>
              <Button
                type="submit"
                variant="danger"
                className="flex-1"
                disabled={!confirmsDeletion(texto) || !enLinea || borrar.isPending}
              >
                {borrar.isPending ? 'Borrando…' : 'Borrar mi cuenta para siempre'}
              </Button>
            </div>
          </form>
        )}
      </section>
    </SettingsFrame>
  )
}
