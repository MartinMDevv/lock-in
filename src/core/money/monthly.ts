import { addDays, dayOf, daysBetween, startOfMonth } from '../time/day.ts'
import type { IsoDate } from '../time/day.ts'
import type { MovementLike } from './balance.ts'

/**
 * Plata por mes (F8, «dashboards con historial por mes»): cuánto entró y cuánto
 * se gastó cada mes, y en qué sobre. Todo sale de los movimientos (D6). Un
 * mes se identifica por su día 1 ('AAAA-MM-01') en la zona del perfil.
 *
 * Las transferencias entre sobres no son ni ingreso ni gasto: mueven plata
 * que ya estaba.
 */

export interface MonthSummary {
  month: IsoDate
  incomeMinor: number
  expenseMinor: number
  /** Lo gastado desde cada sobre. Los sobres sin gastos ese mes no aparecen. */
  expenseByEnvelope: Map<string, number>
  /** Cuántos gastos hubo. */
  expenseCount: number
}

/** El día 1 del mes anterior. */
export function previousMonth(month: IsoDate): IsoDate {
  return startOfMonth(addDays(startOfMonth(month), -1))
}

/**
 * Los últimos `months` meses hasta el de `today` incluido, del más viejo al
 * actual, también los que no tienen movimientos (un mes en cero es un dato).
 */
export function monthlySummaries(
  movements: readonly MovementLike[],
  timeZone: string,
  today: IsoDate,
  months = 6,
): MonthSummary[] {
  const current = startOfMonth(today)
  const lista: IsoDate[] = [current]
  while (lista.length < months) lista.unshift(previousMonth(lista[0] ?? current))
  const porMes = new Map<IsoDate, MonthSummary>(
    lista.map((month) => [month, { month, incomeMinor: 0, expenseMinor: 0, expenseByEnvelope: new Map(), expenseCount: 0 }]),
  )
  for (const m of movements) {
    const s = porMes.get(startOfMonth(dayOf(new Date(m.occurred_at), timeZone)))
    if (!s) continue
    if (m.kind === 'income') s.incomeMinor += m.amount_minor
    if (m.kind === 'expense' && m.envelope_from) {
      s.expenseMinor += m.amount_minor
      s.expenseCount++
      s.expenseByEnvelope.set(m.envelope_from, (s.expenseByEnvelope.get(m.envelope_from) ?? 0) + m.amount_minor)
    }
  }
  return lista.map((month) => porMes.get(month)!)
}

/**
 * Cuánto cambió un número de un mes a otro, en puntos base (10 000 = 100 %).
 * Null si antes era 0: de nada a algo no es un porcentaje.
 */
export function changeBp(current: number, previous: number): number | null {
  if (previous === 0) return null
  return Math.round(((current - previous) * 10_000) / previous)
}

/**
 * «A esta altura del mes pasado»: lo gastado este mes hasta hoy contra lo
 * gastado el mes pasado hasta el mismo día del mes. Comparar el mes en curso
 * con el mes pasado entero siempre da «gastas menos» hasta el día 30.
 *
 * Si el mes pasado era más corto (hoy es 31 y febrero tuvo 28), se compara
 * con el mes pasado entero. `envelopeId` limita la cuenta a un sobre.
 */
export function spentToDate(
  movements: readonly MovementLike[],
  timeZone: string,
  today: IsoDate,
  envelopeId?: string,
): { currentMinor: number; previousMinor: number } {
  const inicio = startOfMonth(today)
  const anterior = previousMonth(inicio)
  const diaDelMes = daysBetween(inicio, today)
  const largoAnterior = daysBetween(anterior, inicio)
  const hastaAnterior = diaDelMes + 1 >= largoAnterior ? inicio : addDays(anterior, diaDelMes + 1)
  const hastaActual = addDays(today, 1)
  let currentMinor = 0
  let previousMinor = 0
  for (const m of movements) {
    if (m.kind !== 'expense' || !m.envelope_from) continue
    if (envelopeId !== undefined && m.envelope_from !== envelopeId) continue
    const dia = dayOf(new Date(m.occurred_at), timeZone)
    if (dia >= inicio && dia < hastaActual) currentMinor += m.amount_minor
    else if (dia >= anterior && dia < hastaAnterior) previousMinor += m.amount_minor
  }
  return { currentMinor, previousMinor }
}
