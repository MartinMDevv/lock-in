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
| Conexiones | Ajustes › Conexiones | Lista las IA con permiso (`listGrants()`) y las revoca (`revokeGrant()`), que borra sus refresh tokens |

## Los tres niveles

Cada persona elige, para cada IA, qué puede hacer. Se elige en la pantalla de
permiso (parte en *Solo leer*) y se cambia en **Ajustes › Conexiones**.

| Nivel | `mcp_grants.level` | Puede |
|---|---|---|
| Solo leer | `read` | Leer todo lo suyo |
| Leer y anotar | `write` | Además crear filas |
| Control total | `full` | Además editar y borrar, como en la app |

**Lo hace cumplir la base** (migración 12), porque con el token la IA podría
hablarle directo a la API y saltarse la función:

- `public.mcp_allows(acción)`: con una sesión normal de la app (el JWT no trae
  `client_id`) siempre es verdadero; con el token de una IA, mira su nivel en
  `mcp_grants`. Sin fila, solo lee.
- Cada una de las 15 tablas gana tres políticas **restrictivas** (insert,
  update, delete) que llaman a `mcp_allows`. Las restrictivas se suman con AND
  a las de siempre: la app no nota nada.
- Una IA nunca cambia niveles (`mcp_allows('admin')` es falso para ella) ni
  borra la cuenta (`delete_my_account` la rechaza). Exportar tampoco se
  delega: no hay herramienta para eso.
- Probado en un Postgres temporal y en `scripts/rls-check.sql` (137 pruebas).

## Las herramientas de la v1

Todas aparecen siempre; si el nivel no alcanza, la base rechaza y la
herramienta lo explica («se cambia en Ajustes › Conexiones»).

| Herramienta | Nivel | Qué hace |
|---|---|---|
| `sobres` | Leer | Cada sobre activo con saldo, gastado del mes, tope, disponible y meta |
| `movimientos` | Leer | Movimientos entre dos días, opcionalmente de un sobre |
| `tareas` | Leer | Pendientes (o también completadas), con categoría y vencimiento |
| `horario_del_dia` | Leer | Los bloques de un día |
| `gimnasio` | Leer | Sesiones recientes con sus series |
| `anotar_gasto` | Anotar | Monto, sobre por nombre, nota y fecha opcional |
| `crear_tarea` | Anotar | Título, vence, hora, categoría, prioridad y notas |
| `anotar_sesion` | Anotar | Una sesión terminada con sus series, ejercicios por nombre |
| `completar_tarea` | Control total | Completar o volver a pendiente |
| `editar_tarea` | Control total | Título, vence, prioridad, notas. Devuelve cómo estaba |
| `editar_movimiento` | Control total | Monto, nota, fecha. Devuelve cómo estaba |

### v1.1 (escrita el 8-dic)

| Herramienta | Nivel | Qué hace |
|---|---|---|
| `registrar_ingreso` | Anotar | Reparte con `core/money/allocate.ts`, igual que la app. `solo_ver` muestra el reparto sin guardar |
| `crear_sobre` | Anotar | Nombre, regla (fijo, porcentaje, resto), valor y tope |
| `crear_bloque_horario` | Anotar | Título, lugar, días, horas y vigencia |
| `editar_sobre` | Control total | Nombre, tope y meta. Devuelve cómo estaba |
| `archivar_sobre` | Control total | Archivar o restaurar; solo con saldo cero (mover el saldo se hace en la app) |
| `borrar_tarea`, `borrar_movimiento`, `borrar_sesion`, `borrar_bloque_horario` | Control total | **En dos pasos:** sin `confirmar` describen lo que borrarían; la IA se lo muestra a la persona y recién con su sí llama con `confirmar: true`. Van marcadas `destructiveHint` para que el cliente también pida permiso. Un ingreso repartido se borra entero |

### v1.2 (9-dic): rutinas y ejercicios

Pedido del autor: armar y cambiar la rutina del gimnasio desde la IA. No pide
migración: las tablas, RLS y los niveles (migración 12) ya cubrían
`exercises`, `routines` y `routine_exercises`.

