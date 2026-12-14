# Google Calendar en las dos direcciones

> **Estado:** diseño del 8-dic-2026 (D38). 9-dic: la lógica pura de la
> sección 6 está escrita y probada en `src/core/calendar/calendar.ts`. Falta
> todo lo que toca Google o la base: C0 (lo hace el autor) y la migración.

Lock In y Google Calendar se sincronizan **en los dos sentidos**:

- **Lock In → Google:** el Horario (y, si la persona quiere, las tareas con
  fecha) aparece en un calendario «Lock In» dentro de su Google. Así se ve
  desde cualquier app de calendario y llegan los avisos de Google gratis.
- **Google → Lock In:** los eventos de su calendario personal aparecen en
  **Hoy** y en **Horario**, junto a sus bloques. Y si mueve en Google una
  clase del calendario «Lock In», el cambio vuelve a Lock In.

---

## 1. Lo que hay que saber antes

**Iniciar sesión con Google no da acceso al calendario.** El login (D32) pide
solo nombre y correo. El calendario es un **permiso aparte**, que se pide
después y solo a quien lo quiera.

| Tema | Qué significa |
|---|---|
| **Permiso aparte** | Botón «Conectar Google Calendar» en Ajustes. No se mete en el login: quien no lo usa no ve una pantalla de Google pidiendo su calendario |
| **El token vence** | Google entrega un token que dura ~1 hora. Supabase lo da solo al iniciar sesión y **no lo renueva**. Para que la conexión no se caiga, se guarda el *refresh token* en el servidor y se renueva allá |
| **Hay servidor** | La primera pieza de Lock In que necesita un secreto propio: el *client secret* de Google vive en una **Edge Function** de Supabase, nunca en el navegador ni en el repo |
| **Verificación de Google** | Los permisos del calendario son *sensibles* (no *restringidos*). En modo Prueba funciona para el autor y hasta 100 personas de una lista, pero **el permiso vence cada 7 días** y hay que volver a conectar. Para abrirlo a todos, Google revisa la app: gratis, pide **política de privacidad** (ya pendiente por D32), un video corto mostrando para qué se usa cada permiso, y cumplir su política de *Limited Use* |
| **Apps (D34)** | Google bloquea su pantalla de permisos dentro de un WebView, igual que el login. En Tauri y Capacitor la conexión se abre en el navegador del sistema |

---

## 2. Cómo se conecta

```
Ajustes › Google Calendar › «Conectar»
   │
   ▼  Google Identity Services, «code client» (en el navegador)
Pantalla de Google: «Lock In quiere ver y editar tus eventos»
   │
   ▼  código de autorización (de un solo uso)
Edge Function `calendar-connect`
   ├─ canjea el código por access + refresh token (con el client secret)
   ├─ guarda el refresh token en **Supabase Vault** (cifrado)
   ├─ crea el calendario secundario «Lock In» en su Google
   └─ deja una fila en `calendar_connections`
```

**Permisos que se piden** (lo mínimo para las dos direcciones):

| Permiso | Para qué |
|---|---|
| `calendar.app.created` | Crear el calendario «Lock In» y escribir **solo en él**. Lock In nunca puede tocar los eventos personales |
| `calendar.events.readonly` | Leer los eventos de los demás calendarios para mostrarlos en Hoy y Horario |

> La alternativa `calendar.events` (leer y escribir en todo) se descarta: daría
> permiso para borrar eventos personales, y un error de sincronía sería un
> desastre en el calendario de otra persona.

**Desconectar** (Ajustes): revoca el token en Google, borra el secreto del
Vault y la fila de conexión, y pregunta si borrar también el calendario
«Lock In» de Google (por defecto: sí).

---

## 3. Lock In → Google: qué se escribe y cómo

Todo va al calendario **«Lock In»**, nunca al principal.

