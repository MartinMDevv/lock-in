import { useLayoutEffect, useState } from 'react'

/**
 * El único consejo de la app, la primera vez que se llega a Hoy: apunta al +
 * en el teléfono y a «Registrar» en el escritorio. Se cierra con «Entendido» o
 * al usar el botón, y no vuelve (`profiles.tips_seen`).
 */
export function FabTip({ desktop, onDone }: { desktop: boolean; onDone: () => void }) {
  const lugar = useRegisterSpot(desktop)
  if (desktop && !lugar) return null

  return (
    <div
      role="note"
      aria-label="Un consejo"
      style={desktop && lugar ? { left: lugar.left, top: lugar.top } : undefined}
      className={`welcome-rise fixed z-20 flex flex-col gap-2 rounded-[18px] bg-ink p-4 text-bg shadow-popover ${
        desktop ? 'w-95' : 'inset-x-4 bottom-[calc(152px+env(safe-area-inset-bottom))]'
      }`}
    >
      <p className="text-caption font-semibold opacity-60">Un consejo</p>
      <p className="text-[17px] font-semibold">
        {desktop ? 'Registra lo que sea con N' : 'Toca + para anotar lo que sea'}
      </p>
      <p className="text-body-sm opacity-80">
        Un gasto, una tarea, una serie o un ingreso, desde cualquier área.
        {desktop && ' Ctrl K abre lo mismo.'}
      </p>
      <button
        type="button"
        onClick={onDone}
        className="h-10 self-end rounded-lg bg-bg px-4 text-body-sm font-semibold text-ink active:scale-(--press-scale)"
      >
        Entendido
      </button>
      <span
        aria-hidden="true"
        className={`absolute size-3.5 rotate-45 bg-ink ${desktop ? 'top-13 -left-1.5' : 'right-5.25 -bottom-1.5'}`}
      />
    </div>
  )
}

/** A la derecha del botón «Registrar» del menú lateral, que se mueve si el menú se abre o se cierra. */
function useRegisterSpot(enabled: boolean): { left: number; top: number } | null {
  const [lugar, setLugar] = useState<{ left: number; top: number } | null>(null)
  useLayoutEffect(() => {
    const boton = enabled ? document.querySelector('[data-register]') : null
    if (!boton) return
    const medir = () => {
      const r = boton.getBoundingClientRect()
      // La flecha va a 59 px del borde de arriba del globo: queda al centro del botón.
      setLugar({ left: r.right + 26, top: r.top + r.height / 2 - 59 })
    }
    medir()
    if (typeof ResizeObserver === 'undefined') return
    const cambios = new ResizeObserver(medir)
    cambios.observe(boton)
    return () => cambios.disconnect()
  }, [enabled])
  return lugar
}
