# Formato CSV de Lock In (versión 1)

Lo que sale al exportar desde **Ajustes › Exportar** y lo que va a leer la
importación (F6): el mismo formato en los dos sentidos (D25). El código vive en
`src/core/csv/format.ts`; si este documento y el código no coinciden, manda el
código y se corrige este.

## Reglas para todos los archivos

| Qué | Cómo |
|---|---|
| Separador | Coma (ver abajo por qué no punto y coma). Las celdas con coma, comillas o saltos de línea van entre comillas `"…"`, y una comilla adentro se escribe doble (`""`) |
| Codificación | UTF-8 con BOM, para que Excel lea bien las tildes |
| Referencias | **Por nombre**, nunca por id: el sobre «Vida diaria», el ramo «Cálculo», el ejercicio «Press banca» |
| Montos | En la moneda del perfil, con **punto decimal y sin separador de miles**: `12500` en CLP, `12.50` en USD |
| Pesos | En **kilos** con punto decimal, aunque el perfil muestre libras: `62.5` |
| Días | `AAAA-MM-DD` |
| Horas | `HH:MM`, de 24 horas |
| Instantes | Hora local con su desfase: `2026-12-08T13:42:05-03:00` |
| Sí / no | `si` y `no` |
| Celdas que empiezan con `=`, `+`, `-` o `@` | Salen con un apóstrofo adelante (`'-20% en la feria`) para que una planilla no las ejecute como fórmula. La importación lo quita |

Las medidas corporales y los cierres de mes no tienen CSV: van solo en el
JSON. Los ajustes salen en `ajustes.csv` (`ajuste,valor`) para leerlos, pero no
se importan.

Exportar deja elegir las áreas. Con más de un archivo baja un `.zip`; con uno
solo, el `.csv` suelto, listo para volver a importarlo sin descomprimir.
Importar ofrece la **plantilla** de cada área: solo el encabezado.

### Por qué coma y no punto y coma

El Excel configurado en español (Chile incluido) espera `;`, porque usa la
coma como separador decimal. Abierto con doble clic, un CSV con comas le
queda en una sola columna. Aun así el formato usa coma (decidido el 8-dic):

- Es el estándar (RFC 4180). Google Sheets, Numbers, LibreOffice y cualquier
  IA lo leen y lo escriben sin preguntar.
- Pasar a `;` tampoco deja a Excel contento: con `;` leería `62.5` o `12.50`
  con la configuración regional (el punto es separador de miles en es-CL) y
  cambiaría los números en silencio. Para eso habría que escribir los decimales
  con coma, y entonces el archivo depende del idioma de quien lo abre.
- Truco descartado: la línea `sep=,` al inicio. Excel la entiende, pero con
  ella ignora el BOM (las tildes se rompen) y en Sheets aparece como una fila
  más.

En Excel, la ruta que funciona siempre es **Datos › Obtener datos › Desde
texto/CSV**: detecta la coma, el UTF-8 y los decimales. La pantalla de
Exportar lo dice. **La importación acepta los dos separadores**, para que un
CSV guardado desde un Excel en español también entre.

## Importar

**Ajustes › Importar** lee los cinco archivos. El código es `core/csv/parse.ts`,
`core/csv/read.ts` (movimientos y tareas), `core/csv/read-schedule.ts`
(horario) y `core/csv/read-gym.ts` (rutinas y sesiones).

- Primero muestra la vista previa: las filas que entran y **un error por fila
  con su número de línea**. Con un solo error no se guarda nada: se corrige el
  archivo y se vuelve a elegir.
- Si una app rompió las tildes al pasar el archivo (`CafÃ©`, `Caf茅`), las repara
  (`repairEncoding`, Latin-1 y GBK). Solo cuando el BOM llegó roto, que es lo que lo delata.
- Es tolerante con lo que hace una planilla al guardar: separador `,` o `;`,
  columnas en cualquier orden y con mayúsculas (las de más se avisan y se
  ignoran), días `DD-MM-AAAA` o `DD/MM/AAAA`, y con `;` montos con coma
  decimal (`12,50`).
- Los instantes pueden venir sin desfase (se toman en la zona del perfil) o
  como un día solo (se toma el mediodía, para que ningún desfase lo cambie
  de día).
- Los sobres tienen que existir: si falta uno, la vista previa dice cuál
  crear. Las categorías de tareas que no existen se crean con su color; un
  `ramo` que no está en el Horario es aviso y la tarea queda sin ramo.
  `completada` acepta también `si`.
- **Horario:** basta `ramo`. Las filas con el mismo ramo son un bloque y
  sus datos salen de la primera fila (si otra dice algo distinto, es aviso).
  Sin `desde`, el bloque rige desde hoy; sin `color`, va `azul`. Los días
  aceptan tilde y mayúsculas (`Miércoles`). Una `rutina` que no existe es
  aviso y el horario queda sin rutina, así que **las rutinas se importan
  antes**. Un ramo que ya está en el Horario es aviso: se crea otro.
- **Rutinas:** basta `rutina`. Con `orden` en todas las filas manda ese
  número; si no, el orden del archivo. Sin `calentamiento`, 0.
- **Sesiones:** basta `inicio`; las filas con el mismo `inicio` son una
  sesión. Sin `fin`, se guarda como terminada al empezar (aviso). Sin
  `serie`, se numeran solas por ejercicio. Cada serie lleva `reps` o
  `segundos`. Una `rutina` que no existe es aviso y queda como sesión libre.
