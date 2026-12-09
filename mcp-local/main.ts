/**
 * MCP local de Lock In (D39, `docs/MCP.md`): corre en el PC de la persona y
 * se conecta por stdio a Claude Code, Codex, Cursor o Claude Desktop.
 *
 * Usa las mismas herramientas que el remoto (`supabase/functions/mcp/tools.ts`),
 * pero le habla directo a la base con el token de la persona: no pasa por la
 * Edge Function, así que no gasta invocaciones. RLS y el nivel que eligió para
 * esta IA (migración 12) se cumplen igual, porque el token es de OAuth y trae
 * su `client_id`.
 *
 * Uso:
 *   deno task --cwd mcp-local login    una vez: abre el navegador, apruebas y elige el nivel
 *   deno task --cwd mcp-local serve    lo que corre la IA (ver docs/MCP.md)
 *   deno task --cwd mcp-local logout   borra la sesión guardada en este PC
 *
 * La sesión se guarda en ~/.config/lock-in-mcp/session.json, solo legible por
 * la persona. Se puede quitar el acceso también desde Lock In › Ajustes ›
 * Conexiones.
 */
import { StdioServerTransport } from 'npm:@modelcontextprotocol/server@^2.0.0/stdio'
import { createClient } from 'npm:@supabase/supabase-js@2'

import type { Database } from '../src/types/database.ts'
import { buildServer } from '../supabase/functions/mcp/tools.ts'

/** Puerto fijo: la dirección de vuelta se registra una vez con este número. */
const PORT = 8976
const REDIRECT = `http://127.0.0.1:${PORT}/callback`

interface Session {
  url: string
  /** La clave publicable del proyecto (la misma que va en la app; no es secreta). */
  key: string
  client_id: string
  access_token?: string
  refresh_token?: string
  /** Milisegundos desde 1970. */
  expires_at?: number
}

// ── Dónde se guarda ─────────────────────────────────────────────────────────

const home = Deno.env.get('HOME') ?? Deno.env.get('USERPROFILE') ?? '.'
const DIR = `${Deno.env.get('XDG_CONFIG_HOME') ?? `${home}/.config`}/lock-in-mcp`
const FILE = `${DIR}/session.json`

async function load(): Promise<Session | null> {
  try {
    return JSON.parse(await Deno.readTextFile(FILE)) as Session
  } catch {
    return null
  }
}

async function save(s: Session) {
  await Deno.mkdir(DIR, { recursive: true, mode: 0o700 })
  await Deno.writeTextFile(FILE, JSON.stringify(s, null, 2), { mode: 0o600 })
}

/** Todo lo que no es el protocolo va a stderr: stdout es del MCP. */
const say = (text: string) => console.error(text)

// ── OAuth 2.1 con PKCE contra Supabase Auth ─────────────────────────────────

interface Discovery {
  authorization_endpoint: string
  token_endpoint: string
  registration_endpoint: string
}

async function discover(url: string): Promise<Discovery> {
  const r = await fetch(`${url}/.well-known/oauth-authorization-server/auth/v1`)
  if (!r.ok) throw new Error(`El servidor OAuth no responde (${r.status}). ¿Está activado en el panel?`)
  return (await r.json()) as Discovery
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
const random = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)))

async function tokenRequest(s: Session, body: Record<string, string>) {
  const { token_endpoint } = await discover(s.url)
  const r = await fetch(token_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', apikey: s.key },
    body: new URLSearchParams({ client_id: s.client_id, ...body }),
  })
  const data = (await r.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string; msg?: string }
  if (!r.ok || !data.access_token) throw new Error(data.error_description ?? data.msg ?? `Error ${r.status} al pedir el token`)
  return {
    ...s,
    access_token: data.access_token,
    refresh_token: data.refresh_token ?? s.refresh_token,
    expires_at: Date.now() + (data.expires_in ?? 3600) * 1000,
  }
}

function openBrowser(url: string) {
  const cmd = Deno.build.os === 'darwin' ? ['open', url] : Deno.build.os === 'windows' ? ['cmd', '/c', 'start', '', url] : ['xdg-open', url]
  try {
    new Deno.Command(cmd[0] ?? 'xdg-open', { args: cmd.slice(1), stdout: 'null', stderr: 'null' }).spawn()
  } catch {
    // Sin navegador a mano: la dirección ya quedó escrita en la terminal.
  }
}