| En Lock In | En Google |
|---|---|
| `schedule_blocks` + cada `schedule_slots` | Un evento **repetido cada semana** (`RRULE:FREQ=WEEKLY;BYDAY=…`), con `UNTIL` = `valid_until` del bloque. Título, sala (`location`) y color del bloque (la clave de la paleta se traduce al color de Google más parecido) |
| Slot con rutina (D22) | Igual, con el nombre de la rutina en la descripción |
| `tasks` con `due_on` (**opcional**, interruptor) | Evento de día completo, o con hora si tiene `due_time`. Al completarla se borra del calendario |
| Bloque archivado o fuera de `valid_until` | Se corta la repetición (no se borra el pasado) |

La zona horaria del evento es `profiles.timezone`.

**Cuándo se escribe — una cola en la base, no en el navegador.**
Un *trigger* en `schedule_blocks`, `schedule_slots` y `tasks` deja una fila en
`calendar_pending` cada vez que algo cambia. La Edge Function `calendar-sync`
la vacía:

- al guardar algo en la app (la app la llama, sin esperar la respuesta), y
- cada 10 minutos con `pg_cron`, por si la llamada se perdió.

Por qué en la base: con la cola sin señal (D36), un gasto o una tarea llega a
la base **cuando vuelve la señal**, no cuando se anotó. Si la sincronía la
disparara el navegador, lo anotado sin señal nunca llegaría a Google. Con el
trigger llega siempre, venga de donde venga.

---

## 4. Google → Lock In: qué se lee

**a) Eventos personales (los otros calendarios)** — solo lectura.

- Se muestran en Hoy y Horario con un borde y un ícono de Google, sin colores
  de la paleta, para que se distingan de los bloques propios.
- **No se guardan en la base.** La app los pide a la Edge Function
  (`calendar-events?desde&hasta`), que responde con lo justo (título, inicio,
  fin, lugar). TanStack Query los guarda en caché y la caché persistida de la
  F5 los deja ver sin señal. Esto respeta «nada acumulado se guarda» y deja
  fuera de la base datos que no son de Lock In.
- En Ajustes se eligen qué calendarios mostrar (por defecto: el principal).
- Un evento de Google se puede **convertir en tarea** con un toque (eso sí
  crea una fila en `tasks`, que es de Lock In).

**b) Cambios en el calendario «Lock In»** — vuelven a Lock In.

`calendar-sync` pide a Google solo lo que cambió desde la última vez (*sync
token* de `events.list`) y aplica estas reglas:

| Qué hizo la persona en Google | Qué pasa en Lock In |
|---|---|
| Cambió título, sala u hora **de toda la serie** | Se actualiza el bloque y su slot |
| Movió **una sola** clase (excepción de la serie) | Queda solo en Google. El Horario de Lock In es semanal y no tiene excepciones por día; Hoy sí la muestra movida, porque lee de Google |
| Borró la serie | **No se borra nada** en Lock In. El bloque queda marcado «se borró en Google» con dos botones: «Volver a ponerlo» o «Archivar» (D30: lo que tiene historia se archiva, no se borra por un toque en otra app) |
| Creó un evento nuevo en el calendario «Lock In» | Se trata como evento personal (solo lectura). No se inventan bloques desde Google |

**Conflicto** (cambió en los dos lados entre dos sincronías): **gana el último
cambio**, comparando `updated_at` de Lock In con `updated` de Google. El que
pierde no se pierde en silencio: queda un aviso «Este bloque tenía otro
cambio en Google» con lo que decía.

**Cuándo se lee:** al abrir la app y al volver a la pestaña (lo mismo que
falta en la F5), y con el mismo `pg_cron`. Los avisos instantáneos de Google
(*push* con `events.watch`) quedan para después: los canales vencen cada
semana y hay que renovarlos; se evalúan solo si la espera molesta en el uso.

---

## 5. Lo que cambia en la base (una migración)

Siguiendo las reglas de [`MODELO_DATOS.md`](MODELO_DATOS.md): RLS en la misma
migración, dueño en cada fila, topes por cuenta.

