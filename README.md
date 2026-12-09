<div align="center">

<img src="public/favicon.svg" alt="Logo de Lock In" width="96">

<h1>Lock In</h1>

**¿Qué tengo que hacer hoy? Una pantalla, una respuesta.**

El horario, las tareas, el gimnasio y la plata en un solo lugar. Se abre en el navegador, se
instala en el teléfono y entras con Google.

[![Sitio](https://img.shields.io/badge/sitio-lock--in-0a0c0f?style=flat-square&logo=vercel&logoColor=c6f04f)](https://lock-in-nine-omega.vercel.app)
![Estado](https://img.shields.io/badge/estado-acceso_anticipado-c6f04f?style=flat-square&labelColor=0a0c0f)
![PWA](https://img.shields.io/badge/PWA-tel%C3%A9fono_y_escritorio-0a0c0f?style=flat-square)
![MCP](https://img.shields.io/badge/MCP-tu_IA_conectada-0a0c0f?style=flat-square)
![Licencia](https://img.shields.io/badge/licencia-MIT-c6f04f?style=flat-square&labelColor=0a0c0f)

<img src="https://skillicons.dev/icons?i=react,ts,vite,tailwind,supabase,postgres,deno,vercel,docker,githubactions&perline=10" alt="React, TypeScript, Vite, Tailwind, Supabase, PostgreSQL, Deno, Vercel, Docker y GitHub Actions">

[Cómo funciona](#cómo-funciona) · [Estado](#estado) · [Documentación](#documentación) · [Desarrollo](#desarrollo)

</div>

---

El horario está en el calendario. Las tareas, en otra app. El gimnasio, en una tercera. Los
gastos, en el mejor de los casos, en una planilla que se dejó de actualizar en marzo. Para saber
cómo viene el día hay que abrir cuatro aplicaciones y armar el resumen en la cabeza, y como
cuesta, no se hace. **Lock In** no intenta ganarle a ninguna de esas apps en lo suyo: intenta ser
**el único lugar que hay que abrir**.

- **Hoy.** Los bloques del día, lo que vence, si toca entrenar y cuánto queda en cada sobre, en
  una sola pantalla.
- **Horario.** Clases, trabajo y gimnasio que se repiten cada semana, con su vigencia.
- **Tareas.** Se crean con Enter y se completan con un toque, con fecha, hora y prioridad.
- **Gimnasio.** Rutinas, la carga de la vez pasada a la vista, descanso, calentamientos,
  récords y racha.
- **Plata.** Sobres que se reparten solos cada vez que entra un ingreso, con topes y metas.
- **Tu IA, conectada.** Claude, ChatGPT o cualquier cliente MCP puede leer y anotar en tu cuenta,
  solo con el permiso que tú le das.

Dos reglas deciden todo: si anotar algo toma más de **5 segundos**, la herramienta se abandona; y
si al mes no se abre a diario, el diseño falló y **se recorta, nunca se agrega**.

---

## Cómo funciona

### Arquitectura

No hay un servidor propio en el medio. La app habla directo con Supabase, y **la seguridad vive en
la base de datos**: cada consulta se filtra por la cuenta que la hace, venga de la app o de una IA.

```mermaid
flowchart TD
    U(["👤 Persona"])
    IA(["🤖 Su IA"])
    APP["Lock In · PWA<br/>React + Vite"]
    V["Vercel<br/>archivos estáticos"]
    AUTH["Supabase Auth<br/>Google · OAuth 2.1"]
    MCP["Servidor MCP<br/>local (stdio) o Edge Function"]
    PG[("Postgres<br/>RLS · una fila, un dueño")]

    U --> APP
    V -->|"descarga la app"| APP
    APP -->|"sesión"| AUTH
    APP -->|"datos (HTTPS)"| PG
    IA -->|"herramientas"| MCP
    MCP -->|"token de la persona"| PG
    AUTH -. "permiso que la persona aprueba" .-> MCP
```

| Pieza | Tecnología | Para qué |
|---|---|---|
| **App** | React 19 · TanStack Query · Tailwind v4 | las cinco áreas, en el teléfono y en el escritorio |
| **Reglas de negocio** | TypeScript puro en `src/core/` | reparto de ingresos, topes, rachas, días; probado sin interfaz |
| **Identidad** | Supabase Auth · Google · PKCE | entrar sin contraseñas nuevas |
| **Datos** | Postgres · Row Level Security | 15 tablas, cada fila con su dueño |
| **Publicación** | Vercel | cada push a `main` se publica solo |
| **Servidor MCP** | Deno · `@modelcontextprotocol/server` | 26 herramientas para que la IA de cada persona use su cuenta |

Las reglas de `src/core/` las usan **la app y el MCP**: una IA reparte un ingreso exactamente igual
que la pantalla. Por qué está hecho así, decisión por decisión, en [DECISIONES](docs/DECISIONES.md).

<details>
<summary><b>Ver todo el stack</b></summary>

| Área | Tecnologías |
|---|---|
| **Frontend** | React 19 · TypeScript 6 (estricto) · Vite 8 · Tailwind CSS 4 · React Router 8 · TanStack Query 5 · Zod 4 |
| **Sin conexión** | Service worker · IndexedDB (`idb-keyval`) · caché persistida de TanStack Query · cola propia con DLQ |
| **Backend** | Supabase: Postgres, Auth, API REST automática, RLS, Edge Functions |
| **Identidad** | Google · OAuth 2.1 con PKCE · servidor OAuth de Supabase para las IA |
| **MCP** | Deno · `@modelcontextprotocol/server` · Zod · stdio (local) y HTTP (remoto) |
| **Pruebas y calidad** | Vitest · Testing Library · oxlint · `tsc` estricto · escáner de secretos propio |
| **Operación** | Vercel · GitHub Actions en runner propio · Docker (nginx sin root) |

</details>

### Plata: el ingreso dispara el reparto

La mayoría de las apps de presupuesto asume un sueldo fijo a fin de mes. Lock In reparte **cada
vez que entra plata**, sea una vez al mes o cinco veces sueltas. Cada sobre se describe con tres
perillas.

```mermaid
flowchart TD
    I(["💵 Entra un ingreso"])
    F["1 · Fijos<br/>se completan hasta su monto del mes"]
    P["2 · Porcentajes<br/>sobre lo que dejaron los fijos"]
    R["3 · Resto<br/>lo que sobra, al sobre «resto»"]
    G(["🧾 Cada gasto sale de un sobre"])

    I --> F --> P --> R
    R --> G
```

| Perilla | Qué decide |
|---|---|
| **Cómo se llena** | un monto fijo, un porcentaje o «todo lo que sobre» |
| **Cuánto se puede gastar** | un tope y cada cuánto se reinicia |
| **Qué pasa con el sobrante** | se queda en el sobre o se barre al ahorro, siempre preguntando |

Con esas tres se arma un 50/30/20 clásico o un esquema donde el gasto tiene techo y el ahorro se
lleva el resto. Los montos se guardan **enteros**, en la unidad mínima de la moneda: nunca `float`.
Detalle en [MODELO ECONÓMICO](docs/MODELO_ECONOMICO.md).

### Sin señal

En la micro o en el subterráneo del gimnasio no hay red. Lock In abre con lo último guardado y deja
anotar igual: lo nuevo espera en una cola dentro del teléfono y se envía solo al volver la conexión.

```mermaid
flowchart TD
    A["Anotar un gasto, una tarea o una serie"]
    C[["Cola en el teléfono<br/>IndexedDB, por cuenta"]]
    S["Supabase"]
    D[("Lo que no se pudo enviar<br/>a la vista, con su motivo")]

    A --> C
    C -->|"vuelve la red"| S
    C -. "la base lo rechaza" .-> D
```

| Garantía | Cómo se cumple |
|---|---|
| Nada se pierde sin señal | la cola vive en IndexedDB y sobrevive a cerrar la app |
| Nada se anota dos veces | el id lo pone el teléfono: un reintento choca con el original |
| Un error no traba al resto | lo rechazado pasa a una lista visible, con su motivo ([D36](docs/DECISIONES.md)) |
| Otra persona en el mismo teléfono no ve nada | caché y cola llevan el id de la cuenta y se borran al cerrar sesión |

### Seguridad

Lock In es un **servicio compartido**: los datos de todas las cuentas viven en la misma base. Por
eso ninguna regla que proteja datos vive solo en React; las hace cumplir Postgres.

```mermaid
flowchart TD
    R(["Consulta"])
    A["1 · Token<br/>¿sesión de Google o permiso de OAuth válido?"]
    B["2 · RLS<br/>¿la fila es de esta cuenta?"]
    C["3 · Llaves compuestas<br/>¿la referencia es de la misma cuenta?"]
    N["4 · Nivel de la IA<br/>¿puede leer, anotar o editar?"]
    E401["401"]
    E0["0 filas"]
    E403["rechazada"]
    OK["✓"]

    R --> A
    A -->|no| E401
    A -->|sí| B
    B -->|no| E0
    B -->|sí| C
    C -->|no| E403
    C -->|sí| N
    N -->|no| E403
    N -->|sí| OK
```

| Quién | Cómo entra | Qué puede |
|---|---|---|
| Persona | Google, con PKCE | todo lo suyo, nada de nadie más |
| Su IA | OAuth 2.1, aprobada en la pantalla de permiso | lo que la persona eligió: **solo leer**, **leer y anotar** o **control total** |
| Una IA | — | nunca cambia su propio nivel, ni exporta, ni borra la cuenta |

Lo que también está cubierto: topes de filas por cuenta para que nadie llene la base de todos,
funciones internas sin `execute` para la API, y un escáner que frena claves y datos personales en
cada commit y en el CI. Todo está probado con dos cuentas en
[`scripts/rls-check.sql`](scripts/rls-check.sql) (137 pruebas).

### Tu IA, conectada (MCP)

Lock In no llama a ningún modelo: abre una puerta para que **tu propia IA** use **tu** cuenta, con
tu permiso. Le preguntas «¿cuánto me queda en Vida diaria?» o le dices «anota 4.500 de almuerzo».

| Puede | Ejemplos de herramientas |
|---|---|
| Leer | `sobres`, `movimientos`, `tareas`, `horario_del_dia`, `gimnasio`, `rutinas`, `ejercicios` |
| Anotar | `anotar_gasto`, `registrar_ingreso`, `crear_tarea`, `anotar_sesion`, `crear_rutina`, `crear_bloque_horario` |
| Editar y borrar | `editar_rutina`, `editar_sobre`, `completar_tarea`; borrar siempre **en dos pasos**: primero muestra qué se borraría |

Dos formas de conectarse: **local** (`mcp-local/`, por stdio, para Claude Code, Codex o Cursor, sin
gastar invocaciones) y **remota** (Edge Function por HTTP, para claude.ai y el teléfono). Cómo
funciona el permiso y la lista completa, en [MCP](docs/MCP.md).

---

## Estado

Lo que corre hoy, no lo planificado. Revisado el **09-12-2026**; el plan completo, fase por fase,
vive en la [HOJA DE RUTA](docs/HOJA_DE_RUTA.md).

**Leyenda:** 🟢 funciona · 🟡 funciona con una condición · ⬜ falta

### Lo que ve la gente

| | Pieza | Estado | Más |
|:---:|---|---|---|
| 🟡 | Entrada | Google con PKCE; **solo cuentas invitadas** mientras la app de Google está en modo prueba | [D32](docs/DECISIONES.md) |
| 🟢 | Las cinco áreas | Hoy, Horario, Tareas, Gimnasio y Plata guardan datos, en el teléfono y en el escritorio | [PLAN](docs/PLAN.md) |
| 🟢 | Gimnasio v2 | sesión a pantalla completa, plan del día, calentamientos, descanso y Ajustes › Gimnasio | [BRIEF GIMNASIO](docs/BRIEF_GIMNASIO.md) |
| 🟡 | Instalable | PWA con service worker; falta usarla dos semanas antes de cerrar la fase | [HOJA DE RUTA · F4](docs/HOJA_DE_RUTA.md) |
| 🟡 | Sin señal | caché guardada y cola con DLQ, probadas en código; faltan las pruebas manuales en el teléfono | [D36](docs/DECISIONES.md) |
| 🟢 | Tus datos | exportar en CSV o JSON, importar movimientos y tareas con deshacer, y borrar la cuenta | [FORMATO CSV](docs/FORMATO_CSV.md) |

### Lo que corre por dentro

| | Pieza | Estado | Más |
|:---:|---|---|---|
| 🟢 | Base de datos | 15 tablas en producción con RLS, llaves compuestas y topes por cuenta | [MODELO DE DATOS](docs/MODELO_DATOS.md) |
| 🟢 | Pantalla de permiso | `/oauth/consent` con los tres niveles, y Ajustes › Conexiones para cambiarlos o quitar el acceso | [MCP](docs/MCP.md) |
| 🟢 | MCP local | 26 herramientas por stdio, probadas contra una cuenta real | [MCP](docs/MCP.md#mcp-local-en-el-pc-sin-invocaciones) |
| ⬜ | MCP remoto | la Edge Function está escrita; falta la configuración del panel y desplegarla | [MCP · Pasos](docs/MCP.md#pasos) |
| ⬜ | Google Calendar | diseñado en las dos direcciones, sin código todavía | [GOOGLE CALENDAR](docs/GOOGLE_CALENDAR.md) |

### La operación

| | Pieza | Estado | Más |
|:---:|---|---|---|
| 🟢 | CI | secretos, lint, tipos y 307 pruebas en cada push, en un runner propio | [D15](docs/DECISIONES.md) |
| 🟢 | Publicación | Vercel publica `main`; un push con migración la aplica a producción | [CORRER](docs/CORRER.md) |
| 🟡 | Respaldos | `db dump` y «Exportar todo» a mano: el plan Free no deja descargar los suyos | [CORRER](docs/CORRER.md) |
| ⬜ | Publicación abierta | falta la política de privacidad y rotar el secreto de Google | [HOJA DE RUTA · F11](docs/HOJA_DE_RUTA.md#f11--publicación-del-servicio) |

---

## Documentación

Todo está en [`docs/`](docs/). **Empieza por la [HOJA DE RUTA](docs/HOJA_DE_RUTA.md)**: dice qué
está hecho, qué sigue y por qué en ese orden.

| Para… | Documento |
|---|---|
| La idea, las cinco áreas y lo que quedó fuera a propósito | [PLAN](docs/PLAN.md) |
| Cómo está organizado el código | [ARQUITECTURA](docs/ARQUITECTURA.md) |
| Las tablas, columna por columna, y por qué | [MODELO DE DATOS](docs/MODELO_DATOS.md) |
| Cómo funcionan los sobres | [MODELO ECONÓMICO](docs/MODELO_ECONOMICO.md) |
| Conectar una IA | [MCP](docs/MCP.md) |
| Verificar, migrar y subir cambios | [CORRER](docs/CORRER.md) |
| Cada decisión técnica con su motivo | [DECISIONES](docs/DECISIONES.md) |

<details>
<summary><b>Más documentos</b></summary>

| Para… | Documento |
|---|---|
| Entorno de desarrollo y configuración de producción | [INSTALACIÓN](docs/INSTALACION.md) |
| Las columnas de cada CSV, para importar y exportar | [FORMATO CSV](docs/FORMATO_CSV.md) |
| La sincronía con Google Calendar | [GOOGLE CALENDAR](docs/GOOGLE_CALENDAR.md) |
| Lo que se le pidió al diseño | [BRIEF DE DISEÑO](docs/BRIEF_DISENO.md) · [BRIEF GIMNASIO](docs/BRIEF_GIMNASIO.md) |

</details>

---

## Desarrollo

Requisitos: Node.js 22+ y acceso al proyecto de Supabase.

```bash
git clone https://github.com/MartinMDevv/lock-in.git
cd lock-in
npm install
cp .env.example .env     # URL y clave pública del proyecto
npm run dev              # http://localhost:5173
```

| Comando | Qué hace |
|---|---|
| `npm run dev` | servidor de desarrollo |
| `npm run check` | secretos + lint + tipos + pruebas, lo mismo que corre el CI |
| `npm run db:types` | regenera los tipos de TypeScript desde el esquema real |
| `cd mcp-local && deno task login` | conecta el MCP local a tu cuenta (una vez) |

El día a día, en [CORRER](docs/CORRER.md); el entorno completo, en [INSTALACIÓN](docs/INSTALACION.md).

## Contribuir

Las ideas y los errores se reportan como *issues*. Antes de proponer algo, lee **Fuera de
alcance** en el [PLAN](docs/PLAN.md): es una decisión tomada, no una lista de pendientes.

## Licencia

[MIT](LICENSE)
