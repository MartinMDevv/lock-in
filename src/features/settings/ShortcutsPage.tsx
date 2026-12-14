import { AREAS } from '@/components/layout/areas'
import { Group, Note } from './SettingsParts'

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
      { teclas: ['Ctrl', ','], que: 'Abrir Ajustes' },
      { teclas: ['?'], que: 'Ver esta lista' },
      { teclas: ['Esc'], que: 'Cerrar la hoja abierta' },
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
  return (
    <div className="flex flex-col gap-5">
      {GRUPOS.map((g) => (
        <div key={g.titulo} className="flex flex-col gap-2">
          <Group title={g.titulo}>
            {g.atajos.map((a) => (
              <div key={a.que} className="flex min-h-13 items-center justify-between gap-4 px-4 py-2">
                <span className="text-[15px]">{a.que}</span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {a.teclas.map((t) => (
                    <kbd
                      key={t}
                      className="grid h-7.5 min-w-7.5 place-items-center rounded-sm border border-b-2 border-line-strong bg-surface-raised px-2 font-mono text-[13px] font-medium"
                    >
                      {t}
                    </kbd>
                  ))}
                </span>
              </div>
            ))}
          </Group>
          {g.nota && <Note>{g.nota}</Note>}
        </div>
      ))}
    </div>
  )
}
