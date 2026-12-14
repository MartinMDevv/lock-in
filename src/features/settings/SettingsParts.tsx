import type { ReactNode } from 'react'
import { IconoCheck } from '@/components/ui/icons'

/** Las piezas que comparten las secciones de Ajustes. */

/** Un título corto y debajo lo suyo. `aside` va a la derecha del título. */
export function Block({
  title,
  danger = false,
  aside,
  children,
}: {
  title: string
  danger?: boolean
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h3 className={`text-body-sm font-semibold ${danger ? 'text-danger' : 'text-ink-muted'}`}>{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** Un bloque con sus filas en una sola tarjeta, separadas por líneas. */
export function Group({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <Block title={title} aside={aside}>
      <div className="divide-y divide-line rounded-xl border border-line bg-surface">{children}</div>
    </Block>
  )
}

/** Una fila con el control a la derecha (interruptor o lista). */
export function Row({ label, sub, children }: { label: string; sub?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-15 items-center gap-3 py-2 pr-3 pl-4">
      <RowText label={label} sub={sub} />
      {children}
    </div>
  )
}

/** Una fila con el control debajo, a todo el ancho (segmentado). */
export function StackedRow({ label, sub, children }: { label: string; sub?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 px-4 pt-3.5 pb-4">
      <RowText label={label} sub={sub} />
      {children}
    </div>
  )
}

function RowText({ label, sub }: { label: string; sub?: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="text-body font-medium">{label}</span>
      {sub && <span className="text-caption text-ink-faint">{sub}</span>}
    </span>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="px-1 text-caption text-ink-faint">{children}</p>
}

/**
 * Cada cambio se guarda solo, así que en vez de un botón grande hay un aviso
 * chico junto al título. Siempre está en la página (vacío al principio) para
 * que el lector de pantalla anuncie cuando cambia.
 */
export function SavedStatus({ status }: { status: 'idle' | 'pending' | 'success' | 'error' }) {
  return (
    <p aria-live="polite" className="text-caption">
      {status === 'pending' && <span className="text-ink-faint">Guardando…</span>}
      {status === 'success' && (
        <span className="inline-flex items-center gap-1 text-accent-text">
          <IconoCheck />
          Guardado
        </span>
      )}
      {status === 'error' && <span className="text-danger">No se pudo guardar. Inténtalo de nuevo.</span>}
    </p>
  )
}
