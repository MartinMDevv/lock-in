import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Field'
import { Segmented } from '@/components/ui/Segmented'
import { Skeleton } from '@/components/ui/Skeleton'
import { showToast } from '@/components/ui/toast'
import { IconoArchivar } from '@/components/ui/icons'
import { bestScore, setScore } from '@/core/gym/gym'
import type { WeightUnit } from '@/core/gym/gym'
import { bestSetLine, sessionLine, sessionsByMonth, sessionsOf } from '@/core/gym/history'
import { byMonth, envelopeTotals } from '@/core/money/history'
import { dayOf } from '@/core/time/day'
import { diaMes, formatMoney, nombreDelMes } from '@/lib/format'
import { useMediaQuery } from '@/lib/media'
import { usePrefs, useToday } from '@/features/settings/profile'
import type { Exercise, WorkoutSet } from '@/features/gym/gym'
import { useArchiveRoutine, useExerciseSets, useExercises, useRoutines, useUpdateExercise } from '@/features/gym/gym'
import type { Envelope, Movement } from '@/features/money/money'
import { useEnvelopes, useMovements, useUpdateEnvelope } from '@/features/money/money'
import { Note } from './SettingsParts'

type Pestaña = 'envelopes' | 'exercises' | 'routines'

const PESTAÑAS: Record<Pestaña, { label: string; vacio: string; detalle: string; pie: string }> = {
  envelopes: {
    label: 'Sobres',
    vacio: 'No hay sobres archivados',
    detalle: 'Cuando archives un sobre en Plata aparece aquí, con su historial.',
    pie: 'Los sobres archivados no reciben ingresos ni aparecen al registrar un gasto.',
  },
  exercises: {
    label: 'Ejercicios',
    vacio: 'No hay ejercicios archivados',
    detalle: 'Los ejercicios que archives desde el selector quedan aquí, con sus series.',
    pie: 'Los ejercicios archivados no aparecen en el selector de ejercicios.',
  },
  routines: {
    label: 'Rutinas',
    vacio: 'No hay rutinas archivadas',
    detalle: 'Las rutinas que archives desde Gimnasio quedan aquí.',
    pie: 'Las sesiones hechas con una rutina archivada siguen en el historial del Gimnasio.',
  },
}

/** Desde cuántos elementos aparece el buscador: con menos, se ven todos de una vez. */
const CON_BUSCADOR = 6

/** Lo que tiene cualquier elemento archivado, sea sobre, ejercicio o rutina. */
interface Archivado {
  id: string
  name: string
  archived_at: string | null
}

/**
 * Ajustes › Archivados: lo archivado en pestañas, con «Restaurar» en cada
 * fila. Tocar un sobre o un ejercicio abre su historial por mes; las rutinas
 * no tienen uno propio. La pestaña se lee de `?tab=exercises`, así el
 * selector de ejercicios lleva directo a la suya.
 */
