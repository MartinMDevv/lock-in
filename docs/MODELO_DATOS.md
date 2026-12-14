# Modelo de datos

Postgres, sobre Supabase. **16 tablas** repartidas en cinco áreas, más las
importaciones y `mcp_grants` (el nivel de cada IA conectada, ver
[`MCP.md`](MCP.md)). Es la **fuente de verdad del esquema**: lo que no está aquí no
existe, y una migración nueva se escribe primero en este documento.

> **Estado (10-oct-2026):** solo `profiles` está aplicada. El resto es el
> esquema definitivo, revisado contra el diseño y con las decisiones D24–D30
> tomadas. Se aplica en la fase F1 ([`HOJA_DE_RUTA.md`](HOJA_DE_RUTA.md)),
> en el orden de [las migraciones](#las-migraciones-en-orden).

## El mapa

```mermaid
erDiagram
    profiles ||--o{ envelopes : ""
    profiles ||--o{ imports : ""
    envelopes ||--o{ movements : "from / to"
    envelopes ||--o{ envelopes : "group / sweep"
    envelopes ||--o{ period_closures : ""
    schedule_blocks ||--o{ schedule_slots : ""
    routines ||--o{ schedule_slots : "D22"
    schedule_blocks ||--o{ tasks : ""
    task_categories ||--o{ tasks : ""
    routines ||--o{ routine_exercises : ""
    exercises ||--o{ routine_exercises : ""
    routines ||--o{ workouts : ""
    workouts ||--o{ workout_sets : ""
    exercises ||--o{ workout_sets : ""
    imports ||--o{ movements : "import_id"
    imports ||--o{ tasks : "import_id"
    imports ||--o{ schedule_blocks : "import_id"
    imports ||--o{ routines : "import_id"
    imports ||--o{ workouts : "import_id"
```

*(Todas las tablas cuelgan también de `profiles` por `user_id`; se omite en el
dibujo para que se lea.)*

---

## Reglas transversales

Se aplican **sin excepción** a toda tabla, incluidas las que se agreguen después.

### 1. Toda fila tiene dueño

```sql
user_id uuid not null references auth.users(id) on delete cascade
```

Y RLS se activa **en la misma migración que crea la tabla**, nunca después:

```sql
alter table public.<tabla> enable row level security;

create policy "<tabla>_select" on public.<tabla>
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "<tabla>_insert" on public.<tabla>
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "<tabla>_update" on public.<tabla>
  for update to authenticated using ((select auth.uid()) = user_id)
                              with check ((select auth.uid()) = user_id);
create policy "<tabla>_delete" on public.<tabla>
  for delete to authenticated using ((select auth.uid()) = user_id);
```

Dos detalles de esa plantilla, los dos a propósito (D19):

- **`(select auth.uid())`** y no `auth.uid()` a secas: envuelta en un select,
  Postgres la evalúa una vez por consulta en lugar de una vez por fila.
- **`to authenticated`** y no el `to public` que se pone por defecto: `anon`
  no tiene nada que buscar en ninguna tabla de este proyecto.

Sin esto la aplicación no se puede publicar: la clave anónima es pública por
diseño y lo único que separa los datos de una persona de los de otra es RLS.

### 2. La plata es entera, nunca decimal

Todos los montos se guardan como `bigint` en la **unidad mínima** de la moneda:
centavos para USD o EUR, pesos para CLP.

`0.1 + 0.2 !== 0.3` en coma flotante. En un registro de gastos ese error se
acumula hasta que el saldo mostrado y la suma real dejan de coincidir. La
moneda y su cantidad de decimales viven en `profiles`, y la conversión a texto
legible ocurre únicamente al momento de mostrar.

Por el mismo motivo el peso levantado en el gimnasio se guarda en **gramos**
(`82.5 kg → 82500`) y los porcentajes en **puntos base** (`10% → 1000`).

### 3. Nada acumulado se guarda: se calcula

No existen columnas `balance`, `streak` ni `spent_this_month`.

Un contador guardado se desincroniza en cuanto alguien edita un movimiento
viejo, o en cuanto dos pestañas escriben a la vez. Una consulta sobre los
hechos no puede mentir. El saldo de un sobre es una resta; la racha son fechas
distintas; el consumo del tope es una suma con filtro de fecha.

### 4. Las fechas distinguen "día" de "instante"

- `date` para lo que es un día del calendario (una tarea vence *el martes*).
- `timestamptz` para lo que ocurre en un instante (un gasto a las 13:42).
- La **zona horaria vive en `profiles`**, no se asume la del servidor.

Sin esto, a las 21:00 en Chile el servidor en UTC ya cree que es mañana, y un
gasto de la noche del 31 cae en el mes siguiente.

### 5. Borrado: lo que tiene historia se archiva (D30)

**Nada de lo anotado se pierde.** Todo queda con su fecha, y las vistas por mes
son filtros sobre eso. Sobres, ejercicios y rutinas están referenciados por
movimientos, series y sesiones pasadas: se archivan (`archived_at`) y la
interfaz no les ofrece «Borrar». Una tarea suelta o un gasto mal anotado sí se
borran de verdad.

| Referencia | Al borrar el padre | Por qué |
|---|---|---|
| `movements → envelopes` | **no action** | Un sobre con historia se archiva, no se borra |
| `workout_sets → exercises` | **no action** | Igual: el ejercicio se archiva |
| `workout_sets → workouts` | cascade | Borrar una sesión borra sus series |
| `schedule_slots → schedule_blocks` | cascade | Los horarios no existen sin su materia |
| `schedule_slots → routines` | set null | Si se borra la rutina, el horario queda como bloque normal |
| `tasks → task_categories` / `schedule_blocks` | set null | La tarea sobrevive sin categoría |
| `routine_exercises → routines` | cascade | |
| `workouts → routines` | set null | La sesión queda como «libre» |
| `* → imports` | cascade | Deshacer una importación (ver [Importaciones](#importaciones)) |
| `* → auth.users` | cascade | Borrar la cuenta borra todo. Pide doble confirmación (D30) |

> ⚠️ **`no action` y no `restrict`.** Los dos impiden borrar un sobre que tiene
> movimientos, pero `restrict` revisa **en el instante** y `no action` **al
> final de la operación**. Al borrar la cuenta, la cascada puede llegar al sobre
> antes que a sus movimientos: con `restrict` eso da error y «Borrar mi cuenta»
> falla; con `no action`, al final ya no queda nada huérfano y pasa.

### 6. Columnas comunes

```sql
id         uuid primary key default gen_random_uuid()
user_id    uuid not null references auth.users(id) on delete cascade
created_at timestamptz not null default now()
updated_at timestamptz not null default now()   -- por trigger
```

El `id` tiene valor por defecto, pero **el cliente lo puede mandar** (D23,
D24). Así una creación que se reintenta sin conexión nunca se inserta dos
veces: la segunda choca con la primera.

### 7. Los colores son una de las 10 claves de la paleta

```sql
create domain public.tag_color as text
  check (value in ('azul','cian','verde','lima','ambar',
                   'naranja','rojo','rosa','violeta','gris'));
```

Son exactamente los 10 `--color-tag-*` de los tokens del diseño. Se guarda el
**nombre** y no un hex porque el tema claro y el oscuro pintan el mismo nombre
con distinto tono, para que siempre se lea. Si cambia un tono, se cambia solo en
la paleta.

### 8. Las referencias no cruzan de una cuenta a otra (D31)

RLS decide qué filas se **ven**, pero una llave foránea simple solo comprueba
que el id exista, no de quién es. Por eso toda referencia entre tablas de
usuario es **compuesta**, y la tabla apuntada lleva `unique (user_id, id)`:

```sql
constraint movements_envelope_from_fkey
  foreign key (user_id, envelope_from)
  references public.envelopes (user_id, id) on delete no action
```

Con `set null` hay que nombrar la columna, o Postgres también pondría en null
el `user_id`: `on delete set null (category_id)`.

### 9. Cada cuenta tiene un tope de filas por tabla

Con el registro abierto (D32), los 500 MB del plan Free son de todos: si una
cuenta los llena, Supabase responde 402 a todas las llamadas. Por eso cada
tabla de usuario lleva un trigger `<tabla>_row_cap` que, después de cada
insert, cuenta las filas de esa cuenta y deshace la sentencia entera si se
pasó del tope. El error lleva el código **`LKCAP`** y en `details` el JSON
`{"table", "cap"}`; la app lo traduce con `src/lib/row-cap.ts`.

| Tope | Tablas | Un usuario intenso lo alcanza en |
|---:|---|---|
| 20.000 | `movements`, `tasks`, `workout_sets` | 3,6 años (15 tareas al día) a 11 años (5 gastos al día) |
| 5.000 | `workouts`, `body_measurements`, `period_closures` | décadas |
| 2.000 | `schedule_slots`, `routine_exercises` | décadas |
| 500 | `schedule_blocks`, `imports` | décadas (un semestre son 10–15 bloques) |
| 200 | `envelopes`, `task_categories`, `exercises`, `routines` | nunca, en uso normal |

Medido en un Postgres de prueba: una tarea pesa unos 190 bytes con sus
índices, así que una cuenta en todos los topes ocupa unos 15 MB. Cambiar un
tope es una migración que recrea su trigger con el número nuevo; la app no se
toca, porque el número viaja en el error.

---

## Perfil

### `profiles`
Extiende `auth.users` con las preferencias que hacen genérica a la aplicación.

| Columna | Tipo | Para qué |
|---|---|---|
| `id` | uuid PK → `auth.users` | Es el usuario |
| `display_name` | text (≤ 60) | Nombre visible. Parte con el nombre de la cuenta de Google (`full_name`, o si no `name`) y se cambia en Ajustes. Viene de afuera, así que el largo se limita en la base |
| `currency` | text (`'CLP'`) | Código ISO 4217 |
| `currency_decimals` | smallint (`0`) | CLP usa 0, USD usa 2 |
| `timezone` | text (`'America/Santiago'`) | Define qué es "hoy" y cuándo cierra el mes |
| `weight_unit` | text (`'kg'` \| `'lb'`) | Solo afecta cómo se muestra; se guarda en gramos |
| `week_starts_on` | smallint (`1`) | 1 = lunes. Cambia la vista semana |
| `theme` | text `'system'` \| `'dark'` \| `'light'` | Ajustes. En la base, para que el teléfono y el computador muestren lo mismo |
| `onboarded_at` | timestamptz | Cuándo la cuenta abrió la app por primera vez. Si es null, la app toma la zona horaria del dispositivo y lo marca (los presets se ofrecen dentro de cada área, cuando está vacía) |
| `gym_*` (11 columnas) | migración 10 | Ajustes › Gimnasio, cada uno con su check: descanso por defecto (`gym_rest_seconds`, 15–600), si arranca solo, aviso (`vibrate`/`sound`/`both`/`none`), aviso 10 s antes, pantalla encendida, precargar con (`last`/`target`), mostrar calentamiento y RPE, salto del peso (`gym_weight_step` en **centésimas de la unidad**: 100, 125, 250 o 500), peso de la barra (`gym_bar_grams`) y si ofrece guardar la sesión libre como rutina |
| `gym_welcome_seen_at`, `gym_checklist_hidden_at` | timestamptz | La primera vez en Gimnasio: bienvenida vista y pendientes escondidos con «Ahora no». Lo que se completó (rutina, primera sesión, peso) se calcula de los datos |
| `onboarding_seen_at`, `onboarding_hidden_at`, `onboarding_dismissed_at` | timestamptz | migración 13. La bienvenida: vista (null = mostrarla), primeros pasos escondidos con «Ahora no» y quitados con «No mostrar más». Qué pasos están hechos se calcula de los datos. No es lo mismo que `onboarded_at`, que lo marca la app sola |
| `tips_seen` | text[] (`{}`) | migración 13. Consejos ya mostrados. Lista cerrada por un check: hoy solo `fab` |

---

## Área: Plata

### `envelopes` — los sobres

El sobre es un frasco con plata. Tres perillas lo describen por completo, y son
las que permiten que la misma app sirva para "ahorro agresivo", para "50/30/20"
o para cualquier cosa que alguien invente.

| Columna | Tipo | Para qué |
|---|---|---|
| `name` | text | "Cuentas fijas", "Vida diaria" |
| `fill_rule` | enum `fixed` \| `percent` \| `residual` | **Perilla 1:** cómo se llena cuando entra plata |
| `fill_value` | bigint | `fixed`: unidad mínima · `percent`: puntos base sobre lo que dejan los fijos (D20) · `residual`: se ignora |
| `cap_amount` | bigint null | **Perilla 2:** tope de gasto. Null = sin tope |
| `cap_period` | enum `month` \| `none` | Cada cuánto se reinicia el contador del tope |
| `rollover` | boolean | **Perilla 3:** el sobrante ¿se queda o se barre al ahorro? |
| `sweep_to_envelope_id` | uuid null → `envelopes` | A dónde barrer cuando `rollover = false` |
| `sort_order` | int | Define el orden de servicio en el reparto |
| `target_minor` | bigint null | **Meta** (D21). Null = sobre normal; con valor, el sobre es una meta |
| `target_date` | date null | Para cuándo, opcional. Con esto se calcula el ritmo |
| `achieved_at` | timestamptz null | Cuándo se cumplió la meta |
| `group_id` | uuid null → `envelopes` | Agrupa visualmente bajo otro sobre ("Ahorro"). No afecta el reparto |
| `archived_at` | timestamptz null | Borrado suave |

`group_id` tiene una sola profundidad: un sobre que agrupa no puede estar
agrupado a su vez. Se valida en la interfaz; un `check` no puede mirar otra
fila.

### `movements` — todo el dinero, en una sola tabla

Contabilidad de doble entrada simplificada. Un solo lugar donde mirar.

| Columna | Tipo | Para qué |
|---|---|---|
| `kind` | enum `income` \| `expense` \| `transfer` | Qué tipo de movimiento es |
| `envelope_from` | uuid null → `envelopes` | De dónde sale |
| `envelope_to` | uuid null → `envelopes` | A dónde entra |
| `amount_minor` | bigint (> 0) | Siempre positivo: el signo lo da from/to |
| `note` | text null | Opcional. "Almuerzo" |
| `occurred_at` | timestamptz | Cuándo ocurrió de verdad, no cuándo se registró |
| `batch_id` | uuid null | Agrupa el reparto de un mismo ingreso |

| `kind` | `envelope_from` | `envelope_to` | Significa |
|---|---|---|---|
| `income` | null | sobre X | Entró plata al sobre X |
| `expense` | sobre X | null | Salió plata del sobre X |
| `transfer` | sobre X | sobre Y | Se movió entre sobres |

Restricción a nivel de base, para que no exista una fila incoherente:

```sql
check (
  (kind = 'income'   and envelope_from is null and envelope_to   is not null) or
  (kind = 'expense'  and envelope_to   is null and envelope_from is not null) or
  (kind = 'transfer' and envelope_from is not null and envelope_to is not null
                     and envelope_from <> envelope_to)
)
```

**Todo se deriva de aquí:**

```
saldo del sobre X   = Σ(amount donde envelope_to = X) − Σ(amount donde envelope_from = X)
consumo del tope    = Σ(amount donde envelope_from = X y kind='expense'
                        y occurred_at dentro del período, según la zona del perfil)
barrido de sobrante = un movimiento 'transfer' al cerrar el período
avance de una meta  = saldo del sobre (la meta ES el sobre, D21)
```

`batch_id` existe por una razón práctica: cuando entra un ingreso de $200.000 y
se reparte en cuatro sobres, se escriben cuatro filas con el mismo lote. Si el
monto se tipeó mal, se deshace el lote completo de una vez.

**El barrido nunca es automático.** Al abrir la app en un período nuevo, si el
anterior dejó sobrante en un sobre con `rollover = false`, se pregunta antes de
mover nada. Sin tareas programadas y sin sorpresas.

### `period_closures` — el barrido recuerda la respuesta

Una fila por **sobre y mes cerrado** que ya se resolvió. Sin ella, quien dice
«no barrer» recibiría la misma pregunta cada vez que abre la app.

| Columna | Tipo | Para qué |
|---|---|---|
| `envelope_id` | uuid → `envelopes` | El sobre que tenía sobrante |
| `period_start` | date | El primer día del mes que cerró (en la zona del perfil) |
| `action` | `'swept'` \| `'kept'` | Qué decidió la persona |
| `batch_id` | uuid null | Si barrió: el lote de `movements` que lo hizo. Permite deshacer |

`unique (user_id, envelope_id, period_start)`. Al abrir la app en un mes nuevo
se pregunta solo por los sobres sin fila. **No guarda montos**: el sobrante se
sigue calculando (D6).

### Metas: no tienen tabla

Hasta el 06-oct existía una tabla `goals` que apuntaba a un sobre. Se eliminó
(D21): con varias metas sobre un mismo sobre, la app no tenía cómo saber cuánto
del saldo era de cada una. Ahora la meta son las columnas `target_*` del sobre.

---

## Área: Horario

Dos tablas, y la separación es deliberada.

### `schedule_blocks` — la materia
| Columna | Tipo | Para qué |
|---|---|---|
| `title` | text | "Cálculo II" |
| `category` | text null | "clase", "trabajo", "gimnasio" |
| `color` | `tag_color` | Una de las 10 claves de la paleta |
| `location` | text null | Sala, dirección |
| `valid_from` / `valid_until` | date / date null | El semestre. Fuera de rango no aparece |

### `schedule_slots` — cuándo se dicta
| Columna | Tipo | Para qué |
|---|---|---|
| `block_id` | uuid → `schedule_blocks` | A qué materia pertenece |
| `weekday` | smallint (0–6) | 0 = domingo |
| `starts_at` / `ends_at` | time | Hora local |
| `routine_id` | uuid null → `routines` | **Qué rutina toca en este horario** (D22). Null en clases y trabajo |

**Por qué separadas:** una clase se dicta martes *y* jueves. En una sola tabla
serían dos filas repitiendo nombre, color y sala; al renombrar el ramo habría
que editar ambas y tarde o temprano quedarían distintas. Así la materia existe
una vez y sus horarios cuelgan de ella.

---

## Área: Tareas

### `task_categories`
`name`, `color` (`tag_color`), `sort_order`. Existe como tabla —y no como texto libre— porque
la vista "por categoría" necesita colores estables y una lista cerrada.

### `tasks`
| Columna | Tipo | Para qué |
|---|---|---|
| `title` | text | |
| `notes` | text null | |
| `category_id` | uuid null → `task_categories` | |
| `schedule_block_id` | uuid null → `schedule_blocks` | **Ata la tarea a un ramo:** deja ver "las tareas de Cálculo" |
| `due_on` | date null | Día de vencimiento |
| `due_time` | time null | Hora, si importa |
| `priority` | smallint (0–2) | |
| `completed_at` | timestamptz null | Null = pendiente. Sirve de estado y de fecha |

---

## Área: Gimnasio

### `exercises` — catálogo
`name`, `muscle_group`, `is_custom`, `measure`, `equipment`, `archived_at`.
`equipment` (migración 10) es `free_weight` o `machine`, y solo puede ir con
`measure = 'reps_weight'`: «Peso corporal» y «Por tiempo» ya los dice `measure`.
La semilla trae un catálogo genérico; cada persona agrega los suyos.

`measure` dice **cómo se mide** el ejercicio, y con eso qué campos pide la
pantalla de la serie:

| `measure` | Ejemplo | La serie pide |
|---|---|---|
| `'reps_weight'` | Press banca | Repeticiones y peso |
| `'reps'` | Dominadas | Repeticiones; el peso es **opcional** (vacío = peso corporal, con valor = lastre) |
| `'time'` | Plancha | Segundos |

### `routines` y `routine_exercises` — el plan
`routines`: `name` ("Upper A"), `sort_order`, `archived_at`.

Los días y la hora de una rutina **no viven aquí**: viven en el Horario, en los
`schedule_slots` que la apuntan con `routine_id` (D22). Para la persona es
"elijo los días de mi rutina"; por debajo, la app crea esos horarios dentro de
un bloque de gimnasio. Así la hora existe en un solo lugar y el Horario y Hoy
la muestran sin copiarla.

Las rutinas recomendadas (full body, upper/lower, push/pull/legs) son
**plantillas que insertan filas**, igual que los presets de sobres: quien las
usa las edita o las borra. Ninguna rutina vive en el código.
`routine_exercises`: `routine_id`, `exercise_id`, `sort_order`,
`target_sets`, `target_reps`, `target_seconds` (para los de tiempo),
`rest_seconds`, `warmup_sets` (0–4, migración 10). Los calentamientos guardan
solo **cuántos** son: su peso y sus reps se calculan del peso de trabajo
(`core/gym/v2.ts`), así que cambian solos si el peso sube.

El plan de una sesión en curso (orden de hoy, saltados, reemplazos) **no va a
la base**: vive en el teléfono con el id de la cuenta en la llave
(`features/gym/session-plan.ts`) y se borra al cerrar el resumen. Lo que es
historia son las series.

### `workouts` — una sesión
`routine_id` (null = sesión libre), `started_at`, `ended_at`, `notes`.

### `workout_sets` — una serie
| Columna | Tipo | Para qué |
|---|---|---|
| `workout_id` | uuid → `workouts` | |
| `exercise_id` | uuid → `exercises` | |
| `set_index` | smallint | 1ª, 2ª, 3ª serie |
| `reps` | smallint null | |
| `weight_grams` | int null | Entero, por el mismo motivo que la plata. Null = peso corporal |
| `duration_seconds` | int null | Para los ejercicios por tiempo |
| `rpe` | smallint null | Esfuerzo percibido, opcional |
| `is_warmup` | boolean | Las de calentamiento no cuentan para los récords |

### `body_measurements`
`measured_on` (date), `weight_grams`, `notes`.

**Lo que no necesita tabla:**
- *Carga automática de la sesión anterior*: son los últimos `workout_sets` de
  ese ejercicio, ordenados por fecha.
- *Racha*: de los días en que tocaba entrenar (los `schedule_slots` con
  `routine_id`), cuántos tienen un `workout`. Faltar un día que no tocaba no
  la rompe (D22).
- *Récords*: según `measure`: más peso, más repeticiones o más segundos,
  ignorando calentamiento.
- *Historial por mes*: todas las series quedan con su fecha; comparar este mes
  con el pasado es una consulta.

Una serie nunca queda vacía:
`check (reps is not null or duration_seconds is not null)`.

---

## Importaciones

### `imports` — cada importación es un recibo

Importar un CSV no mezcla lo importado con lo anotado a mano: cada fila
importada sabe de qué archivo vino.

| Columna | Tipo | Para qué |
|---|---|---|
| `area` | `import_area`: `'movements'` \| `'tasks'` \| `'schedule'` \| `'routines'` \| `'workouts'` | Qué se importó |
| `file_name` | text | Para reconocerla en Ajustes |
| `row_count` | int | Cuántas filas entraron |
| `format_version` | smallint | Con qué versión del formato CSV. Si una columna cambia, los archivos viejos siguen entrando |

Las tablas importables ganan `import_id uuid null → imports on delete cascade`.
**Borrar una importación borra exactamente lo que trajo**, y nada que la
persona haya registrado a mano.

---

## Índices

Los que importan desde el día uno, porque toda consulta filtra por usuario y
por fecha:

```sql
create index on public.movements (user_id, occurred_at desc);
create index on public.movements (user_id, envelope_from) where envelope_from is not null;
create index on public.movements (user_id, envelope_to)   where envelope_to   is not null;
create index on public.tasks     (user_id, due_on) where completed_at is null;
create index on public.workouts  (user_id, started_at desc);
create index on public.workout_sets (user_id, exercise_id, created_at desc);
```

---

## Las migraciones, en orden

Una por commit (D16), cada una con su RLS, `grant`, índices y trigger de
`updated_at` adentro. Van directo a producción (D27) y afectan las cuentas
de todos (D32): se revisan dos veces antes del push. Las reglas para no perder datos están en
[`CORRER.md`](CORRER.md#4--hacer-una-migración).

| # | Migración | Contiene |
|:---:|---|---|
| ✅ | `crear_profiles` | Aplicada el 06-oct |
| ✅ | `ajustar_profiles` | `theme` + el dominio `tag_color` + el tipo `import_area`. Aplicada el 14-oct |
| ✅ | `crear_imports` | Va antes que las demás porque todas la apuntan. Aplicada el 14-oct |
| ✅ | `crear_plata` | `envelopes`, `movements`, `period_closures`. Aplicada el 14-oct |
| ✅ | `crear_horario` | `schedule_blocks`, `schedule_slots` (sin `routine_id` todavía). Va antes que Tareas porque `tasks.schedule_block_id` la apunta. Aplicada el 14-oct |
| ✅ | `crear_tareas` | `task_categories`, `tasks`. Aplicada el 14-oct |
| ✅ | `crear_gimnasio` | `exercises`, `routines`, `routine_exercises`, `workouts`, `workout_sets`, `body_measurements` + `schedule_slots.routine_id`. Aplicada el 14-oct |
| ✅ | `revocar_execute_funciones` | Quita EXECUTE a la API sobre `handle_new_user` y `rls_auto_enable`, y hace que las funciones futuras nazcan sin él (mínimo privilegio, D32). Aplicada el 28-oct
| ✅ | `topes_por_cuenta` | La función `enforce_row_cap()` y un trigger por tabla con su tope (regla 9). Aplicada el 28-oct
| ✅ | `nombre_desde_google` | `handle_new_user` lee `display_name`, `full_name` o `name`, en ese orden, y rellena el nombre de las cuentas que lo tenían vacío sin tocar el que alguien escribió en Ajustes. Probada el 03-nov en un Postgres temporal y aplicada el mismo día
| ✅ | `gimnasio_v2` | `routine_exercises.warmup_sets`, `exercises.equipment` y los ajustes `gym_*` de `profiles`. Solo columnas con default: ninguna tabla nueva, RLS y grants no cambian. Probada el 26-nov en un Postgres temporal (las 10 en orden) y aplicada el mismo día; `db:types` confirmó los tipos
| ✅ | `borrar_mi_cuenta` | La función `delete_my_account()` (security definer, solo `authenticated`): borra de `auth.users` a quien la llama y la cascada se lleva el resto (regla 5). Ninguna tabla cambia. Probada el 08-dic en un Postgres temporal (las 11 en orden, dos cuentas: la otra queda intacta) y aplicada el mismo día
| ✅ | `mcp_niveles` | Tabla `mcp_grants` (nivel `read`/`write`/`full` por IA, tope 50, RLS de siempre) y `mcp_allows(acción)`. Cada tabla gana tres políticas **restrictivas** (insert, update, delete) que solo pesan con un token que trae `client_id`; la app no cambia. Una IA no toca `mcp_grants` ni borra la cuenta (`delete_my_account` la rechaza). Probada el 08-dic en un Postgres temporal y en `rls-check.sql` (137 pruebas); aplicada el mismo día |
| ⬜ | `bienvenida` | `onboarding_*` y `tips_seen` en `profiles`. Solo columnas; las cuentas que ya existían quedan con la bienvenida vista. Probada el 14-dic en un Postgres temporal (todas en orden, con RLS). **Al aplicarse:** `npm run db:types` y borrar el puente `src/types/schema.ts` |

Después de cada una: `npm run db:types`. Al final, la prueba de RLS con dos
cuentas (F7).

---

## Del diseño al modelo

Revisión del 07-oct de las pantallas del diseño contra este esquema. Lo que
el diseño pedía y el modelo no cubría ya está incorporado arriba:

| Pantalla | Qué pide el diseño | Cómo lo cubre el modelo |
|---|---|---|
| Estados · Sin conexión | Seguir registrando, «pendiente de sincronizar» | `id` generado por el cliente (D24) |
| Ajustes · Preferencias | Tema oscuro / claro / sistema | `profiles.theme` |
| Horario, Tareas | 10 colores para elegir | Dominio `tag_color` |
| Gimnasio · Rutinas | Plancha «45 s», dominadas sin peso | `exercises.measure` + series opcionales |
| Plata · Barrido | Recordar si dijo que no | `period_closures` |
| Plata · Gasto | El último sobre usado viene elegido | Se calcula: es el último `movement` |
| Gimnasio · Sesión | «La vez pasada», «Récord nuevo» | Se calculan de `workout_sets` |
| Tareas | «Deshacer» por 4,5 s | Con el `id` del cliente se re-inserta la misma fila |
| Ajustes · Datos | Exportar | CSV por área + JSON (D25), con el formato de `imports` |
| Escritorio · Ctrl K | «uber» asigna Transporte | No se cubre en la v1 (D28) |

---

## Lo que este modelo NO hace

| No existe | Por qué |
|---|---|
| Excepciones de horario (feriados, clase suspendida) | Necesita `schedule_exceptions`. Se evalúa después de un semestre de uso real |
| Tareas recurrentes | Nadie las pidió. Se agrega solo si el uso lo exige |
| Presupuesto por categoría de gasto | Los sobres ya cumplen esa función |
| Historial de cambios / auditoría | Es una herramienta personal, no un sistema contable |
| Compartir datos entre usuarios | Fuera del propósito, y complicaría RLS sin beneficio |
| Palabras clave por sobre (Ctrl K) | Fuera de la v1 (D28). Se evalúa con uso real |
| Suscripciones de notificaciones | Solo si la prueba de la F9 funciona (D26) |