| Herramienta | Nivel | Qué hace |
|---|---|---|
| `ejercicios` | Leer | El catálogo: nombre, medida (`peso_y_reps`, `reps`, `tiempo`), grupo muscular y equipo |
| `rutinas` | Leer | Cada rutina con sus ejercicios en orden (series, reps o segundos, descanso, calentamiento) y sus días |
| `crear_ejercicio` | Anotar | Nombre, medida, grupo muscular y equipo (`libre`/`maquina`, solo con peso). Si el nombre está archivado, manda a Ajustes › Archivados |
| `crear_rutina` | Anotar | Nombre, ejercicios por nombre con su objetivo y, opcional, días con hora. Sin valores, los de la app al agregar un ejercicio: 3 series, 10 reps o 45 s, el descanso de Ajustes › Gimnasio, 0 calentamientos |
| `editar_rutina` | Control total | Nombre, lista completa de ejercicios (las filas del mismo ejercicio conservan su id, como `useSaveRoutine`) y días (`[]` la saca del Horario). Devuelve cómo estaba |
| `archivar_rutina` | Control total | Archivar o restaurar. Las rutinas no se borran (D30) |
| `anotar_sesion` | Anotar | Gana `rutina` (opcional): sin ella la sesión es libre |

Los días son horarios del bloque «Gimnasio» que apuntan a la rutina (D22), con
la misma lógica que `useSetRoutineDays`: si el bloque no existe se crea.

**Fuera a propósito:** transferir entre sobres (es «Transferir general», que
la app tampoco tiene todavía), editar o archivar ejercicios (se hace desde el
selector de la app), Ajustes, exportar y borrar la cuenta.
Un registro de actividad con Deshacer en la app es idea aparte: ocupa espacio
en la base.

Los nombres y formatos son los del CSV ([`FORMATO_CSV.md`](FORMATO_CSV.md)).

**Las reglas son las de la app:** la función importa `src/core` (saldos,
tope, reparto, días) tal cual; por eso los imports de `core/` llevan `.ts`.
`supabase/functions/mcp/deno.json` evita que Deno use el `node_modules` del
repo. Revisar tipos: `deno check --config supabase/functions/mcp/deno.json
supabase/functions/mcp/index.ts`.

## MCP local (en el PC, sin invocaciones)

Para Claude Code, Codex, Cursor o Claude Desktop hay una segunda entrada,
`mcp-local/main.ts`, con **las mismas herramientas** (`supabase/functions/mcp/tools.ts`).
Corre en el PC de la persona, se conecta por stdio y le habla directo a la
base con su token: no pasa por la Edge Function y no gasta invocaciones.

- `login` (una vez): se registra solo como app de OAuth («Lock In local»),
  abre el navegador en la pantalla de permiso y guarda la sesión en
  `~/.config/lock-in-mcp/session.json` (solo legible por la persona). La
  vuelta llega a `http://127.0.0.1:8976/callback`.
- `serve`: lo que corre la IA. Renueva el token solo.
- RLS y el nivel funcionan igual: el token es de OAuth y trae su `client_id`.
  Se quita el acceso en Ajustes › Conexiones o con `logout`.

```sh
cd mcp-local && deno task login                       # una vez
claude mcp add lock-in -- deno task --cwd <ruta del repo>/mcp-local serve
```

Por ahora se corre desde el repo. Para que lo use cualquiera, falta
publicarlo como paquete (`npx`), con la dirección del proyecto incluida.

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
| M1 | Configuración del panel (llaves y servidor OAuth) | ✅ 9-dic, la hizo el autor (llaves ES256 rotadas) |
| M2 | Pantalla de permiso `/oauth/consent` + volver a ella tras el login (`lib/after-login.ts`) | ✅ 8-dic, con pruebas; se ve de verdad recién con M1 y M3 |
| M3 | Edge Function `mcp` (escrita el 8-dic, tipos revisados con Deno) y desplegarla con `supabase functions deploy mcp --no-verify-jwt --use-api` (se empaqueta en Supabase, sin Docker). Probar: sin token responde 401; con `claude mcp add --transport http lock-in <url>` la IA ve los sobres | ⏸️ en pausa a propósito: el autor usa el MCP local. Se despliega cuando otra persona lo necesite |
| M4 | El resto de las herramientas (v1, v1.1 y v1.2: 26 en total) | ✅ 9-dic: probadas de verdad con el MCP local (leer, crear y borrar en 2 pasos) |
| M5 | Ajustes › Conexiones (nivel por IA y quitar acceso) + migración 12 | ✅ 8-dic, en producción |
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
