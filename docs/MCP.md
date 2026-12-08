# Servidor MCP de Lock In (D39)

Que cada persona conecte **su propia IA** (Claude, ChatGPT o cualquier cliente
MCP) a **su** Lock In, para preguntarle «¿cuánto me queda en Vida diaria?» o
decirle «anota 4.500 de almuerzo». Lock In no llama a ningún modelo: solo abre
una puerta, con la cuenta y los permisos de la persona.

Estado: **diseño listo y pantalla de permiso hecha** (8-dic-2026). Basado en las guías oficiales de Supabase:
[MCP Authentication](https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication),
[Deploy MCP servers](https://supabase.com/docs/guides/ai-tools/byo-mcp) y
[OAuth 2.1 Server](https://supabase.com/docs/guides/auth/oauth-server).

## Cómo funciona

```
IA de la persona ──(1) pide herramientas──► Edge Function «mcp»
        │                                        │ sin token: 401 + dónde autorizarse
        │◄───────────────────────────────────────┘
        │──(2) OAuth 2.1 con PKCE──► Supabase Auth (/auth/v1/oauth/authorize)
        │                                  │ redirige a la app
        │                                  ▼
        │                   lock-in…/oauth/consent?authorization_id=…
        │                   «¿Dejar que Claude use tu Lock In?»  [Permitir] [No]
        │◄──(3) código → token de acceso (un JWT de la persona)──
        │──(4) herramientas con el token──► Edge Function «mcp»
                                                 │ consulta con ESE token
                                                 ▼
                                           Postgres + RLS
```

- **El token es de la persona.** Es un JWT normal de Supabase (`sub` = la
  persona, `role = authenticated`) con un `client_id` extra. Por eso la
  función consulta con él y **RLS, las FK compuestas (D31) y los topes por
  cuenta (migración 8) se aplican igual que en la app**. La función nunca usa
  `service_role`.
- **La pantalla de permiso la pone Lock In**, no Supabase: una ruta de la app
  (`/oauth/consent`) que muestra quién pide entrar y llama a
  `supabase.auth.oauth.approveAuthorization()` o `denyAuthorization()`.
- **Registro dinámico de clientes**: cualquier cliente MCP se registra solo,
  sin que el autor dé de alta cada uno. Lo que protege es que **nada entra sin
  que la persona apruebe** en la pantalla de permiso.

## Las piezas

| Pieza | Dónde | Qué hace |
|---|---|---|
| Edge Function `mcp` | `supabase/functions/mcp/index.ts` | `@modelcontextprotocol/server` + `@supabase/server`: `withOAuthProtectedResource()` publica los metadatos (RFC 9728) y responde 401 con `WWW-Authenticate`; `withSupabase({ auth: 'user' })` verifica el token contra el JWKS y entrega un cliente con la sesión de la persona. Se despliega con `--no-verify-jwt` porque la verificación la hace ella (el gateway rechazaría el primer pedido, que va sin token) |
| Reglas de las herramientas | `supabase/functions/mcp/` | Lo que hoy vive en `src/core/` (saldos, reparto, Hoy) se importa desde ahí: `core/` es TypeScript puro y Deno lo lee igual. Así la IA y la app calculan lo mismo |
| Pantalla de permiso | `src/features/oauth/ConsentPage.tsx` | Ruta `/oauth/consent`, fuera de la cáscara. Sin sesión, pide entrar con Google y vuelve a la misma URL |
| Conexiones | Ajustes › Conexiones | Lista las IA con permiso (`getUserGrants()`) y las revoca (`revokeGrant()`), que borra sus refresh tokens |

## Las herramientas de la v1

Solo **leer y crear**, igual que lo anotado sin señal (D24). Editar, borrar
y repartir un ingreso quedan fuera de la v1: una IA que se equivoca creando
algo se arregla con un toque en la app; una que borra, no.

| Herramienta | Tipo | Qué devuelve o hace |
|---|---|---|
| `resumen_de_hoy` | Leer | Lo mismo que la pantalla Hoy: bloques del día, tareas que vencen, si toca entrenar y lo disponible |
| `sobres` | Leer | Cada sobre activo con su disponible, su tope y su meta (`core/money/balance.ts`) |
| `movimientos` | Leer | Movimientos entre dos fechas, opcionalmente de un sobre |
| `tareas_pendientes` | Leer | Pendientes por día de vencimiento, con categoría |
| `horario_del_dia` | Leer | Los bloques de un día (`core/schedule/day.ts`) |
| `progreso_gimnasio` | Leer | Sesiones recientes y récords por ejercicio |
| `anotar_gasto` | Crear | Monto, sobre (por nombre, como en el CSV), nota y fecha opcional |
| `crear_tarea` | Crear | Título, vence, categoría y prioridad |
| `anotar_sesion` | Crear | Una sesión con sus series, con los ejercicios por nombre |

Los nombres y formatos son los del CSV ([`FORMATO_CSV.md`](FORMATO_CSV.md)):
sobres y ejercicios por nombre, montos sin miles, fechas con desfase.

**El límite es de la herramienta, no del token.** Con el token, una IA podría
hablarle directo a la API de Supabase y editar o borrar como en la app: son
sus propios datos y RLS sigue mandando. Si hiciera falta cerrar eso, las
políticas pueden pedir `(auth.jwt() ->> 'client_id') is null` en update y
delete (una migración); por ahora no se hace.

## Lo que hay que configurar (una vez, en el panel)

1. **Llaves de firma asimétricas** (*Settings › JWT signing keys*): «Migrate
   JWT secret» y después rotar a la llave nueva. `withSupabase` rechaza los
   tokens HS256. No cierra la sesión de nadie: los tokens viejos siguen valiendo
   hasta que vencen. **No revocar la llave vieja** (eso exige apagar las
   claves heredadas `anon`/`service_role`, y la app usa las nuevas
   `sb_publishable_…`, pero conviene hacerlo en otro momento y con calma).
2. **Servidor OAuth** (*Authentication › OAuth Server*): prenderlo, ruta de
   autorización `/oauth/consent` y registro dinámico prendido.
3. El *Site URL* ya es el dominio de Vercel (28-oct): ahí vive la pantalla de
   permiso.

No se usa `supabase config push`: subiría un `config.toml` local que el repo no
tiene y pisaría la configuración del panel.

## Pasos

| Paso | Qué | Estado |
|---|---|---|
| M0 | Este diseño + D39 | ✅ 8-dic |
| M1 | Configuración del panel (llaves y servidor OAuth) | ⬜ la hace el autor |
| M2 | Pantalla de permiso `/oauth/consent` + volver a ella tras el login (`lib/after-login.ts`) | ✅ 8-dic, con pruebas; se ve de verdad recién con M1 y M3 |
| M3 | Edge Function `mcp` con una herramienta (`sobres`) y desplegarla con `supabase functions deploy mcp --no-verify-jwt --use-api` (se empaqueta en Supabase, sin Docker). Probar: sin token responde 401; con `claude mcp add --transport http lock-in <url>` la IA ve los sobres | ⬜ |
| M4 | El resto de las herramientas, con pruebas de sus reglas | ⬜ |
| M5 | Ajustes › Conexiones (ver y revocar) | ⬜ |
| M6 | Política de privacidad que nombre el MCP (con la F11) | ⬜ |

## Límites conocidos

- El servidor OAuth de Supabase está en **beta**. Está incluido en el plan Free;
  las IA conectadas cuentan como usuarios activos (MAU) de la misma persona.
- Las Edge Functions no guardan estado entre pedidos: no hay *sampling* (que
  el servidor le pida algo a la IA). Lock In no lo necesita.
- Sin dominio propio la URL es `https://<proyecto>.supabase.co/functions/v1/mcp`.
  Con dominio propio (plan pago) hay que fijar el emisor con el secreto
  `MCP_AUTH_ISSUER`.
- La CLI pide 2.117 o más nueva para lo de MCP en local; la instalada es la
  2.102. Para desplegar con `--use-api` alcanza la actual.