| Tabla | Columnas clave | Acceso |
|---|---|---|
| `calendar_connections` | `user_id` (única), `google_email`, `lockin_calendar_id`, `read_calendar_ids text[]`, `sync_tasks bool`, `vault_secret_id`, `sync_token`, `last_synced_at`, `status` (`ok` · `reconectar` · `error`) | La persona **lee** su fila menos `vault_secret_id` y `sync_token` (vista sin esas columnas). Escribe solo la Edge Function |
| `calendar_links` | `user_id`, `entity` (`slot` · `task`), `entity_id`, `google_event_id`, `google_etag`, `synced_at`, `state` (`ok` · `borrado_en_google` · `conflicto`) | Lectura propia; escribe la Edge Function |
| `calendar_pending` | `user_id`, `entity`, `entity_id`, `op` (`upsert` · `delete`), `created_at` | Solo el trigger y la Edge Function. La persona no la ve |

El refresh token va en **Vault**, no en una columna: si alguien leyera la
tabla por un error de RLS, no se llevaría acceso a calendarios ajenos.

---

## 6. La lógica pura, en `core/calendar/` (con pruebas)

Siguiendo la regla de `core/` puro (sin React ni Supabase), y la usan la app
y la Edge Function (Deno importa el mismo TypeScript):

- `slotToEvent(block, slot, timezone)` → cuerpo del evento con su `RRULE`.
- `taskToEvent(task, timezone)`.
- `eventToSlotChange(event, link)` → qué cambiar en el bloque, o nada si fue
  una excepción.
- `resolveConflict(lockin, google)` → quién gana y qué aviso queda.
- `paletteToGoogleColor(tag)` → las 10 claves a los 11 colores de Google.
- Casos de borde con pruebas: cambio de horario de verano en Chile, clase que
  cruza la medianoche, `valid_until` vacío, slot de domingo (`weekday = 0`).

---

## 7. Pasos para programarlo (cuando toque)

Cada paso deja algo usable y se puede probar solo.

| Paso | Qué queda | Depende de |
|---|---|---|
| **C0** | Proyecto de Google: activar Calendar API, agregar los 2 permisos a la pantalla de consentimiento, cuenta propia en la lista de prueba. Secretos en Supabase (`GOOGLE_CLIENT_SECRET`) | — |
| **C1** | Migración (3 tablas + trigger + RLS + prueba de RLS) y `core/calendar/` con pruebas. 🚧 9-dic: `core/calendar/` hecho (16 pruebas: horario de verano, domingo, sin `valid_until`, tarea que cruza la medianoche); la migración se escribe con el autor | C0 |
| **C2** | Conectar y desconectar desde Ajustes (`calendar-connect`, Vault, crear el calendario «Lock In») | C1 |
| **C3** | **Leer**: eventos personales en Hoy y Horario (`calendar-events`) | C2 |
| **C4** | **Escribir**: el Horario al calendario «Lock In» (cola + `calendar-sync` + `pg_cron`) | C2 |
| **C5** | **Volver**: cambios de la serie y borrados desde Google, con conflictos y avisos | C4 |
| **C6** | Tareas con fecha (interruptor) y «Convertir en tarea» | C4 |
| **C7** | Política de privacidad con la sección de Calendar, video y envío a verificación de Google | C5, y junto con la F11 |

Al terminar C2, sumar el paso a la bienvenida (diseño del 14-dic): `STEP_IDS` en
`core/welcome/steps.ts`, su hoja en `features/welcome/`, la marca «Pronto» de
`WelcomeArt.tsx` y el botón «Conectar Google Calendar» en «Tu día» vacío.

C3 y C4 no dependen entre sí: se puede empezar por la que más se use.

---

## 8. Por decidir

- ¿Las tareas van al calendario desde el principio (C6) o solo si el uso lo
  pide?
- ¿Cuántos minutos antes avisa Google de una clase? (propuesta: los avisos
  por defecto del calendario «Lock In», que la persona cambia en Google).
- ¿Los eventos personales se ven también en el escritorio, en la vista
  semana de la F8?