export function ArchivedPage() {
  const { timezone } = useToday()
  const sobres = useEnvelopes()
  const movimientos = useMovements()
  const ejercicios = useExercises()
  const rutinas = useRoutines()
  const actualizarSobre = useUpdateEnvelope()
  const actualizarEjercicio = useUpdateExercise()
  const archivarRutina = useArchiveRoutine()
  const escritorio = useMediaQuery('(min-width: 1024px)')
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab')
  const pestaña: Pestaña = tab === 'exercises' || tab === 'routines' ? tab : 'envelopes'
  const [busqueda, setBusqueda] = useState('')
  const [abierto, setAbierto] = useState<string | null>(null)
  const buscador = useRef<HTMLInputElement>(null)

  const ejerciciosArchivados = (ejercicios.data ?? []).filter((e) => e.archived_at !== null)
  // Las series de todos los ejercicios archivados, en una sola consulta.
  const series = useExerciseSets(ejerciciosArchivados.map((e) => e.id))

  useEffect(() => {
    if (!escritorio) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || !buscador.current) return
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return
      if (document.querySelector('dialog[open]')) return
      e.preventDefault()
      buscador.current.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [escritorio])

  if (sobres.isPending || movimientos.isPending || ejercicios.isPending || rutinas.isPending) {
    return (
      <div className="space-y-3" aria-label="Cargando archivados">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-16 w-full" delay={120} />
      </div>
    )
  }

  if (
    sobres.data === undefined ||
    movimientos.data === undefined ||
    ejercicios.data === undefined ||
    rutinas.data === undefined
  ) {
    return (
      <EmptyState
        title="No pudimos cargar lo archivado"
        detail="Está guardado. Revisa la conexión y vuelve a intentarlo."
        action={{
          label: 'Reintentar',
          onClick: () => {
            void sobres.refetch()
            void movimientos.refetch()
            void ejercicios.refetch()
            void rutinas.refetch()
          },
        }}
      />
    )
  }

  const porFecha = <T extends Archivado>(lista: T[]) =>
    lista.sort((a, b) => (b.archived_at ?? '').localeCompare(a.archived_at ?? ''))
  const archivados = {
    envelopes: porFecha(sobres.data.filter((e) => e.archived_at !== null)),
    exercises: porFecha([...ejerciciosArchivados]),
    routines: porFecha(rutinas.data.routines.filter((r) => r.archived_at !== null)),
  }
  const todos: Archivado[] = archivados[pestaña]
  const conBuscador = todos.length >= CON_BUSCADOR
  const q = conBuscador ? busqueda.trim().toLocaleLowerCase('es') : ''
  const visibles = todos.filter((e) => e.name.toLocaleLowerCase('es').includes(q))
  const movs = movimientos.data
  const items = rutinas.data.items
  const sets = series.data ?? []
  const fechaArchivo = (e: Archivado) => (e.archived_at ? diaMes(dayOf(new Date(e.archived_at), timezone)) : '')

  function cambiarPestaña(p: Pestaña) {
    setAbierto(null)
    setBusqueda('')
    setParams(p === 'envelopes' ? {} : { tab: p }, { replace: true })
  }

  function meta(e: Archivado): string {
    const base = `Archivad${pestaña === 'routines' ? 'a' : 'o'} el ${fechaArchivo(e)}`
    if (pestaña === 'envelopes') {
      const { count } = envelopeTotals(movs, e.id)
      return `${base} · ${count === 1 ? '1 movimiento' : `${count} movimientos`}`
    }
    if (pestaña === 'routines') {
      const n = items.filter((i) => i.routine_id === e.id).length
      return `${base} · ${n === 1 ? '1 ejercicio' : `${n} ejercicios`}`
    }
    if (series.isPending) return base
    const n = new Set(sets.filter((s) => s.exercise_id === e.id).map((s) => s.workout_id)).size
    return `${base} · ${n === 1 ? '1 sesión' : `${n} sesiones`}`
  }

  function restaurar(e: Archivado) {
    const { id, name, archived_at: antes } = e
    setAbierto(null)
    if (pestaña === 'routines') {
      archivarRutina.mutate({ id, archived: false })
      showToast({ text: `Restauraste ${name}`, undo: () => archivarRutina.mutate({ id, archived: true }) })
      return
    }
    const actualizar = pestaña === 'envelopes' ? actualizarSobre : actualizarEjercicio
    actualizar.mutate({ id, changes: { archived_at: null } })
    showToast({
      text: `Restauraste ${name}`,
      undo: () => actualizar.mutate({ id, changes: { archived_at: antes } }),
    })
  }

  const sobreAbierto = pestaña === 'envelopes' ? archivados.envelopes.find((e) => e.id === abierto) : undefined
  const ejercicioAbierto = pestaña === 'exercises' ? archivados.exercises.find((e) => e.id === abierto) : undefined

  if (sobreAbierto || ejercicioAbierto) {
    return (
      <div className="settings-in space-y-4">
        <button type="button" onClick={() => setAbierto(null)} className="text-body-sm text-ink-muted hover:text-ink">
          ← Archivados
        </button>
        {sobreAbierto && (
          <HistorialSobre
            desk={escritorio}
            envelope={sobreAbierto}
            movements={movs}
            envelopes={sobres.data}
            archivedOn={fechaArchivo(sobreAbierto)}
            onRestore={() => restaurar(sobreAbierto)}
          />
        )}
        {ejercicioAbierto && (
          <HistorialEjercicio
            desk={escritorio}
            exercise={ejercicioAbierto}
            sets={sets.filter((s) => s.exercise_id === ejercicioAbierto.id)}
            loading={series.isPending}
            archivedOn={fechaArchivo(ejercicioAbierto)}
            onRestore={() => restaurar(ejercicioAbierto)}
          />
        )}
      </div>
    )
  }

  const textos = PESTAÑAS[pestaña]
  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label="Qué archivados ver"
        options={(['envelopes', 'exercises', 'routines'] as const).map((p) => ({
          value: p,
          label: `${PESTAÑAS[p].label} · ${archivados[p].length}`,
        }))}
        value={pestaña}
        onChange={cambiarPestaña}
      />

      {todos.length === 0 ? (
        <div
          key={pestaña}
          className="settings-rise flex flex-col items-center gap-2 rounded-xl border border-dashed border-line-strong px-5 py-7 text-center"
        >
          <span className="grid size-11 place-items-center rounded-lg bg-surface-raised text-[22px] text-ink-muted">
            <IconoArchivar />
          </span>
          <p className="text-body font-semibold">{textos.vacio}</p>
          <p className="max-w-75 text-body-sm text-ink-muted">{textos.detalle}</p>
        </div>
      ) : (
        <>
          {conBuscador && (
            <Input
              ref={buscador}
              type="search"
              aria-label="Buscar en archivados"
              placeholder={escritorio ? 'Buscar  /' : 'Buscar'}
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          )}
          {visibles.length === 0 ? (
            <p className="px-1 text-body-sm text-ink-muted">Nada archivado se llama «{busqueda.trim()}».</p>
          ) : (
            <ul
              key={pestaña}
              className="settings-rise divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface"
            >
              {visibles.map((e) => (
                <li key={e.id} className="flex min-h-18 items-center gap-3 pr-2.5">
                  {pestaña === 'routines' ? (
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5 py-2.5 pl-4">
                      <NombreYMeta name={e.name} meta={meta(e)} />
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAbierto(e.id)}
                      className="flex min-w-0 flex-1 flex-col gap-0.5 self-stretch justify-center py-2.5 pl-4 text-left -outline-offset-2"
                    >
                      <NombreYMeta name={e.name} meta={meta(e)} />
                    </button>
                  )}
                  <Button aria-label={`Restaurar ${e.name}`} className="shrink-0" onClick={() => restaurar(e)}>
                    Restaurar
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Note>{textos.pie}</Note>
        </>
      )}
    </div>
  )
}

function NombreYMeta({ name, meta }: { name: string; meta: string }) {
  return (
    <>
      <span className="truncate text-body font-medium">{name}</span>
      <span className="text-[13px] text-ink-faint">{meta}</span>
    </>
  )
}

/** El armazón de un historial: nombre, cuándo se archivó, dos totales, los meses y Restaurar. */
function Historial({
  desk,
  name,
  sub,
  stats,
  restoreLabel,
  onRestore,
  children,
}: {
  desk: boolean
  name: string
  sub: string
  stats: readonly [string, string][]
  restoreLabel: string
  onRestore: () => void
  children: ReactNode
}) {
  // Escritorio: una tarjeta, con «Restaurar» arriba a la derecha.
  if (desk) {
    return (
      <section className="space-y-6 rounded-2xl border border-line bg-surface px-8 py-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="truncate text-[24px] font-semibold tracking-[-0.02em]">{name}</h2>
            <p className="text-body-sm text-ink-muted">{sub}</p>
          </div>
          <button
            type="button"
            onClick={onRestore}
            className="h-9 shrink-0 rounded-lg border border-line-strong px-3.5 text-body-sm font-medium hover:bg-surface-raised"
          >
            {restoreLabel}
          </button>
        </div>
        <dl className="grid grid-cols-2 gap-3">
          {stats.map(([k, v]) => (
            <div key={k} className="rounded-xl bg-surface-raised p-4">
              <dt className="text-caption text-ink-muted">{k}</dt>
              <dd className="text-title font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {children}
      </section>
    )
  }

  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-title font-semibold">{name}</h2>
        <p className="text-body-sm text-ink-muted">{sub}</p>
      </div>
      <dl className="grid grid-cols-2 gap-2">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line bg-surface p-3">
            <dt className="text-caption text-ink-muted">{k}</dt>
            <dd className="text-body font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {children}
      <Button className="w-full" onClick={onRestore}>
        {restoreLabel}
      </Button>
    </section>
  )
}

/** Un mes del historial, con sus filas. En el escritorio, en tres columnas: qué, cuándo y cuánto. */
function Mes({
  desk,
  month,
  rows,
}: {
  desk: boolean
  month: string
  rows: { key: string; title: string; meta: string; value: string; highlight: boolean }[]
}) {
  if (desk) {
    return (
      <div>
        <h3 className="mb-1 text-body-sm font-medium text-ink-muted first-letter:uppercase">{nombreDelMes(month)}</h3>
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.key} className="grid grid-cols-[1fr_120px_140px] items-center gap-3 py-2.5 text-body-sm">
              <span className="truncate font-medium">{r.title}</span>
              <span className="text-ink-faint">{r.meta}</span>
              <span className={`text-right font-semibold tabular-nums ${r.highlight ? 'text-accent-text' : ''}`}>
                {r.value}
              </span>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div>
      <h3 className="mb-2 text-body-sm font-medium text-ink-muted first-letter:uppercase">{nombreDelMes(month)}</h3>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <span className="min-w-0">
              <span className="block truncate text-body-sm font-medium">{r.title}</span>
              <span className="block text-caption text-ink-faint">{r.meta}</span>
            </span>
            <span
              className={`shrink-0 text-body-sm font-semibold tabular-nums ${r.highlight ? 'text-accent-text' : ''}`}
            >
              {r.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function HistorialSobre({
  desk,
  envelope: e,
  movements,
  envelopes,
  archivedOn,
  onRestore,
}: {
  desk: boolean
  envelope: Envelope
  movements: Movement[]
  envelopes: Envelope[]
  archivedOn: string
  onRestore: () => void
}) {
  const prefs = usePrefs()
  const { timezone } = useToday()
  const totales = envelopeTotals(movements, e.id)
  const meses = byMonth(movements, e.id, timezone)
  const nombre = (id: string | null) => envelopes.find((x) => x.id === id)?.name ?? 'otro sobre'

  function fila(m: Movement): { titulo: string; valor: number } {
    if (m.kind === 'income') return { titulo: m.note ? `Ingreso · ${m.note}` : 'Ingreso', valor: m.amount_minor }
    if (m.kind === 'expense') return { titulo: m.note ?? 'Gasto', valor: -m.amount_minor }
    return m.envelope_from === e.id
      ? { titulo: `Saldo a ${nombre(m.envelope_to)}`, valor: -m.amount_minor }
      : { titulo: `Desde ${nombre(m.envelope_from)}`, valor: m.amount_minor }
  }

  return (
    <Historial
      desk={desk}
      name={e.name}
      sub={`Archivado el ${archivedOn} · terminó en ${formatMoney(totales.balanceMinor, prefs)}`}
      stats={[
        ['Recibió en total', formatMoney(totales.receivedMinor, prefs)],
        ['Gastó en total', formatMoney(totales.spentMinor, prefs)],
      ]}
      restoreLabel="Restaurar sobre"
      onRestore={onRestore}
    >
      {meses.length === 0 ? (
        <p className="text-body-sm text-ink-muted">No tuvo movimientos.</p>
      ) : (
        meses.map((g) => (
          <Mes
            key={g.month}
            desk={desk}
            month={g.month}
            rows={g.rows.map((m) => {
              const { titulo, valor } = fila(m)
              return {
                key: m.id,
                title: titulo,
                meta: diaMes(dayOf(new Date(m.occurred_at), timezone)),
                value: valor > 0 ? `+${formatMoney(valor, prefs)}` : formatMoney(valor, prefs),
                highlight: valor > 0,
              }
            })}
          />
        ))
      )}
    </Historial>
  )
}

function HistorialEjercicio({
  desk,
  exercise: ex,
  sets,
  loading,
  archivedOn,
  onRestore,
}: {
  desk: boolean
  exercise: Exercise
  sets: WorkoutSet[]
  loading: boolean
  archivedOn: string
  onRestore: () => void
}) {
  const { weight_unit } = usePrefs()
  const unit: WeightUnit = weight_unit === 'lb' ? 'lb' : 'kg'
  const { timezone } = useToday()
  const sesiones = sessionsOf(sets, timezone)
  const record = bestScore(sets, ex.measure)

  return (
    <Historial
      desk={desk}
      name={ex.name}
      sub={`Archivado el ${archivedOn}`}
      stats={[
        ['Mejor serie', loading ? '…' : (bestSetLine(sets, ex.measure, unit) ?? '—')],
        ['Sesiones', loading ? '…' : String(sesiones.length)],
      ]}
      restoreLabel="Restaurar ejercicio"
      onRestore={onRestore}
    >
      {loading ? (
        <Skeleton className="h-16 w-full" />
      ) : sesiones.length === 0 ? (
        <p className="text-body-sm text-ink-muted">No tuvo series.</p>
      ) : (
        sessionsByMonth(sesiones).map((g) => (
          <Mes
            key={g.month}
            desk={desk}
            month={g.month}
            rows={g.sessions.map((s) => {
              const efectivas = s.sets.filter((x) => !x.is_warmup).length
              return {
                key: s.workoutId,
                title: efectivas === 1 ? '1 serie' : `${efectivas} series`,
                meta: diaMes(s.day),
                value: sessionLine(s.sets, ex.measure, unit),
                // La sesión del récord va en lima.
                highlight: record > 0 && s.sets.some((x) => !x.is_warmup && setScore(x, ex.measure) === record),
              }
            })}
          />
        ))
      )}
    </Historial>
  )
}
