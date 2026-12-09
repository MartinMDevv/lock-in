import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { leaveTo } from '@/lib/leave'
import { useAuth } from '@/features/auth/auth-context'
import { Button } from '@/components/ui/Button'
import { LogoMark } from '@/components/ui/LogoMark'
import { Segmented } from '@/components/ui/Segmented'
import { saveMcpLevel } from '@/features/settings/connections'
import { DEFAULT_MCP_LEVEL, MCP_LEVELS } from '@/features/settings/mcp-levels'
import type { McpLevel } from '@/features/settings/mcp-levels'

/** Lo que piden los permisos de OIDC, en palabras. Supabase no deja inventar otros. */
/**
 * Lo que un permiso agrega a lo que la IA ya hace con tus datos de Lock In.
 *
 * `openid` y `email` no van en la lista: Supabase los pide por defecto y lo
 * único que dan es la dirección de la cuenta, que la frase «Entraría con tu
 * cuenta …» ya muestra. Como «Ver tu correo» se leía como «leer tus mensajes»
 * (que nunca pasa), se quitó el 9-dic.
 */
const SCOPES: Record<string, string> = {
  profile: 'Ver tu nombre',
  phone: 'Ver tu teléfono',
}

/**
 * La pantalla de permiso del servidor MCP (D39, paso M2 de `docs/MCP.md`).
 *
 * Supabase Auth manda acá con `?authorization_id=…` cuando una IA pide
 * entrar a la cuenta. La pantalla la pone Lock In: muestra quién pide y qué
 * podrá hacer, y la persona permite o no. Nada entra sin este «Permitir».
 *
 * Va fuera de la cáscara de la app: es una decisión, no un área.
 */
export function ConsentPage() {
  const [params] = useSearchParams()
  const id = params.get('authorization_id')
  const { session } = useAuth()
  const [decidiendo, setDecidiendo] = useState<'approve' | 'deny' | null>(null)
  const [fallo, setFallo] = useState(false)
  // Parte en lo mínimo: la persona sube el nivel si quiere (D39).
  const [nivel, setNivel] = useState<McpLevel>(DEFAULT_MCP_LEVEL)

  const detalle = useQuery({
    queryKey: ['oauth-authorization', id],
    enabled: id !== null,
    // Cada autorización se lee una vez: no tiene sentido guardarla ni reintentarla sola.
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(id ?? '')
      if (error) throw error
      // Si ya había dado permiso antes, Supabase devuelve directo a dónde volver.
      if (!('authorization_id' in data)) {
        leaveTo(data.redirect_url)
        return null
      }
      return data
    },
  })

  async function decidir(decision: 'approve' | 'deny') {
    if (!id) return
    setDecidiendo(decision)
    setFallo(false)
    // El nivel se guarda antes de permitir: así el primer token ya nace con él.
    if (decision === 'approve' && detalle.data) {
      try {
        await saveMcpLevel(session?.user.id ?? '', detalle.data.client.id, nivel)
      } catch {
        setDecidiendo(null)
        setFallo(true)
        return
      }
    }
    const { data, error } =
      decision === 'approve'
        ? await supabase.auth.oauth.approveAuthorization(id)
        : await supabase.auth.oauth.denyAuthorization(id)
    if (error) {
      setDecidiendo(null)
      setFallo(true)
      return
    }
    // Vuelve a la IA con el código (o con el «no»): la pantalla termina acá.
    leaveTo(data.redirect_url)
  }

  const d = detalle.data
  const datos = (d?.scope ?? '').split(' ').flatMap((s) => (SCOPES[s] ? [SCOPES[s]] : []))
  let host = ''
  try {
    host = d ? new URL(d.redirect_uri).host : ''
  } catch {
    host = d?.redirect_uri ?? ''
  }
  // El MCP local (Claude Code, Codex…) vuelve a un programa en el mismo PC.
  const local = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host)

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="flex w-full max-w-sm flex-col gap-5">
        <LogoMark className="size-10" />

        {id === null && (
          <p role="alert" className="text-body-sm text-danger">
            Falta el pedido de autorización. Vuelve a conectar Lock In desde tu IA.
          </p>
        )}

        {id !== null && detalle.isPending && <p className="text-body-sm text-ink-muted">Cargando…</p>}

        {detalle.isError && (
          <p role="alert" className="text-body-sm text-danger">
            Este pedido ya no vale (vencen a los pocos minutos) o no existe. Vuelve a conectar Lock In desde tu IA.
          </p>
        )}

        {d && (
          <>
            <div className="flex flex-col gap-1.5">
              <h1 className="text-title font-semibold">
                ¿Dejar que {d.client.name || 'esta aplicación'} use tu Lock In?
              </h1>
              <p className="text-body-sm text-ink-muted">
                Usaría tu cuenta <span className="break-all text-ink">{session?.user.email}</span>.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-body-sm font-medium">¿Qué puede hacer?</p>
              <Segmented label="Qué puede hacer" options={MCP_LEVELS} value={nivel} onChange={setNivel} />
              <p className="text-caption text-ink-muted">{MCP_LEVELS.find((l) => l.value === nivel)?.detail}</p>
            </div>

            {datos.length > 0 && (
              <div className="rounded-2xl border border-line bg-surface p-4">
                <p className="mb-2 text-body-sm font-medium">Además verá</p>
                <ul className="list-disc space-y-1 pl-5 text-body-sm text-ink-muted">
                  {datos.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-caption text-ink-faint">
              Cambias lo que puede hacer o le quitas el acceso cuando quieras en Ajustes › Conexiones.
            </p>

            {fallo && (
              <p role="alert" className="text-body-sm text-danger">
                No se pudo guardar tu respuesta. Revisa la conexión y vuelve a intentarlo.
              </p>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="flex-1" onClick={() => void decidir('deny')} disabled={decidiendo !== null}>
                {decidiendo === 'deny' ? 'Volviendo…' : 'No permitir'}
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => void decidir('approve')}
                disabled={decidiendo !== null}
              >
                {decidiendo === 'approve' ? 'Permitiendo…' : 'Permitir'}
              </Button>
            </div>
            <p className="text-center text-caption text-ink-faint">
              {local ? 'Se conecta a un programa en este computador' : 'Al permitir vuelves a'}{' '}
              <span className="break-all">{host}</span>
            </p>
          </>
        )}
      </div>
    </main>
  )
}