async function login() {
  const url = (Deno.env.get('LOCK_IN_URL') ?? Deno.env.get('VITE_SUPABASE_URL') ?? '').replace(/\/$/, '')
  const key = Deno.env.get('LOCK_IN_KEY') ?? Deno.env.get('VITE_SUPABASE_ANON_KEY') ?? ''
  if (!url || !key) {
    throw new Error('Falta la dirección del proyecto: define LOCK_IN_URL y LOCK_IN_KEY, o corre el login desde el repo (lee su .env).')
  }
  const meta = await discover(url)

  // Una sola vez por PC: este MCP se registra como app de OAuth y guarda su id.
  const prev = await load()
  let client_id = prev?.url === url ? prev.client_id : ''
  if (!client_id) {
    const r = await fetch(meta.registration_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: key },
      body: JSON.stringify({
        client_name: 'Lock In local',
        redirect_uris: [REDIRECT],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      }),
    })
    const data = (await r.json()) as { client_id?: string; msg?: string; error_description?: string }
    if (!r.ok || !data.client_id) throw new Error(data.error_description ?? data.msg ?? `No se pudo registrar (${r.status})`)
    client_id = data.client_id
    await save({ url, key, client_id })
  }

  const verifier = random(32)
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  const state = random(16)
  const authorize = new URL(meta.authorization_endpoint)
  authorize.search = new URLSearchParams({
    response_type: 'code',
    client_id,
    redirect_uri: REDIRECT,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
  }).toString()

  // Espera la vuelta del navegador en 127.0.0.1 (solo este PC la ve).
  const { promise, resolve, reject } = Promise.withResolvers<string>()
  const server = Deno.serve({ hostname: '127.0.0.1', port: PORT, onListen: () => {} }, (req) => {
    const u = new URL(req.url)
    if (u.pathname !== '/callback') return new Response('No encontrado', { status: 404 })
    const page = (text: string) =>
      new Response(`<!doctype html><meta charset="utf-8"><title>Lock In</title><p style="font:16px system-ui;margin:3rem">${text}</p>`, {
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    if (u.searchParams.get('state') !== state) {
      reject(new Error('La respuesta no corresponde a este inicio de sesión.'))
      return page('Algo no calza. Vuelve a la terminal.')
    }
    const code = u.searchParams.get('code')
    if (!code) {
      reject(new Error(u.searchParams.get('error_description') ?? 'No diste permiso.'))
      return page('No se conectó. Puedes cerrar esta pestaña.')
    }
    resolve(code)
    return page('Listo: Lock In quedó conectado. Puedes cerrar esta pestaña y volver a la terminal.')
  })

  say('Abre esta dirección para conectar Lock In (se abrirá sola si se puede):')
  say(authorize.toString())
  openBrowser(authorize.toString())

  try {
    const code = await promise
    const s = await tokenRequest({ url, key, client_id }, {
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT,
      code_verifier: verifier,
    })
    await save(s)
    say('✓ Conectado. Elige o cambia el nivel en Lock In › Ajustes › Conexiones.')
  } finally {
    await server.shutdown()
  }
}

// ── Servir por stdio ────────────────────────────────────────────────────────

async function serve() {
  let s = await load()
  if (!s?.refresh_token) {
    say('Lock In no está conectado en este PC. Corre primero: deno task --cwd mcp-local login')
    Deno.exit(1)
  }
  let refreshing: Promise<Session> | null = null

  /** El token vigente; lo renueva un minuto antes de que venza. */
  const accessToken = async () => {
    if (s && s.access_token && (s.expires_at ?? 0) - 60_000 > Date.now()) return s.access_token
    refreshing ??= tokenRequest(s as Session, { grant_type: 'refresh_token', refresh_token: s?.refresh_token ?? '' })
      .then(async (n) => {
        await save(n)
        return n
      })
      .finally(() => {
        refreshing = null
      })
    s = await refreshing
    return s.access_token ?? ''
  }

  const db = createClient<Database>(s.url, s.key, { accessToken })
  await buildServer(db).connect(new StdioServerTransport())
}

const command = Deno.args[0] ?? 'serve'
try {
  if (command === 'login') await login()
  else if (command === 'logout') {
    await Deno.remove(FILE).catch(() => {})
    say('Sesión borrada de este PC. Para quitarle el acceso del todo, usa Lock In › Ajustes › Conexiones.')
  } else if (command === 'serve') await serve()
  else {
    say('Comandos: login, serve, logout')
    Deno.exit(2)
  }
} catch (e) {
  say(`✗ ${e instanceof Error ? e.message : String(e)}`)
  Deno.exit(1)
}
