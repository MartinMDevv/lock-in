import type { CSSProperties } from 'react'
import { AREAS } from '@/components/layout/areas'
import {
  IconoBaja,
  IconoGimnasio,
  IconoHorario,
  IconoIA,
  IconoMas,
  IconoSube,
  IconoSubir,
  IconoTareas,
} from '@/components/ui/icons'
import { fechaLarga } from '@/lib/format'
import { useToday } from '@/features/settings/profile'

const espera = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` })

/** Un pedacito de la app para cada pantalla del recorrido. Es decorativo: el texto de al lado lo dice todo. */
export function WelcomeArt({ step }: { step: 0 | 1 | 2 | 3 }) {
  return (
    // En un teléfono bajo se achica entera, para que el texto quepa sin desplazarse.
    <div aria-hidden="true" className="settings-in w-77.5 select-none max-lg:[@media(max-height:780px)]:[zoom:0.7]">
      {step === 0 && <MiniHoy />}
      {step === 1 && <MiniAreas />}
      {step === 2 && <MiniRegistrar />}
      {step === 3 && <MiniFuentes />}
    </div>
  )
}

function MiniHoy() {
  const { now, timezone } = useToday()
  const fila = 'welcome-rise flex h-8.5 items-center gap-2.5 rounded-md bg-bg px-2.5 text-[13px]'
  const titulo = 'welcome-rise mt-1 text-[11px] font-semibold text-ink-muted'
  return (
    <div className="flex flex-col gap-2.5 rounded-[22px] border border-line bg-surface p-4">
      <div className="welcome-rise flex flex-col">
        <span className="text-body font-semibold">Hoy</span>
        <span className="text-[11px] text-ink-faint first-letter:uppercase">{fechaLarga(now, timezone)}</span>
      </div>
      <span className={titulo} style={espera(80)}>
        Tu día
      </span>
      <span className={fila} style={espera(140)}>
        <span className="w-8.5 text-[11px] text-ink-faint">08:30</span>
        Clase de inglés
      </span>
      <span
        className="welcome-rise flex h-10 items-center gap-2.5 rounded-md border border-accent-line bg-accent-soft px-2.5 text-[13px] font-medium"
        style={espera(220)}
      >
        <span className="w-8.5 text-[11px] font-semibold text-accent-text">Ahora</span>
        <span className="flex-1">Reunión de equipo</span>
        <span className="text-[11px] text-ink-muted">40 min</span>
      </span>
      <span className={fila} style={espera(300)}>
        <span className="w-8.5 text-[11px] text-ink-faint">19:30</span>
        Gimnasio · Torso
      </span>
      <span className={titulo} style={espera(380)}>
        Qué vence
      </span>
      <span className={fila} style={espera(440)}>
        <span className="size-4 rounded-[5px] border-[1.5px] border-line-strong" />
        <span className="flex-1">Pagar la luz</span>
        <span className="text-[11px] text-warning">Hoy</span>
      </span>
      <div className="welcome-rise grid grid-cols-2 gap-2" style={espera(520)}>
        {[
          ['Gimnasio', 'Hoy toca Torso'],
          ['Plata · Ocio', 'Te queda la mitad'],
        ].map(([area, dato]) => (
          <span key={area} className="flex flex-col rounded-md bg-bg px-2.5 py-2">
            <span className="text-[10px] text-ink-faint">{area}</span>
            <span className="text-caption font-semibold">{dato}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

const QUE_ES: Record<string, string> = {
  '/schedule': 'Clases, turnos y bloques',
  '/tasks': 'Tus pendientes y cuándo vencen',
  '/gym': 'Rutinas, sesiones y progreso',
  '/money': 'Sobres, gastos e ingresos',
}

function MiniAreas() {
  return (
    <div className="rounded-[22px] border border-line bg-surface p-3.5">
      <div className="divide-y divide-line">
        {AREAS.filter((a) => a.to !== '/').map(({ to, etiqueta, Icono }, i) => (
          <div key={to} className="welcome-rise flex h-14 items-center gap-3 px-1.5" style={espera(80 + i * 90)}>
            <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-raised text-lg text-accent-text">
              <Icono />
            </span>
            <span className="flex flex-col">
              <span className="text-body-sm font-semibold">{etiqueta}</span>
              <span className="text-caption text-ink-faint">{QUE_ES[to]}</span>
            </span>
          </div>
        ))}
      </div>
      <div className="welcome-rise mt-2 grid grid-cols-5 border-t border-line pt-2.5 pb-1" style={espera(520)}>
        {AREAS.map(({ to, etiqueta, Icono }) => (
          <span
            key={to}
            className={`flex flex-col items-center gap-0.5 text-[10px] ${to === '/' ? 'text-accent-text' : 'text-ink-faint'}`}
          >
            <Icono className="text-lg" />
            {etiqueta}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Las mismas cuatro opciones, y en el mismo orden, que `RegisterSheet`. */
const REGISTRAR = [
  { nombre: 'Gasto', Icono: IconoBaja },
  { nombre: 'Tarea', Icono: IconoTareas },
  { nombre: 'Serie', Icono: IconoGimnasio },
  { nombre: 'Ingreso', Icono: IconoSube },
] as const

function MiniRegistrar() {
  return (
    <div className="relative h-75">
      <div
        className="welcome-rise flex flex-col gap-2.5 rounded-[22px] border border-line bg-surface-sheet px-3.5 pt-2.5 pb-4"
        style={espera(450)}
      >
        <span className="h-1 w-8 self-center rounded-full bg-line-strong" />
        <span className="text-body-sm font-semibold">Registrar</span>
        <div className="grid grid-cols-2 gap-2">
          {REGISTRAR.map(({ nombre, Icono }, i) => (
            <span
              key={nombre}
              className="welcome-rise flex h-15.5 flex-col justify-between rounded-lg border border-line bg-bg px-3 py-2.5 text-[13px] font-medium"
              style={espera(560 + i * 70)}
            >
              <Icono className="text-lg text-accent-text" />
              {nombre}
            </span>
          ))}
        </div>
      </div>
      <span className="absolute right-19 bottom-5 flex h-6.5 items-center gap-1.5 rounded-sm border border-line-strong bg-surface-raised px-2.5 text-[11px] text-ink-muted">
        En el computador
        <kbd className="rounded-[5px] border border-line-strong bg-bg px-1.5 font-mono text-[10px] text-ink">N</kbd>
      </span>
      <span className="absolute right-1.5 bottom-1 size-14">
        <span className="welcome-pulse absolute inset-0 rounded-2xl bg-accent" />
        <span className="relative grid size-14 place-items-center rounded-2xl bg-accent text-2xl text-accent-ink shadow-fab">
          <IconoMas strokeWidth={2.4} />
        </span>
      </span>
    </div>
  )
}

const FUENTES = [
  { nombre: 'Importar desde otra app', detalle: 'Un CSV con tareas, gastos o entrenos', Icono: IconoSubir, marca: 'Opcional' },
  { nombre: 'Conectar una IA', detalle: 'Que te diga qué tienes hoy o anote por ti', Icono: IconoIA, marca: 'Opcional' },
  // Pasa a «Opcional» (y a los primeros pasos) cuando exista: docs/GOOGLE_CALENDAR.md.
  { nombre: 'Google Calendar', detalle: 'Tus eventos, en Horario y en Tu día', Icono: IconoHorario, marca: 'Pronto' },
] as const

function MiniFuentes() {
  return (
    <div className="flex flex-col gap-2.5">
      {FUENTES.map(({ nombre, detalle, Icono, marca }, i) => (
        <div
          key={nombre}
          className={`welcome-rise flex items-center gap-3 rounded-2xl border border-line p-3.5 ${marca === 'Pronto' ? 'border-dashed' : 'bg-surface'}`}
          style={espera(100 + i * 110)}
        >
          <span className="grid size-10.5 shrink-0 place-items-center rounded-lg bg-surface-raised text-xl text-accent-text">
            <Icono />
          </span>
          <span className="flex flex-1 flex-col gap-0.5">
            <span className="text-body-sm font-semibold">{nombre}</span>
            <span className="text-caption text-ink-faint">{detalle}</span>
          </span>
          <span className="rounded-full bg-surface-raised px-2 py-1 text-[10px] font-semibold text-ink-muted">{marca}</span>
        </div>
      ))}
    </div>
  )
}
