import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Input } from '@/components/ui/Field'
import { IconoCheck } from '@/components/ui/icons'
import { Sheet } from '@/components/ui/Sheet'
import { showToast } from '@/components/ui/toast'
import { suggestedEnvelopes } from '@/core/money/presets'
import { dueOnFor } from '@/core/welcome/steps'
import type { StepId, TaskWhen } from '@/core/welcome/steps'
import { useCreateEnvelopes } from '@/features/money/money'
import { usePrefs, useToday } from '@/features/settings/profile'
import { createTaskInput, useCreateTask } from '@/features/tasks/tasks'
import { formatMoney } from '@/lib/format'
import { newId } from '@/lib/optimistic'
import { STEPS } from './first-steps'

/** La hoja de un primer paso: para qué sirve, su acción y «Ahora no». */
export function StepSheet({
  id,
  done,
  open,
  onClose,
}: {
  id: StepId
  done: boolean
  open: boolean
  onClose: () => void
}) {
  const navigate = useNavigate()
  const { sheetTitle, body, Icono, to, toLabel } = STEPS[id]

  const ir = (
    <Button variant="primary" size="lg" className="w-full" onClick={() => void navigate(to)}>
      {toLabel}
    </Button>
  )

  return (
    <Sheet open={open} onClose={onClose} title={sheetTitle}>
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-surface-raised text-[22px] text-accent-text">
            <Icono />
          </span>
          <p className="flex-1 text-body-sm text-ink-muted">{body}</p>
          <span className="rounded-full bg-surface-raised px-2 py-1 text-[11px] font-semibold text-ink-muted">
            Opcional
          </span>
        </div>

        {done ? (
          <>
            <p className="flex items-center gap-2 text-body-sm text-accent-text">
              <IconoCheck strokeWidth={2.6} />
              Este paso ya está hecho.
            </p>
            {ir}
          </>
        ) : (
          <>
            {id === 'import' && (
              <>
                <Pasos
                  pasos={['Elige qué vas a importar', 'Sube el .csv o baja la plantilla', 'Revisa la vista previa e importa']}
                />
                <Nota>Siempre puedes deshacer una importación.</Nota>
                {ir}
              </>
            )}
            {id === 'ai' && (
              <>
                <Ejemplos />
                <Nota>
                  Por ahora se conecta desde un computador. Tú eliges si puede solo leer o también anotar; nunca ve tu
                  contraseña y la desconectas cuando quieras.
                </Nota>
                <Button variant="primary" size="lg" className="w-full" onClick={() => void navigate(to)}>
                  Ver cómo conectarla
                </Button>
              </>
            )}
            {id === 'task' && <Tarea onClose={onClose} />}
            {id === 'routine' && (
              <>
                <Pasos pasos={['Elige una plantilla o parte de cero', 'Ajusta las series y los días', 'Entrena cuando quieras']} />
                <Nota>No necesitas hacer una sesión para empezar.</Nota>
                {ir}
              </>
            )}
            {id === 'envelopes' && <Sobres onClose={onClose} />}
          </>
        )}

        <Button size="lg" className="w-full border-line-strong! bg-transparent!" onClick={onClose}>
          {done ? 'Cerrar' : 'Ahora no'}
        </Button>
      </div>
    </Sheet>
  )
}

function Nota({ children }: { children: ReactNode }) {
  return <p className="px-0.5 text-caption text-ink-faint">{children}</p>
}

function Pasos({ pasos }: { pasos: readonly string[] }) {
  return (
    <ol className="divide-y divide-line rounded-[14px] border border-line bg-surface">
      {pasos.map((p, i) => (
        <li key={p} className="flex min-h-13 items-center gap-3 px-3.5 text-body-sm">
          <span
            aria-hidden="true"
            className="grid size-6 shrink-0 place-items-center rounded-full bg-surface-raised text-caption font-semibold"
          >
            {i + 1}
          </span>
          {p}
        </li>
      ))}
    </ol>
  )
}

const EJEMPLOS = [
  { texto: '¿Qué tengo mañana?', mio: true },
  { texto: 'Inglés a las 08:30, y vence pagar la luz.', mio: false },
  { texto: 'Anota la tarea de comprar pan para hoy', mio: true },
] as const