- **Ejercicios (rutinas y sesiones):** se buscan por nombre. Los que la
  cuenta no tiene se crean con `medida`, `equipo` y `grupo_muscular`; sin
  `medida`, se deduce de la fila (solo segundos → `tiempo`, sin peso en una
  sesión → `reps`, si no `peso`). Igual que las categorías, **se quedan
  aunque se deshaga la importación**. Si uno ya existe con otra medida, se
  usa el que hay (aviso).
- En los tres, una fila con error deja fuera su bloque, rutina o sesión
  entera, para no guardar la mitad de algo.
- Hasta 5.000 filas por archivo. Cada importación queda en la lista de la
  misma pantalla y **se deshace entera**: borra lo que trajo ese archivo y
  nada de lo anotado a mano.

## `movimientos.csv` · Plata

| Columna | Qué lleva |
|---|---|
| `fecha` | Instante en que ocurrió |
| `tipo` | `gasto`, `ingreso` o `transferencia` |
| `monto` | Siempre positivo |
| `sobre_origen` | De dónde sale. Vacío en un ingreso |
| `sobre_destino` | A dónde entra. Vacío en un gasto |
| `nota` | Opcional |
| `lote` | Opcional. Las filas con el mismo lote son el reparto de un mismo ingreso y se deshacen juntas |

## `tareas.csv`

| Columna | Qué lleva |
|---|---|
| `titulo` | |
| `notas` | Opcional |
| `categoria` y `color_categoria` | Opcionales. El color es una de las 10 claves: `azul`, `cian`, `verde`, `lima`, `ambar`, `naranja`, `rojo`, `rosa`, `violeta`, `gris` |
| `ramo` | Opcional: el nombre de un bloque del Horario |
| `vence` y `hora` | Opcionales |
| `prioridad` | `normal`, `alta` o `urgente` |
| `completada` | Instante en que se completó; vacío si sigue pendiente |

## `horario.csv`

Una fila por horario. Un ramo del martes y el jueves son dos filas con el
mismo nombre; un bloque sin horarios sale con `dia`, `inicio` y `fin` vacíos.

| Columna | Qué lleva |
|---|---|
| `ramo` | El nombre del bloque |
| `categoria`, `lugar` | Opcionales |
| `color` | Una de las 10 claves |
| `desde` y `hasta` | Entre qué días vale (el semestre). `hasta` es opcional |
| `dia` | `lunes`, `martes`, `miercoles`, `jueves`, `viernes`, `sabado` o `domingo` |
| `inicio` y `fin` | Horas |
| `rutina` | Opcional: la rutina del gimnasio que toca en ese horario (D22) |

## `rutinas.csv` · Gimnasio

Una fila por ejercicio de la rutina, en orden. Una rutina sin ejercicios sale
con las columnas del ejercicio vacías.

| Columna | Qué lleva |
|---|---|
| `rutina`, `archivada` | Nombre y `si`/`no` |
| `orden` | 1, 2, 3… |
| `ejercicio` | Nombre |
| `medida` | `peso` (reps y peso), `reps` (peso opcional) o `tiempo` |
| `equipo` | `libre`, `maquina` o vacío |
| `grupo_muscular` | Opcional |
| `series`, `reps`, `segundos`, `descanso_s`, `calentamiento` | La meta de la rutina. `calentamiento` es cuántas series de calentamiento (0–4) |

`medida`, `equipo` y `grupo_muscular` van para que la importación pueda crear
un ejercicio que la cuenta todavía no tiene.

## `sesiones.csv` · Gimnasio

Una fila por serie. Las filas con el mismo `inicio` son una sesión; una sesión
sin series sale con las columnas de la serie vacías.

| Columna | Qué lleva |
|---|---|
| `inicio`, `fin` | Instantes. `fin` vacío si no se terminó |
| `rutina` | Vacío en una sesión libre |
| `nota` | Opcional |
| `ejercicio`, `medida`, `equipo`, `grupo_muscular` | Igual que en `rutinas.csv` |
| `serie` | 1, 2, 3… |
| `reps`, `peso_kg`, `segundos`, `rpe` | Lo que se hizo. Sin peso = peso corporal |
| `calentamiento` | `si` o `no` |

## El JSON completo

`lock-in-respaldo-AAAA-MM-DD.json` trae las 15 tablas tal como están en la base,
con sus ids, más `format_version` y `exported_at`. Es el respaldo exacto; los
CSV son para leer y para cargar en otra cuenta.

## Pedírselo a una IA

Para cargar datos que tienes en otro lado (una planilla, notas, el banco),
copia esto y agrega lo tuyo:

> Hazme un archivo CSV con este formato exacto, separado por comas y en UTF-8.
> Encabezado: `fecha,tipo,monto,sobre_origen,sobre_destino,nota,lote`.
> `fecha` como `AAAA-MM-DDTHH:MM:SS-03:00`; `tipo` es `gasto`, `ingreso` o
> `transferencia`; `monto` positivo, sin puntos de miles; en un gasto va
> `sobre_origen` y `sobre_destino` vacío; en un ingreso, al revés. Deja `lote`
> vacío. Mis sobres se llaman: [tus sobres]. Estos son mis gastos de
> [mes]: [pega aquí tus datos].

Para otra área, cambia el encabezado por el de su tabla de arriba.
