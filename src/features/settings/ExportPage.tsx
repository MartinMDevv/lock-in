import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { showToast } from '@/components/ui/toast'
import { useMediaQuery } from '@/lib/media'
import { useOnline } from '@/lib/online'
import { useOutbox } from '@/lib/outbox'
import { EXPORTS, useExport } from './export'
import { SettingsFrame } from './SettingsFrame'

/**
 * Ajustes › Exportar (F6, D25): descargar los datos de la cuenta. Cada área
 * en CSV, con el mismo formato que leerá la importación, y todo junto en un
 * JSON. Es un derecho de la persona (Ley 21.719), no un extra: no se cobra
 * nunca (D40).
 */
export function ExportPage() {
  const escritorio = useMediaQuery('(min-width: 1024px)')
  const enLinea = useOnline()
  const exportar = useExport()
  const sinEnviar = useOutbox().reduce((n, e) => n + e.rows.length, 0)
  const enCurso = exportar.isPending ? exportar.variables : null

  function descargar(id: (typeof EXPORTS)[number]['id'], label: string) {
    exportar.mutate(id, {
      onSuccess: (filas) =>
        showToast({ text: filas === 0 ? `${label}: no hay nada todavía, va solo el encabezado` : `${label} descargado` }),
    })
  }

  return (
    <SettingsFrame active="exportar">
      <section className="flex flex-col gap-5 lg:max-w-160">
        {!escritorio && (
          <Link to="/settings" className="text-body-sm text-ink-muted hover:text-ink">
            ← Ajustes
          </Link>
        )}
        <div className="flex flex-col gap-1.5">
          <h2 className={escritorio ? 'text-[32px] font-semibold tracking-[-0.025em]' : 'text-title font-semibold'}>
            Exportar
          </h2>
          <p className="text-body-sm text-ink-muted">
            Tus datos son tuyos. Los CSV se abren en Excel o Google Sheets y se podrán volver a cargar en Lock In; el
            JSON es un respaldo de todo.
          </p>
        </div>

        {!enLinea && (
          <p role="status" className="text-body-sm text-ink-muted">
            Sin conexión. Para exportar hace falta traer los datos desde la base.
          </p>
        )}
        {sinEnviar > 0 && (
          <p role="status" className="text-body-sm text-ink-muted">
            {sinEnviar === 1 ? 'Hay 1 cosa anotada' : `Hay ${sinEnviar} cosas anotadas`} sin señal que todavía no llegan a
            la base: no van en la exportación hasta que se envíen.
          </p>
        )}

        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
          {EXPORTS.map((e) => (
            <li key={e.id} className="flex items-center gap-3 p-4">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-body-sm font-medium">{e.label}</span>
                <span className="text-caption text-ink-faint">
                  {e.detail} · {e.id === 'json' ? '.json' : '.csv'}
                </span>
              </span>
              <Button
                onClick={() => descargar(e.id, e.label)}
                disabled={!enLinea || exportar.isPending}
                aria-label={`Descargar ${e.label}`}
                className="shrink-0 px-4"
              >
                {enCurso === e.id ? 'Preparando…' : 'Descargar'}
              </Button>
            </li>
          ))}
        </ul>

        {/* El CSV va con comas (el estándar que leen Sheets, las IA y la importación).
            El Excel en español espera «;» y, abierto con doble clic, deja todo en
            una columna: por eso la ruta que sí funciona va a la vista. */}
        <p className="text-caption text-ink-faint">
          ¿Excel te muestra todo en una sola columna? Ábrelo desde Excel con Datos › Obtener datos › Desde texto/CSV:
          reconoce las comas y las tildes. En Google Sheets se abre directo.
        </p>

        {exportar.isError && (
          <p role="alert" className="text-body-sm text-danger">
            No se pudo exportar. Revisa la conexión y vuelve a intentarlo.
          </p>
        )}
      </section>
    </SettingsFrame>
  )
}