function Ejemplos() {
  return (
    <div className="flex flex-col gap-2">
      <p className="px-0.5 text-[13px] font-semibold text-ink-muted">Le puedes decir cosas como</p>
      {EJEMPLOS.map((e, i) => (
        <p
          key={e.texto}
          className={`welcome-rise max-w-[84%] rounded-2xl px-3.5 py-2.5 text-body-sm ${
            e.mio ? 'self-end bg-accent text-accent-ink' : 'self-start bg-surface-raised'
          }`}
          style={{ animationDelay: `${120 + i * 160}ms` }}
        >
          {e.texto}
        </p>
      ))}
    </div>
  )
}

const CUANDO: readonly { value: TaskWhen; label: string }[] = [
  { value: 'today', label: 'Hoy' },
  { value: 'tomorrow', label: 'Mañana' },
  { value: 'week', label: 'Esta semana' },
  { value: 'none', label: 'Sin fecha' },
]

function Tarea({ onClose }: { onClose: () => void }) {
  const { today } = useToday()
  const { week_starts_on } = usePrefs()
  const crear = useCreateTask()
  const [titulo, setTitulo] = useState('')
  const [cuando, setCuando] = useState<TaskWhen>('today')
  const limpio = titulo.trim()

  function guardar(e: FormEvent) {
    e.preventDefault()
    if (limpio === '') return
    const due_on = dueOnFor(cuando, today, week_starts_on)
    crear.mutate(createTaskInput({ title: limpio, due_on }))
    showToast({ text: due_on === today ? 'Tarea agregada a Qué vence' : 'Tarea agregada a Tareas' })
    onClose()
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-3">
      <Input
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
        aria-label="Nueva tarea"
        placeholder="¿Qué tienes que hacer?"
        maxLength={200}
        enterKeyHint="done"
        autoComplete="off"
      />
      <div role="group" aria-label="Para cuándo" className="flex flex-wrap gap-2">
        {CUANDO.map((c) => (
          <Chip key={c.value} selected={c.value === cuando} onClick={() => setCuando(c.value)}>
            {c.label}
          </Chip>
        ))}
      </div>
      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={limpio === ''}>
        Agregar tarea
      </Button>
    </form>
  )
}

function Sobres({ onClose }: { onClose: () => void }) {
  const prefs = usePrefs()
  const crear = useCreateEnvelopes()
  const sugeridos = suggestedEnvelopes(prefs.currency, prefs.currency_decimals)
  // Suscripciones parte sin marcar, como en el diseño.
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(() => new Set(sugeridos.slice(0, 3).map((s) => s.name)))
  const n = elegidos.size

  function alternar(nombre: string) {
    const nuevos = new Set(elegidos)
    if (!nuevos.delete(nombre)) nuevos.add(nombre)
    setElegidos(nuevos)
  }

  function guardar() {
    crear.mutate(
      sugeridos.filter((s) => elegidos.has(s.name)).map((s, i) => ({ ...s, id: newId(), sort_order: i })),
      { onSuccess: () => showToast({ text: n === 1 ? '1 sobre creado en Plata' : `${n} sobres creados en Plata` }) },
    )
    onClose()
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {sugeridos.map((s) => {
          const elegido = elegidos.has(s.name)
          return (
            <button
              key={s.name}
              type="button"
              role="checkbox"
              aria-checked={elegido}
              onClick={() => alternar(s.name)}
              className={`flex min-h-16 flex-col justify-center gap-0.5 rounded-[14px] border-[1.5px] px-3 py-2.5 text-left transition-colors duration-(--duration-fast) ${
                elegido ? 'border-accent bg-accent-soft' : 'border-line bg-surface'
              }`}
            >
              <span className="text-[15px] font-semibold">{s.name}</span>
              <span className="text-caption text-ink-faint">{formatMoney(s.fill_value, prefs)}</span>
            </button>
          )
        })}
      </div>
      <Nota>
        Son sugerencias: los montos se cambian después en Plata. Si prefieres armarlos paso a paso, entra a Plata sin
        crear ninguno y te guía.
      </Nota>
      <Button variant="primary" size="lg" className="w-full" disabled={n === 0} onClick={guardar}>
        {n === 0 ? 'Elige al menos uno' : n === 1 ? 'Crear 1 sobre' : `Crear ${n} sobres`}
      </Button>
    </>
  )
}
