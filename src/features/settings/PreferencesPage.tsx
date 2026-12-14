import { useState } from 'react'
import { Card } from '@/components/ui/Card'
import { Field, Input } from '@/components/ui/Field'
import { Picker } from '@/components/ui/Picker'
import { Segmented } from '@/components/ui/Segmented'
import { deviceZone, zoneLabel } from '@/core/time/zones'
import { CURRENCIES, useUpdateProfile } from './profile'
import type { Profile } from './profile'
import { Block, Group, Note, SavedStatus, StackedRow } from './SettingsParts'
import { TimezoneField } from './TimezoneField'
import { WithProfile } from './WithProfile'

const UNIDADES = [
  { value: 'kg', label: 'kg' },
  { value: 'lb', label: 'lb' },
] as const

const INICIOS_SEMANA = [
  { value: 1, label: 'Lunes' },
  { value: 0, label: 'Domingo' },
] as const

/** Ajustes › Preferencias: lo que vive en `profiles`. Se guarda al tocar. */
export function PreferencesPage() {
  return <WithProfile>{(perfil) => <Preferencias perfil={perfil} />}</WithProfile>
}

function Preferencias({ perfil }: { perfil: Profile }) {
  // Uno solo para toda la sección, así el aviso de «Guardado» es uno.
  const { mutate: guardar, status } = useUpdateProfile()

  // Si la moneda guardada no está en la lista, se agrega igual: si no, el
  // campo mostraría otra cosa que la guardada.
  const monedas = CURRENCIES.map((c) => ({ value: c.code as string, label: `${c.code} · ${c.label}` }))
  if (!CURRENCIES.some((c) => c.code === perfil.currency)) {
    monedas.unshift({ value: perfil.currency, label: perfil.currency })
  }

  const telefono = deviceZone()

  function elegirMoneda(code: string) {
    const elegida = CURRENCIES.find((c) => c.code === code)
    // Los decimales siempre salen de la lista, nunca de la mano (D5).
    if (elegida) guardar({ currency: elegida.code, currency_decimals: elegida.decimals })
  }

  return (
    <div className="flex flex-col gap-5">
      <Block title="Tú" aside={<SavedStatus status={status} />}>
        <Card className="space-y-2">
          {/* La key la reinicia si el nombre cambia desde otro lado. */}
          <CampoNombre
            key={perfil.display_name ?? ''}
            actual={perfil.display_name}
            onGuardar={(nombre) => guardar({ display_name: nombre })}
          />
          <p className="text-caption text-ink-faint">Así te saluda la pantalla Hoy.</p>
        </Card>
      </Block>

      <Block title="Región">
        <Card className="space-y-4">
          <Field label="Moneda">
            {(id) => <Picker id={id} label="Moneda" value={perfil.currency} options={monedas} onChange={elegirMoneda} />}
          </Field>
          <div className="flex flex-col gap-1.5">
            <Field label="Zona horaria">
              {(id) => <TimezoneField id={id} value={perfil.timezone} onChange={(timezone) => guardar({ timezone })} />}
            </Field>
            {/* De viaje, o en otro computador: se ofrece la del dispositivo sin cambiarla sola. */}
            {telefono && telefono !== perfil.timezone && (
              <button
                type="button"
                onClick={() => guardar({ timezone: telefono })}
                className="self-start text-left text-caption text-ink-muted underline underline-offset-2"
              >
                Este dispositivo está en {zoneLabel(telefono)}. Usar esa.
              </button>
            )}
          </div>
        </Card>
      </Block>

      <Group title="Formato">
        <StackedRow label="Peso en" sub="Gimnasio y peso corporal">
          <Segmented
            label="Peso en"
            options={UNIDADES}
            value={perfil.weight_unit}
            onChange={(weight_unit) => guardar({ weight_unit })}
          />
        </StackedRow>
        <StackedRow label="La semana parte el" sub="Horario, semana del gimnasio y resúmenes">
          <Segmented
            label="La semana parte el"
            options={INICIOS_SEMANA}
            value={perfil.week_starts_on}
            onChange={(week_starts_on) => guardar({ week_starts_on })}
          />
        </StackedRow>
      </Group>
      <Note>Todo se guarda al tocar.</Note>
    </div>
  )
}

/** El nombre se guarda al salir del campo o con Enter, no a cada letra. */
function CampoNombre({ actual, onGuardar }: { actual: string | null; onGuardar: (nombre: string | null) => void }) {
  const [nombre, setNombre] = useState(actual ?? '')

  function guardarSiCambio() {
    const limpio = nombre.trim()
    const nuevo = limpio === '' ? null : limpio
    setNombre(limpio)
    if (nuevo !== actual) onGuardar(nuevo)
  }

  return (
    <Field label="Nombre">
      {(id) => (
        <Input
          id={id}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          onBlur={guardarSiCambio}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          enterKeyHint="done"
          maxLength={60}
          autoComplete="nickname"
        />
      )}
    </Field>
  )
}
