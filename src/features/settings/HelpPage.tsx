import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { useUpdateProfile } from './profile'
import { Group, Note, Row } from './SettingsParts'

/** Ajustes › Ayuda: volver a ver la bienvenida y recuperar los primeros pasos quitados con «No mostrar más». */
export function HelpPage() {
  const navigate = useNavigate()
  const { mutate } = useUpdateProfile()

  function verBienvenida() {
    mutate({ onboarding_hidden_at: null, onboarding_dismissed_at: null })
    void navigate('/', { state: { welcome: 'hello' } })
  }

  return (
    <div className="flex flex-col gap-4">
      <Group title="Cómo se usa Lock In">
        <Row label="La bienvenida" sub="El recorrido de cuatro pantallas">
          <Button onClick={verBienvenida}>Ver la bienvenida</Button>
        </Row>
      </Group>
      <Note>También vuelve a mostrar «Primeros pasos» en Hoy. Nada de lo que tienes anotado cambia.</Note>
    </div>
  )
}
