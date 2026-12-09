import { Link } from 'react-router'
import { AREAS } from '@/components/layout/areas'
import { useMediaQuery } from '@/lib/media'
import { SettingsFrame } from './SettingsFrame'

interface Atajo {
  /** Cada tecla de la combinación, en orden: ['Ctrl', 'K']. */
  teclas: readonly string[]
  que: string
}

/**
 * Los atajos que ya existen, por dónde funcionan. Es una lista escrita a mano:
 * si se agrega uno en el código, se agrega aquí. Viven en
 * `components/layout/shortcuts.ts` y `AppShell.tsx` (generales), `Toaster.tsx`
 * (deshacer), `ArchivedPage.tsx`, `EnvelopeSheet.tsx`, `MoneyPage.tsx` (menú
 * del sobre), `AmountPad.tsx` y `MoneyGuide.tsx`.
 */
const GRUPOS: readonly { titulo: string; nota?: string; atajos: readonly Atajo[] }[] = [
  {
    titulo: 'En toda la app',
    nota: 'No se activan mientras escribes en un campo ni con una hoja abierta.',
    atajos: [
      ...AREAS.map((a, i) => ({ teclas: [String(i + 1)], que: `Ir a ${a.etiqueta}` })),
      { teclas: ['N'], que: 'Registrar algo nuevo' },
      { teclas: ['Ctrl', 'K'], que: 'Registrar, desde donde estés (⌘K en Mac)' },
      { teclas: ['['], que: 'Abrir o cerrar el menú lateral' },
      { teclas: ['Ctrl', 'Z'], que: 'Deshacer lo último, mientras se ve el aviso abajo' },
    ],
  },
  {
    titulo: 'Plata',
    atajos: [
      { teclas: ['0–9'], que: 'Escribir el monto de un gasto o ingreso' },
      { teclas: ['Retroceso'], que: 'Borrar el último dígito del monto' },
      { teclas: ['Ctrl', 'Enter'], que: 'Guardar el sobre que estás editando' },
      { teclas: ['Enter'], que: 'Avanzar en la guía para armar los sobres' },
    ],
  },
  {
    titulo: 'Menú de un sobre (clic derecho)',
    atajos: [
      { teclas: ['E'], que: 'Editar' },
      { teclas: ['A'], que: 'Archivar' },
      { teclas: ['Supr'], que: 'Borrar' },
      { teclas: ['↑', '↓'], que: 'Moverse entre las opciones' },
      { teclas: ['Esc'], que: 'Cerrar el menú' },
    ],
  },
  {
    titulo: 'Archivados',
    atajos: [{ teclas: ['/'], que: 'Buscar' }],
  },
]

/**
 * Ajustes › Atajos de teclado (F8, pedido del 31-oct): la sección que el
 * paquete de diseño (6) pone en la lista de Ajustes. Solo en el escritorio:
 * en el teléfono no hay teclado físico, y no aparece en su lista de Ajustes.
 */
export function ShortcutsPage() {
  const escritorio = useMediaQuery('(min-width: 1024px)')
  return (
    <SettingsFrame active="atajos">
      <section className="flex flex-col gap-6 lg:max-w-160">
        {!escritorio && (
          <Link to="/settings" className="text-body-sm text-ink-muted hover:text-ink">
            ← Ajustes
          </Link>
        )}
        <div className="flex flex-col gap-1.5">
          <h2 className={escritorio ? 'text-[32px] font-semibold tracking-[-0.025em]' : 'text-title font-semibold'}>
            Atajos de teclado
          </h2>
          <p className="text-body-sm text-ink-muted">Para hacer lo de todos los días sin tocar el mouse.</p>
        </div>

        {GRUPOS.map((g) => (
          <div key={g.titulo} className="flex flex-col gap-2">
            <h3 className="text-body-sm font-medium text-ink-muted">{g.titulo}</h3>
            <dl className="divide-y divide-line rounded-2xl border border-line bg-surface">
              {g.atajos.map((a) => (
                <div key={a.que} className="flex items-center justify-between gap-4 px-4 py-2.5">
                  <dt className="text-body-sm">{a.que}</dt>
                  <dd className="flex shrink-0 items-center gap-1">
                    {a.teclas.map((t) => (
                      <kbd
                        key={t}
                        className="min-w-6 rounded-md border border-line-strong bg-bg px-1.5 py-0.5 text-center font-mono text-caption font-medium"
                      >
                        {t}
                      </kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
            {g.nota && <p className="text-caption text-ink-faint">{g.nota}</p>}
          </div>
        ))}
      </section>
    </SettingsFrame>
  )
}
