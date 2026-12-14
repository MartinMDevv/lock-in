import { Link, Navigate } from 'react-router'
import { Avatar } from '@/components/ui/Avatar'
import { IconoDerecha } from '@/components/ui/icons'
import { dayOf } from '@/core/time/day'
import { useAuth } from '@/features/auth/auth-context'
import { textoDescanso } from '@/features/gym/labels'
import { diaMes } from '@/lib/format'
import { iniciales } from '@/lib/initials'
import { useMediaQuery } from '@/lib/media'
import { parseTheme } from '@/lib/theme'
import { useArchivedCount } from './archived'
import { useConnections } from './connections'
import { readLastExport } from './last-export'
import { useGymPrefs, usePrefs, useProfile, useToday, useUserId } from './profile'
import { GROUPS, SECTIONS } from './sections'
import type { SectionId } from './sections'
import { SignOutButton } from './SignOutButton'

const TEMAS = { dark: 'Oscuro', light: 'Claro', system: 'Sistema' } as const

/** Una línea por sección con cómo está ahora, para no tener que abrirla. */
function useSummaries(archivados: number): Partial<Record<SectionId, string>> {
  const prefs = usePrefs()
  const gym = useGymPrefs()
  const tema = parseTheme(useProfile().data?.theme ?? null)
  const conexiones = useConnections().data
  const { today, timezone } = useToday()
  const ultimo = readLastExport(useUserId())
  const diaUltimo = ultimo && dayOf(ultimo, timezone)
  const salto = (gym.gym_weight_step / 100).toLocaleString('es-CL')

  return {
    preferences: `${prefs.currency} · ${prefs.weight_unit} · semana desde el ${prefs.week_starts_on === 0 ? 'domingo' : 'lunes'}`,
    appearance: TEMAS[tema],
    gym: `Descanso ${textoDescanso(gym.gym_rest_seconds)} · salto ${salto} ${prefs.weight_unit}`,
    archived: archivados === 0 ? 'Nada archivado' : archivados === 1 ? '1 elemento' : `${archivados} elementos`,
    connections:
      conexiones === undefined
        ? 'Las IA que usan tu Lock In'
        : conexiones.length === 0
          ? 'Ninguna conectada'
          : `${conexiones.length} ${conexiones.length === 1 ? 'conectada' : 'conectadas'} · ${conexiones.map((c) => c.name || 'IA sin nombre').join(', ')}`,
    help: 'La bienvenida y los primeros pasos',
    import: 'Desde un archivo CSV',
    export: diaUltimo ? `Último: ${diaUltimo === today ? 'hoy' : diaMes(diaUltimo)}` : 'CSV o JSON',
  }
}

/** El índice de Ajustes en el teléfono. En el escritorio el menú hace lo mismo, y se abre Preferencias. */
export function SettingsIndex() {
  const escritorio = useMediaQuery('(min-width: 1024px)')
  if (escritorio) return <Navigate to="/settings/preferences" replace />
  return <Indice />
}

function Indice() {
  const { session } = useAuth()
  const nombre = useProfile().data?.display_name
  const correo = session?.user.email
  const archivados = useArchivedCount()
  const resumen = useSummaries(archivados)

  return (
    <div className="flex flex-col gap-5.5">
      <h1 className="px-1 pt-2 text-[28px] leading-tight font-semibold tracking-[-0.02em]">Ajustes</h1>

      <Link
        to="/settings/account"
        className="flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-3.5 active:bg-surface-raised"
      >
        <Avatar iniciales={iniciales(nombre, correo)} className="size-13 text-lg" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-[17px] font-semibold">{nombre || 'Tu cuenta'}</span>
          <span className="truncate text-body-sm text-ink-faint">{correo}</span>
        </span>
        <IconoDerecha className="shrink-0 text-lg text-ink-faint" />
      </Link>

      {GROUPS.map((grupo) => (
        <section key={grupo} className="flex flex-col gap-2">
          <h2 className="px-1 text-body-sm font-semibold text-ink-muted">{grupo}</h2>
          <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {/* La cuenta va en la tarjeta de arriba, y en el teléfono no hay teclado físico. */}
            {SECTIONS.filter((s) => s.group === grupo && s.id !== 'account' && s.id !== 'shortcuts').map((s) => (
              <Link
                key={s.id}
                to={`/settings/${s.id}`}
                className="flex min-h-17 items-center gap-3.5 py-2.5 pr-3 pl-3.5 -outline-offset-2 active:bg-surface-raised"
              >
                <span className="grid size-9.5 shrink-0 place-items-center rounded-[11px] bg-surface-raised text-[19px] text-accent-text">
                  <s.Icono />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-body font-medium">{s.label}</span>
                  <span className="truncate text-[13px] text-ink-faint">{resumen[s.id]}</span>
                </span>
                {s.id === 'archived' && archivados > 0 && (
                  <span
                    aria-hidden="true"
                    className="grid h-6 min-w-6 place-items-center rounded-full bg-surface-raised px-2 text-caption font-semibold text-ink-muted"
                  >
                    {archivados}
                  </span>
                )}
                <IconoDerecha className="shrink-0 text-lg text-ink-faint" />
              </Link>
            ))}
          </div>
        </section>
      ))}

      <SignOutButton className="h-13 rounded-[14px] border border-line text-body font-medium text-danger" />
    </div>
  )
}
