import { useCallback, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { showToast } from '@/components/ui/toast'
import { allocateIncome } from '@/core/money/allocate'
import { receivedIn } from '@/core/money/balance'
import { startOfDayInstant, startOfMonth, startOfNextMonth } from '@/core/time/day'
import { formatAmount, formatMoney } from '@/lib/format'
import { newId } from '@/lib/optimistic'
import { usePrefs, useToday } from '@/features/settings/profile'
import { AmountPad } from './AmountPad'
import { useAddMovements, useDeleteMovements, useEnvelopes, useMovements } from './money'

/**
 * Un ingreso: el monto, de dónde viene y «Ver reparto». El reparto se ve
 * antes de confirmar, sobre por sobre, para que nadie se lleve sorpresas.
 * Si no alcanza para los fijos, avisa y deja cambiar el monto o seguir igual.
 *
 * Los fijos piden lo que les falta del mes (D33): por eso se mira lo que ya
 * recibieron desde el día 1, en la zona del perfil.
 */
export function IncomeForm({ onDone }: { onDone: () => void }) {
  const prefs = usePrefs()
  const { today, timezone } = useToday()
  const sobres = useEnvelopes()
  const movimientos = useMovements()
  const agregar = useAddMovements()
  const borrar = useDeleteMovements()
  const [monto, setMonto] = useState(0)
  const [origen, setOrigen] = useState('')
  const [viendoReparto, setViendoReparto] = useState(false)
  const cambiarMonto = useCallback((v: number) => setMonto(v), [])

  const activos = (sobres.data ?? []).filter((e) => e.archived_at === null)

  if (sobres.isSuccess && activos.length === 0) {
    return (
      <p className="text-body-sm text-ink-muted">
        Primero crea tus sobres en Plata: el ingreso se reparte entre ellos.
      </p>
    )
  }

  // Sin los movimientos no se sabe qué recibió ya cada fijo este mes, y se le daría de nuevo.
  const listo = sobres.data !== undefined && movimientos.data !== undefined

  if (!viendoReparto || !listo) {
    return (
      <div className="space-y-4">
        <AmountPad value={monto} decimals={prefs.currency_decimals} onChange={cambiarMonto} label="Monto del ingreso" />
        <input
          value={origen}
          onChange={(e) => setOrigen(e.target.value)}
          aria-label="De dónde viene"
          placeholder="De dónde viene (opcional): sueldo, pega…"
          maxLength={200}
          autoComplete="off"
          className="h-11 w-full rounded-lg border border-line bg-bg px-3.5 text-body outline-none placeholder:text-ink-faint focus:border-ink-muted"
        />
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={monto <= 0 || !listo}
          onClick={() => setViendoReparto(true)}
        >
          Ver reparto
        </Button>
        {!listo &&
          (sobres.isError || movimientos.isError ? (
            <div role="alert" className="flex items-center justify-between gap-3 text-body-sm text-ink-muted">
              No pudimos cargar tus sobres.
              <Button
                variant="ghost"
                onClick={() => void Promise.all([sobres.refetch(), movimientos.refetch()])}
              >
                Reintentar
              </Button>
            </div>
          ) : (
            <p className="text-caption text-ink-faint">Cargando tus sobres…</p>
          ))}
      </div>
    )
  }

  const yaRecibido = receivedIn(
    movimientos.data ?? [],
    startOfDayInstant(startOfMonth(today), timezone),
    startOfDayInstant(startOfNextMonth(today), timezone),
  )
  const reparto = allocateIncome(
    monto,
    activos.map((e) => ({
      id: e.id,
      name: e.name,
      fillRule: e.fill_rule,
      fillValue: e.fill_value,
      sortOrder: e.sort_order,
    })),
    yaRecibido,
  )
  const repartido = monto - reparto.unallocatedMinor
  const recibe = new Map(reparto.allocations.map((a) => [a.envelopeId, a.amountMinor]))

  function confirmar() {
    if (repartido === 0) return
    const lote = newId()
    const nota = origen.trim() === '' ? null : origen.trim()
    const filas = reparto.allocations.map((a) => ({
      id: newId(),
      kind: 'income' as const,
      envelope_from: null,
      envelope_to: a.envelopeId,
      amount_minor: a.amountMinor,
      note: nota,
      batch_id: lote,
    }))
    agregar.mutate(filas)
    onDone()
    showToast({
      text: `Ingreso de ${formatMoney(repartido, prefs)} repartido`,
      undo: () => borrar.mutate(filas.map((f) => f.id)),
    })
  }

  return (
    <div className="space-y-4">
      <p className="flex items-baseline gap-1 tabular-nums">
        <span className="text-title font-semibold text-ink-muted">$</span>
        <span className="text-display font-semibold">{formatAmount(monto, prefs.currency_decimals)}</span>
      </p>

      {reparto.shortfallMinor > 0 && (
        <p role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-sm text-warning">
          Faltan {formatMoney(reparto.shortfallMinor, prefs)} para cubrir los montos fijos de este mes. Los sobres se
          llenan en orden hasta donde alcance.
        </p>
      )}
      {reparto.unallocatedMinor > 0 && (
        <p role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-body-sm text-warning">
          {repartido === 0
            ? 'Ningún sobre puede recibir este ingreso: los fijos ya están completos este mes. Para guardarlo, agrega en Plata un sobre que reciba «lo que sobre».'
            : `Sobran ${formatMoney(reparto.unallocatedMinor, prefs)} y ningún sobre recibe «lo que sobre». Esa parte no se guardará: para incluirla, agrega un sobre así en Plata.`}
        </p>
      )}

      <div>
        <h3 className="mb-2 text-body-sm font-medium text-ink-muted">Así se reparte</h3>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {activos.map((e, i) => {
            const recibido = recibe.get(e.id) ?? 0
            // Lo que le faltaba del mes: si recibe menos que eso, quedó a medias.
            const pedido = e.fill_rule === 'fixed' ? Math.max(0, e.fill_value - (yaRecibido.get(e.id) ?? 0)) : null
            const parcial = pedido !== null && recibido > 0 && recibido < pedido
            return (
              <li
                key={e.id}
                className="flex items-center justify-between gap-3 px-4 py-3 transition-[translate,opacity] duration-520 ease-pop starting:-translate-y-3.5 starting:opacity-0"
                style={{ transitionDelay: `${i * 110}ms` }}
              >
                <span className={`text-body-sm ${recibido === 0 ? 'text-ink-faint' : ''}`}>{e.name}</span>
                <span
                  className={`text-body-sm font-semibold tabular-nums ${
                    recibido === 0 ? 'text-ink-faint' : parcial ? 'text-warning' : ''
                  }`}
                >
                  {formatMoney(recibido, prefs)}
                </span>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={() => setViendoReparto(false)}>
          Cambiar monto
        </Button>
        <Button variant="primary" className="flex-1" disabled={repartido === 0} onClick={confirmar}>
          {reparto.shortfallMinor > 0 ? 'Confirmar igual' : 'Confirmar'}
        </Button>
      </div>
    </div>
  )
}
