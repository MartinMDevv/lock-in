import { useMediaQuery } from '@/lib/media'
import { applyTheme, parseTheme } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useUpdateProfile } from './profile'
import { Block, Note, SavedStatus } from './SettingsParts'
import { WithProfile } from './WithProfile'

const TEMAS = [
  { value: 'dark', label: 'Oscuro' },
  { value: 'light', label: 'Claro' },
  { value: 'system', label: 'Sistema' },
] as const satisfies readonly { value: Theme; label: string }[]

/** Ajustes › Apariencia. */
export function AppearancePage() {
  return <WithProfile>{(perfil) => <SelectorTema actual={parseTheme(perfil.theme)} />}</WithProfile>
}

/**
 * Tema oscuro, claro o del sistema, con una vista previa de cada uno. Se
 * guarda al tocarlo: el cambio se ve al instante, y si el guardado falla
 * vuelve al que estaba.
 */
function SelectorTema({ actual }: { actual: Theme }) {
  const guardar = useUpdateProfile()
  const sistemaOscuro = useMediaQuery('(prefers-color-scheme: dark)')

  // Se pinta ya, sin esperar a la caché. Si el guardado falla, la caché
  // vuelve al tema anterior y useProfileTheme lo repinta.
  function elegir(tema: Theme) {
    if (tema === actual) return
    applyTheme(tema)
    guardar.mutate({ theme: tema })
  }

  const nota = {
    dark: 'El tema oscuro es el original de Lock In.',
    light: 'El tema claro usa los mismos tonos de Lock In sobre fondo claro.',
    system: `Sigue el modo de tu teléfono o computador: ahora está ${sistemaOscuro ? 'oscuro' : 'claro'}.`,
  }[actual]

  return (
    <Block title="Tema" aside={<SavedStatus status={guardar.status} />}>
      <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-2.5">
        {TEMAS.map((t) => (
          <label
            key={t.value}
            className="group flex cursor-pointer flex-col gap-2.5 rounded-xl border-[1.5px] border-line bg-surface p-2 pb-3 outline-offset-2 outline-accent-text transition-colors duration-200 has-checked:border-accent has-focus-visible:outline-2"
          >
            <input
              type="radio"
              name="theme"
              value={t.value}
              checked={t.value === actual}
              onChange={() => elegir(t.value)}
              className="sr-only"
            />
            <VistaPrevia tema={t.value} />
            <span className="flex items-center gap-2 px-1 text-body-sm font-medium lg:text-[15px]">
              <span
                aria-hidden="true"
                className="grid size-4.5 shrink-0 place-items-center rounded-full border-[1.5px] border-line-strong group-has-checked:border-accent-text"
              >
                <span className="size-2 scale-0 rounded-full bg-accent-text transition-transform duration-200 ease-pop group-has-checked:scale-100" />
              </span>
              {t.label}
            </span>
          </label>
        ))}
      </div>
      <Note>{nota}</Note>
    </Block>
  )
}

/**
 * Los colores salen de los mismos tokens de la app: son `light-dark(…)`, así
 * que basta fijar el `color-scheme` de cada mitad para verla clara u oscura.
 */
function VistaPrevia({ tema }: { tema: Theme }) {
  return (
    <span aria-hidden="true" className="relative block h-23 overflow-hidden rounded-md border border-line">
      <Pantalla esquema={tema === 'dark' ? 'dark' : 'light'} />
      {/* Sistema va partida en diagonal: clara arriba, oscura abajo. */}
      {tema === 'system' && <Pantalla esquema="dark" recorte="polygon(100% 0, 100% 100%, 0 100%)" />}
    </span>
  )
}

function Pantalla({ esquema, recorte }: { esquema: 'light' | 'dark'; recorte?: string }) {
  return (
    <span className="absolute inset-0 block bg-bg" style={{ colorScheme: esquema, clipPath: recorte }}>
      <span className="absolute top-3 left-2.5 h-1.75 w-[42%] rounded bg-ink opacity-85" />
      <span className="absolute top-6.5 left-2.5 h-1.25 w-[62%] rounded bg-ink opacity-35" />
      <span className="absolute inset-x-2.5 top-10.5 h-5.5 rounded-[6px] border border-line bg-surface" />
      <span className="absolute right-2.5 bottom-2 size-4.5 rounded-[6px] bg-accent" />
    </span>
  )
}
