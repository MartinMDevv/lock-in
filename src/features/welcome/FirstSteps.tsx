import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { IconoCheck, IconoDerecha } from '@/components/ui/icons'
import { Skeleton } from '@/components/ui/Skeleton'
import { showToast } from '@/components/ui/toast'
import { STEP_IDS } from '@/core/welcome/steps'
import type { StepId } from '@/core/welcome/steps'
import { useProfile, useUpdateProfile } from '@/features/settings/profile'
import { STEP_GROUPS, STEPS, useFirstSteps } from './first-steps'
import { StepSheet } from './StepSheet'

/**
 * Los primeros pasos en Hoy. Tres formas: la tarjeta completa, la franja que
 * queda tras «Ahora no» y el cierre cuando están todos. Quien la usa decide si
 * va (`onboarding_dismissed_at` en null).
 */
export function FirstSteps() {
  const navigate = useNavigate()
  const perfil = useProfile().data
  const { mutate } = useUpdateProfile()
  const pasos = useFirstSteps()
  // `done` queda como estaba al abrir: la hoja no cambia mientras se cierra.
  const [hoja, setHoja] = useState<{ id: StepId; done: boolean; open: boolean; n: number } | null>(null)

  if (pasos.isLoading) {
    return (
      <div aria-label="Cargando los primeros pasos" className="space-y-3 rounded-xl border border-line bg-surface p-5">
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-6 w-2/3" delay={120} />
      </div>
    )
  }

  const { count, total, next, done } = pasos
  const avance = `${count} de ${total}`

  function quitar(aviso: boolean) {
    mutate({ onboarding_dismissed_at: new Date().toISOString() })
    if (aviso) {
      showToast({ text: 'Lo encuentras en Ajustes › Ayuda', undo: () => mutate({ onboarding_dismissed_at: null }) })
    }
  }

  function vista() {
    if (next === null) return <Completo onClose={() => quitar(false)} />
    if (perfil?.onboarding_hidden_at != null) {
      return (
        <Franja
          avance={avance}
          ratio={count / total}
          siguiente={STEPS[next].title}
          onOpen={() => mutate({ onboarding_hidden_at: null })}
        />
      )
    }
    return (
      <section
        aria-labelledby="primeros-pasos"
        className="welcome-rise flex flex-col gap-3.5 rounded-[20px] border border-line bg-surface p-5"
      >
        <div className="flex items-start gap-3">
          <div className="flex flex-1 flex-col gap-1">
            <p className="text-[13px] font-semibold text-accent-text">Primeros pasos · {avance}</p>
            <h2 id="primeros-pasos" className="text-title font-semibold">
              Arma Lock In a tu manera
            </h2>
            <p className="text-body-sm text-ink-muted">Todos son opcionales. Haz los que te sirvan, cuando quieras.</p>
          </div>
          <Button
            className="shrink-0 border-line-strong! bg-transparent!"
            onClick={() => {
              mutate({ onboarding_hidden_at: new Date().toISOString() })
              showToast({
                text: 'Listo. Te dejamos el recordatorio arriba',
                undo: () => mutate({ onboarding_hidden_at: null }),
              })
            }}
          >
            Ahora no
          </Button>
        </div>

        <div aria-hidden="true" className="flex gap-1">
          {STEP_IDS.map((id) => (
            <span
              key={id}
              className={`h-1 flex-1 rounded-full transition-colors duration-300 ${done[id] ? 'bg-accent' : 'bg-line'}`}
            />
          ))}
        </div>

        {STEP_GROUPS.map((g) => (
          <div key={g.title}>
            <h3 className="pt-2 pb-0.5 text-caption font-semibold text-ink-faint">{g.title}</h3>
            <ul className="divide-y divide-line">
              {g.ids.map((id) => (
                <li key={id}>
                  <Fila id={id} done={done[id]} onOpen={() => setHoja({ id, done: done[id], open: true, n: (hoja?.n ?? 0) + 1 })} />
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div className="flex gap-2">
          <Button
            variant="ghost"
            className="flex-1 border border-line px-2!"
            onClick={() => void navigate('/', { state: { welcome: 'tour' } })}
          >
            Ver el recorrido
          </Button>
          <Button variant="ghost" className="flex-1 border border-line px-2!" onClick={() => quitar(true)}>
            No mostrar más
          </Button>
        </div>
      </section>
    )
  }

  return (
    <>
      {vista()}
      {hoja && (
        <StepSheet
          key={hoja.n}
          id={hoja.id}
          done={hoja.done}
          open={hoja.open}
          onClose={() => setHoja({ ...hoja, open: false })}
        />
      )}
    </>
  )
}

function Fila({ id, done, onOpen }: { id: StepId; done: boolean; onOpen: () => void }) {
  const { title, sub, doneSub, Icono } = STEPS[id]
  return (
    <button
      type="button"
      onClick={onOpen}
      className="-mx-2 flex min-h-16 w-[calc(100%+16px)] items-center gap-3 rounded-md px-2 py-2 text-left transition-colors duration-(--duration-fast) hover:bg-surface-raised"
    >
      <span
        className={`grid size-8.5 shrink-0 place-items-center rounded-full border-[1.5px] text-body transition-colors duration-200 ${
          done ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong text-accent-text'
        }`}
      >
        {done ? <IconoCheck strokeWidth={2.8} /> : <Icono />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-body font-medium lg:text-[15px]">{title}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              done ? 'bg-accent-soft text-accent-text' : 'bg-surface-raised text-ink-muted'
            }`}
          >
            {done ? 'Hecho' : 'Opcional'}
          </span>
        </span>
        <span className="text-[13px] text-ink-faint">{done ? doneSub : sub}</span>
      </span>
      <IconoDerecha className="shrink-0 text-lg text-ink-faint" />
    </button>
  )
}

/** Lo que queda tras «Ahora no»: el avance y el siguiente, en una línea. */
function Franja({
  avance,
  ratio,
  siguiente,
  onOpen,
}: {
  avance: string
  ratio: number
  siguiente: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="welcome-rise flex min-h-18 w-full items-center gap-3.5 rounded-[18px] border border-accent-line bg-accent-soft px-3.5 py-3 text-left"
    >
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" className="shrink-0 -rotate-90">
        <circle cx="20" cy="20" r="16" fill="none" stroke="var(--color-line-strong)" strokeWidth="4" />
        {ratio > 0 && (
          <circle
            cx="20"
            cy="20"
            r="16"
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="4"
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="1"
            strokeDashoffset={1 - ratio}
            className="transition-[stroke-dashoffset] duration-(--duration-count) ease-out"
          />
        )}
      </svg>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-caption font-semibold text-accent-text">Primeros pasos · {avance}</span>
        <span className="text-[15px] leading-tight font-semibold">
          Siguiente: {siguiente.charAt(0).toLowerCase() + siguiente.slice(1)}
        </span>
      </span>
      <span className="flex h-10 shrink-0 items-center rounded-lg bg-accent px-3.5 text-body-sm font-semibold text-accent-ink">
        Continuar
      </span>
    </button>
  )
}

function Completo({ onClose }: { onClose: () => void }) {
  return (
    <section className="welcome-rise flex flex-col gap-3 rounded-[20px] border border-accent-line bg-surface p-5">
      <span className="gym-pop grid size-12 place-items-center rounded-full bg-accent text-2xl text-accent-ink">
        <IconoCheck strokeWidth={2.8} />
      </span>
      <h2 className="text-title font-semibold">Lock In ya es tuyo</h2>
      <p className="text-body-sm text-ink-muted">
        Hiciste todos los primeros pasos. Lo que conectaste se cambia en Ajustes › Conexiones.
      </p>
      <Button variant="primary" size="lg" onClick={onClose}>
        Cerrar
      </Button>
    </section>
  )
}
