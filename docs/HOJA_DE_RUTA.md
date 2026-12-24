# Hoja de ruta

El plan de trabajo completo hasta la v1, fase por fase, con su avance real.
Es **el único lugar** donde viven las fases: el *qué* y el *por qué* del
proyecto están en [`PLAN.md`](PLAN.md), el esquema en
[`MODELO_DATOS.md`](MODELO_DATOS.md) y los motivos en
[`DECISIONES.md`](DECISIONES.md).

## Cómo leer esta hoja

| Símbolo | Significado |
|:---:|---|
| ✅ | Hecho y verificado |
| 🚧 | En curso, o escrito pero sin verificar |
| ⬜ | Pendiente |
| 🔴 | **Bloqueante**: lo que viene después no se puede hacer sin esto |
| 🟡 | Importante, pero no traba a nadie |
| 🟢 | Puede esperar |

Dos reglas:

1. **Una tarea se marca ✅ solo cuando funciona en el teléfono**, no cuando el
   código compila.
2. **Cada fase tiene un «Termina cuando».** Si eso no se cumple, la fase no
   está cerrada, aunque todas sus casillas estén marcadas.

## Estado general (23-dic-2026)

| Fase | Qué deja lista | Avance |
|---|---|---|
| **F0 · Cimientos y esqueleto** | Arranca, se verifica sola, está publicada y se navega | ✅ cerrada el 28-oct-2026 |
| **F1 · Base de datos definitiva** | Las 15 tablas en producción, con RLS probada | ✅ cerrada el 28-oct-2026: 7 migraciones, *Advisors* limpio, RLS 127/127 y primer respaldo |
| **F2 · El diseño en el código** | La app se ve como el prototipo | ✅ cerrada el 31-oct-2026. Las animaciones no se desactivan (D35); falta solo mirar el tema claro en el teléfono |
| **F3 · Una cosa útil por área** | Se puede vivir un día dentro de la app | ✅ cerrada por el autor el 23-dic-2026, tras revisar el código y probar los cinco arreglos. Los 5 segundos los midió el autor, y se cumplen |
| **F4 · PWA y uso de prueba** | Instalada y usada dos semanas | ✅ cerrada por el autor el 23-dic-2026. No quedó anotado qué recortar |
| **F5 · Sincronía y sin conexión** | Anotar sin señal sin duplicar nada | ✅ cerrada el 24-dic-2026: las 9 pruebas pasaron en el teléfono y lo enviado se revisó en la base (D36, D41). Queda como mejora evaluar Realtime |
| **F6 · Importar y exportar** | Un mes de gastos desde un CSV en un minuto | ✅ cerrada el 24-dic-2026: exportar, importar las cinco áreas con deshacer, y la ida y vuelta. En el teléfono se probó con Plata: un mes de 43 movimientos entró en menos de un minuto y volvió igual |
| **F7 · Seguridad** | Una cuenta no ve nada de otra, probado en CI | ✅ cerrada el 24-dic-2026: la prueba de RLS corre en el CI, los *Advisors* están en 0 errores y «Borrar mi cuenta» se probó con una segunda cuenta |
| **F8 · Profundidad** | Lo que pida el uso real | 🚧 MCP y Ajustes › Atajos listos; Google Calendar y los dashboards por mes con su lógica en `core/`, faltan las pantallas y la parte de Google |
| **F9 · Notificaciones** | Prueba de concepto | ⬜ opcional |
| **F10 · Revisión** | Arquitectura y buenas prácticas revisadas | ⬜ |
| **F10b · Las apps** | Lock In en la Play Store y con instalador en el PC (D34) | ⬜ |
| **F11 · Publicación del servicio** | Cualquiera entra con Google y la usa sin preguntar | ⬜ |
| **F12 · Prueba final** | `v1.0.0` | ⬜ |
| **F13 · Lock In Pro** | Una suscripción que suma, nunca quita (D40) | ⬜ después de la v1 |

### El orden, y por qué

```
F0 ─► F1 Base ─► F2 Diseño ─► F3 Áreas útiles ─► F4 PWA y uso ─► F5 Sin conexión
        │                                              │
        └─► F7 Seguridad (empieza en F1, se cierra antes de F10)
                                                       ▼
                 F6 Importar/exportar ─► F8 Profundidad ─► F9 Notificaciones (opcional)
                                                       ▼
             F10 Revisión ─► F10b Apps (Tauri + Capacitor) ─► F11 Publicación ─► F12 Prueba final
```

Pensado para que **nada se haga dos veces**. La base va primero porque todo la
pisa. La PWA va cuando ya hay algo que valga la pena instalar. Importar va
cuando el esquema ya no se mueve, y publicar va al final, con todo probado.
Las apps van después de la revisión: empaquetar antes obliga a subir una
versión nueva a la tienda por cada cambio de interfaz, y el login, el sin
conexión y la seguridad tienen que estar cerrados antes de envolverlos (D34).

### Lo que toca ahora

Orden acordado con el autor el 8-dic-2026. Las dos semanas de uso de la F4
siguen corriendo en paralelo (la app se usa a diario), pero ya no frenan la
implementación. El panel del Gimnasio v2 quedó revisado; la revisión de Hoy,
Horario, Tareas y Plata va después de implementar.

| # | Qué | Fase | Por qué en este lugar |
|:---:|---|:---:|---|
| 1 | ✅ **Exportar**: CSV por área y JSON completo (D25), 8-dic | F6 | Derecho de la persona (Ley 21.719) y lo necesita «Borrar mi cuenta». No toca la base |
| 2 | ✅ **Borrar mi cuenta** + fórmulas en CSV y `npm audit`, 8-dic. El trigger `full_name` ya estaba (3-nov); faltan los *Advisors* | F7 | Cerrar la seguridad antes de abrir una puerta nueva (el MCP) |
| 3 | 🚧 **Base de Edge Functions**: carpeta, despliegue y pruebas, más [`MCP.md`](MCP.md) (escrito el 8-dic) | F8 | La comparten el MCP y Google Calendar: se arma una vez |
| 4 | ✅ **Servidor MCP v1, v1.1 y v1.2** (D39), 9-dic: pantalla de permiso, niveles y Conexiones en producción, panel (M1) configurado y **MCP local** funcionando con las 26 herramientas. Desplegar la Edge Function (M3) queda para cuando otra persona lo necesite: el autor usa el local, que no gasta invocaciones | F8 | Pedido del autor. Llega sobre 1–3 ya firmes |
| 5 | ✅ **Importar** CSV: formato, lector en `core/`, vista previa y deshacer. Movimientos y tareas 8-dic; horario, rutinas y sesiones 9-dic. Falta probarlo en el teléfono y la ida y vuelta en una cuenta vacía | F6 | Independiente; puede adelantarse |
| 6 | 🚧 **Google Calendar C0–C7** (D38). 9-dic: la lógica pura de C1 en `core/calendar/`; C0 (proyecto de Google) lo hace el autor | F8 | Lo más grande; reutiliza lo del paso 3 |
| 7 | **Atajos de teclado** (✅ Ajustes › Atajos, 9-dic) y **dashboards por mes** | F8 | De a poco, entre lo grande. Los cálculos quedan en `core/`, listos para extenderse en la F13 |
| 8 | **Revisión de los paneles** Hoy, Horario, Tareas y Plata | F3 | Uno por uno, como se hizo con el Gimnasio |

La política de privacidad (F11) se escribe junto con el paso 4 o el 6: la
piden Google y cualquier MCP abierto a otras personas.

**A lo ancho primero, en profundidad después:** un módulo perfecto durante tres
semanas deja una app que todavía no es lo prometido, y a esa altura ya se
abandonó.

---

## F0 · Cimientos y esqueleto

Antes eran los Hitos 0 y 1.
*Termina cuando se entra desde el teléfono y se navegan las cinco áreas.*

| | Tarea | Detalle | Prio |
|:---:|---|---|:---:|
| ✅ | Andamiaje | Vite + TypeScript estricto + Tailwind v4 + oxlint | 🔴 |
| ✅ | Escáner de secretos | Gancho de pre-commit y paso de CI (D2) | 🔴 |
| ✅ | CI en runner propio | Solo con `push` (D15) | 🟡 |
| ✅ | Lógica del reparto | `core/money/allocate.ts` con 8 pruebas (D20) | 🟡 |
| ✅ | Supabase | Proyecto creado, CLI enlazado, `.env` cargado | 🔴 |
| ✅ | Deploy en Vercel | Cada push a `main` redespliega | 🔴 |
| ✅ | Migración `profiles` | Aplicada el 06-oct, al prender «Deploy to production» (D16) | 🔴 |
| ✅ | Regenerar tipos | `src/types/database.ts` ya trae `profiles` (14-oct) | 🔴 |
| ✅ | Login | Solo Google (D32). 28-oct: entra y vuelve bien en el escritorio y en el teléfono (Android, Chrome) | 🔴 |
| ✅ | Rutas y cáscara | Las seis rutas, barra inferior y menú lateral. Recorridas en el teléfono el 28-oct | 🔴 |
| ✅ | Pantalla por área y «Hoy» | Cada una con su estado vacío. Vistas en el teléfono el 28-oct | 🟡 |
| ✅ | Ajustes | Lee y guarda nombre, moneda, zona horaria, unidad de peso e inicio de semana (14-oct). El tema entra con la F1 | 🟡 |
| ✅ | Diseño | Exportado de Claude Design el 06-oct: grafito + acento lima, fuente Geist. El paquete vive fuera del repo | 🟡 |
| ✅ | Decisiones D24–D30 | Revisadas con el autor el 10-oct | 🔴 |
| ✅ | **Revisión en el teléfono** | 28-oct: entra con Google, recorre las 5 áreas y guarda en Ajustes | 🔴 |
| ✅ | **Apagar el proveedor Email** (D32) | 28-oct: apagado. El registro sigue abierto, solo por Google. «Allow new users to sign up» queda prendido a propósito | 🔴 |
| ✅ | Protección de Vercel | 28-oct: en incógnito, el dominio de producción abre directo el login de Lock In. La protección solo cubre las vistas previas, y así se queda | 🟡 |

## F1 · Base de datos definitiva

*Termina cuando las 15 tablas existen en producción, la prueba de RLS pasa y
hay un respaldo descargado.*

La base tiene una sola tabla. Es el último momento en que el esquema se puede
cambiar sin migrar datos de nadie, así que se deja **completo y probado antes
de cargar datos reales**.

- [x] Decidir D24–D30 (10-oct-2026).
- [x] Pasar el esquema definitivo a `MODELO_DATOS.md` (10-oct-2026).
- [x] Escribir las migraciones 1 a 6 de [`MODELO_DATOS.md`](MODELO_DATOS.md#las-migraciones-en-orden) (14-oct-2026; horario quedó antes que tareas), **una por commit**, revisando cada una dos veces antes del push: van directo a producción (D16, D27).
- [x] `npm run db:types` después de cada una.
- [x] **Prueba de RLS con dos cuentas** en producción (28-oct-2026): [`scripts/rls-check.sql`](../scripts/rls-check.sql) en el SQL Editor → **127 pruebas sobre 15 tablas, 0 fallas**. Crea dos cuentas ficticias y deshace todo al terminar. Comprueba también que la migración 7 no rompió el registro.
- [x] Revisar los avisos de seguridad y rendimiento de Supabase (*Advisors*) y dejarlos en cero. **28-oct: 0 errores, 0 sugerencias y 1 WARN aceptado** (abajo).
  - Revisión del 14-oct: **5 WARN de seguridad y 25 INFO**. Rendimiento sin
    avisos: ninguna llave foránea sin índice y ninguna política lenta.
  - 25 INFO `unused_index`: esperables con la base vacía. Se miran de nuevo
    tras dos semanas de uso (F4), no antes.
  - 4 WARN `security_definer_function_executable`: `anon` y `authenticated`
    pueden ejecutar `handle_new_user()` (nuestra) y `rls_auto_enable()` (la
    creó Supabase, no está en las migraciones). Las dos son funciones de
    trigger, que no se pueden llamar por RPC, así que el riesgo real es nulo,
    pero se cierra con una migración 7 que haga `revoke execute … from
    public, anon, authenticated`; la de `rls_auto_enable` con `if exists`,
    porque en otra instancia puede no estar.
  - 1 WARN `auth_leaked_password_protection`: **aceptado** (28-oct). Es solo
    para el plan Pro y no aplica: con el proveedor Email apagado (D32) no hay
    contraseñas que revisar.
- [x] **Migración 7** `revocar_execute_funciones` (28-oct-2026, `1f15bc5`): aplicada. *Advisors* confirmó que se fueron los 4 WARN de `security_definer_function_executable`.
- [x] **Primer respaldo** (28-oct-2026): con el `pg_dump` local (18.6, sirve contra el 17.6 de
  producción) en vez de `supabase db dump`, para no depender de Docker. Conexión directa por IPv6;
  la contraseña vive en `~/.pgpass` (600). Se guarda en `~/respaldos/lock-in/`, fuera del repo y de
  la bóveda: `*-esquema.sql` (solo `public`) y `*-datos.dump` (`-Fc`, `public.*` + `auth.users` +
  `auth.identities`; sin sesiones ni tokens). Ojo: `-t` anula `-n`, por eso las tablas de `public`
  van como `-t 'public.*'`. `envelopes` tiene una FK circular: al restaurar solo los datos hace
  falta `--disable-triggers`. Restauración todavía sin probar.

## F2 · El diseño en el código

*Termina cuando la app se ve como el prototipo en el teléfono **y** en el
escritorio, todavía sin datos.*

- [x] Pegar `tokens/index.css` del paquete de diseño en `src/index.css` (28-oct-2026). Lo propio de la app (zoom, barra de gestos) quedó al final, aparte; `theme-color` pasó al fondo oscuro.
- [x] Fuentes Geist y Geist Mono (28-oct-2026): empaquetadas con `@fontsource-variable/*` dentro de la app, porque la CSP (`font-src 'self'`) no deja usar Google Fonts.
- [x] Los 10 componentes base del diseño: botón, campo, chip, segmentado, hoja inferior, toast con Deshacer, esqueleto de carga… (28-oct-2026, en `src/components/ui/`). Las variantes atadas a una pantalla (campo de monto, «Agregar tarea…», chips con punto de color) se hacen con su pantalla en F3.
  - [x] Botón, campo, tarjeta, chip, segmentado e interruptor (28-oct-2026, `components/ui/`). Ajustes y el login ya los usan.
  - [x] Hoja inferior (28-oct-2026, `Sheet.tsx`): sobre el `<dialog>` nativo; se cierra arrastrando más de 110 px, tocando el fondo o con Esc; en escritorio es una ventana centrada de 520 px. El arrastre falta probarlo con el dedo.
  - [x] Barra de progreso (la regla verde/ámbar/rojo del tope vive en `core/money/cap.ts`), stepper, lista con fila y check, esqueleto y estado vacío con acción (28-oct-2026).
  - [x] Toast con Deshacer (28-oct-2026): `components/ui/Toaster.tsx` + `toast.ts` (estado fuera de React, uno a la vez, 4,5 s).
- [x] **Aviso de límite alcanzado en toda la app**: un `onError` global en el `MutationCache` muestra el toast con `rowCapMessage` cuando cualquier guardado falla con `LKCAP`. Los formularios de F3 lo heredan sin conectarlo uno por uno. Hecho el 28-oct (`lib/query-client.ts`), probado con una mutación simulada; en pantalla se verá con el primer formulario de crear.
- [x] La cáscara: barra inferior con pastilla deslizante (< 1024 px) y menú lateral de 224 px (≥ 1024 px), el botón + que abre «Registrar», los atajos 1–5 y N, el avatar con las iniciales y el fundido al cambiar de área (28-oct-2026). Probada en el teléfono el 29-oct: se corrigieron la barra que se corría hacia abajo al cambiar de área (desborde lateral del fundido) y la hoja que temblaba al abrirse (el foco de `showModal()`). Fuera por ahora: «Buscar o registrar… Ctrl K» (llega con la paleta).
- [x] **Deslizar entre áreas en el teléfono** (29-oct-2026, `components/layout/swipe.ts`), como en Instagram: las áreas vecinas quedan armadas a los costados y el gesto mueve la pista y la pastilla directo en el DOM, una vez por cuadro, sin volver a dibujar con React. La pantalla puede quedar entre dos áreas mientras se arrastra; al soltar cambia pasado el 20 % del ancho o con un gesto rápido, y la llegada dura según lo que falte. Se queda en la vecina hasta que la ruta nueva está dibujada (así no se ve la anterior por un instante). En Hoy y Plata se frena como un resorte. No se activa donde hay scroll horizontal propio, en campos de texto, en hojas abiertas ni en la sesión de gimnasio.
  - 29-oct, madrugada: la pastilla de la barra seguía al dedo y después volvía a «Hoy» (se borraba su posición y React no la reponía). Corregido; **falta confirmarlo en el teléfono**.
- [x] **Probada en el teléfono (29-oct, noche)** y corregido lo que salió:
  - Los 10 colores de categoría no llegaban al CSS (Tailwind borra las variables que solo se arman en tiempo de ejecución): se conservan con `@source inline` en `index.css`.
  - El teclado de Android tapaba las hojas. Medir lo visible (`visualViewport`) no bastó en el teléfono; el 30-oct se agregó `interactive-widget=resizes-content` al viewport (el teclado achica la página) y la barra de áreas y el + se esconden mientras se escribe. La barra de autocompletado de Chrome sobre el teclado no se puede quitar.
  - Un guardado que fallaba desaparecía sin aviso: ahora cualquier error de una mutación muestra un toast.
  - 30-oct, segunda ronda: la hoja sí se achicaba con el teclado, pero no desplazaba el campo enfocado a la vista (quedaba al fondo). Ahora lo centra cuando el teclado termina de abrirse, y el tirador y el título quedan pegados arriba para no verse cortados al desplazar. Las filas de chips deslizables no muestran barra. En una tarea nueva, Hoy, Categoría y Alta están desde el principio.
  - Gimnasio: el peso y las reps se escriben a mano tocando el número (el stepper acepta `parse`); − y + siguen para los ajustes chicos.
- [x] **Menú lateral final del escritorio** (29-oct-2026, `components/layout/Sidebar.tsx`): abierto de 248 px o riel de 72 px, se alterna con la pestaña del borde o con `[` y el navegador lo recuerda. Cada área lleva una línea de contexto («1 atrasada» en rojo, «$1.170/día · Vida diaria»…). Debajo, «Resto del día» con los huecos libres y «Vence pronto» en Tareas, Gimnasio y Plata; «Pendiente · esta semana» en Hoy y Horario. Cerrado: anillo con lo que queda del bloque actual, bandeja con lo pendiente y globos al pasar el mouse. Solo se monta desde 1024 px: en el teléfono no pide datos de más. «Buscar… Ctrl K» abre Registrar mientras no exista la paleta. Los pagos de «Pendiente» quedan fuera: el modelo no tiene pagos con fecha.
- [x] Tema oscuro, claro o sistema, leyendo `profiles.theme` (28-oct-2026, `src/lib/theme.ts`): se aplica en `<html data-theme>` y en la barra del navegador, se elige en Ajustes (se guarda al tocarlo) y el navegador recuerda el último para no parpadear al abrir. Probado en el teléfono el 29-oct.
- [x] **Tema claro** (29-oct-2026): tokens del paquete «Modo claro» aprobado. El fondo es gris frío y no blanco, el lima va solo como relleno (como texto se usa `accent-text`) y la línea «ahora» del horario usa el token nuevo `now`, verde oscuro con la hora en blanco. Falta verlo en el teléfono.
- [x] **Logo y animación de inicio** (30-oct-2026, paquete de marca): `LogoMark` en el menú lateral y en la entrada; `lib/splash.ts` es el `splash.js` del diseño con los colores de los tokens, una vez por pestaña, y se salta tocando la pantalla.
- [x] ~~`prefers-reduced-motion`~~: **descartado** (31-oct-2026, D35). Las animaciones no se desactivan; se quitó lo que ya lo respetaba.

## F3 · Una cosa útil por área

Antes era el Hito 2.
*Termina cuando se puede vivir un día entero dentro de la app, y cada registro
toma menos de 5 segundos (medido con cronómetro, no estimado).*

Escrita el 29-oct-2026, área por área y con un commit por área. Cerrada el
23-dic-2026.

- [x] Ajustes: nombre, moneda, zona horaria y tema. Se guarda al tocar, sin botón, con un aviso chico de «Guardado»; moneda y zona abren la hoja de la app en vez de la lista nativa de Android. La zona se elige en dos pasos (región → ciudad, con su desfase UTC), tiene buscador, ofrece la del teléfono arriba y se detecta sola la primera vez.
- [x] Presets de la primera vez, que **insertan filas**: en Plata (Ahorro agresivo, 50/30/20, Desde cero, `core/money/presets.ts`) y en Gimnasio (Cuerpo completo, Torso/Pierna, Empuje/Tirón/Pierna, `core/gym/presets.ts`). Van dentro de cada área y no en una bienvenida aparte. `profiles.onboarded_at` marca la primera vez: ahí se toma la zona horaria del dispositivo.
- [x] Plata: gasto con el teclado propio y el último sobre ya elegido (4 toques); ingreso que muestra el reparto antes de confirmar y avisa si no alcanza para los fijos; sobres con saldo, regla y barra del tope; meta por sobre; movimientos por día, con el ingreso repartido como una sola fila. Todo con Deshacer.
- [x] Tareas: crear con Enter (chips Hoy, Categoría y Alta), completar con un toque y Deshacer, editar o borrar tocándola; vistas Hoy, Semana y Por categoría (`core/tasks/group.ts`).
- [x] Horario: bloque con sus horarios y uno de los 10 colores; vista día con la línea «ahora» y vista semana (`core/schedule/day.ts`).
- [x] Gimnasio: rutinas con sus días en el Horario (D22), sesión activa a pantalla completa con la vez pasada, la carga anterior precargada, récord nuevo, descanso y calentamiento; racha; sesión libre (`core/gym/gym.ts`).
- [x] Archivar y desarchivar sobres, ejercicios y rutinas (D30). Los ejercicios se archivan desde el selector (31-oct). Los sobres además se pueden **borrar** manteniendo presionada la tarjeta, con confirmación (`lib/long-press.ts`). Lo archivado se ve en **Ajustes › Archivados**, con pestañas Sobres y Ejercicios. **Falta probarlo en el teléfono.**
- [x] **Hoy con datos reales**: tu día, qué vence (se completa ahí), gimnasio y plata. En el escritorio, dos columnas.
- [x] Estados vacío, cargando y error en cada área.
- [x] **Horario: la tira de días es un carrusel** (30-oct, `WeekStrip.tsx`): se desliza para pasar de semana, con imán; las flechas siguen.
- [x] **Plata más clara** (30-oct), tras verla en el teléfono: cada sobre muestra **«Disponible»** (lo que tiene sin pasar el tope, `core/money/balance.ts › spendable`) en vez del saldo y el tope por separado; reglas dichas en palabras («Recibe $X de cada ingreso»); antes del primer ingreso, «Así funciona» en 3 pasos y «Registrar tu primer ingreso»; el sobre se crea con solo nombre y regla, con un ejemplo en vivo de cuánto recibe, y el resto va en «Más opciones»; el gasto muestra lo disponible de cada sobre y avisa si lo deja en rojo o pasa el tope (`expenseWarning`).
- [x] **Paquete de diseño (4), Plata y stepper** (31-oct-2026). **Falta probarlo en el teléfono.**
  - **D33**: un monto fijo se completa por mes y no por ingreso. Con ingresos de a poco, el arriendo ya no se cobra en cada pago (`allocate.ts` + `balance.ts › receivedIn`).
  - La guía de la primera vez en 4 pasos reemplaza a los tres presets: cómo te entra la plata, el modelo (50/30/20, Lo fijo primero o 70/20/10), los montos que se recalculan en los dos sentidos y «Pruébalo». En el escritorio va en tres columnas. La simulación usa el mismo reparto que un ingreso de verdad (`core/money/presets.ts`). Vida diaria nace con tope igual a su monto.
  - Antes del primer movimiento, «Tus sobres están listos» muestra el reparto con los sobres de la persona y no aparecen el $0 ni la pestaña Movimientos.
  - Tarjeta de sobre: «disponible» al lado del monto y los cuatro estados (normal, cerca del tope con «Te quedan $X para N días», pasado del tope y vacío). La barra del tope es gris mientras va bien.
  - Hoja de sobre: el monto y su ejemplo en un solo bloque, «Más opciones» con resumen, solo un sobre con «Lo que sobre», Archivar como enlace. En el escritorio es una ventana de 480 px y Ctrl+Enter guarda.
  - Archivar un sobre con saldo obliga a pasar la plata a otro primero, con una transferencia («Mover $X y archivar»).
  - **Ajustes › Archivados**: buscador (`/` en el escritorio), el historial por mes con totales y «Restaurar». Se quitó la lista plegable del final de Plata.
  - Stepper: el campo se ve con borde lima y − y + se apagan al escribir; lo que se sale del rango no se guarda y avisa debajo; ↑ y ↓ en el escritorio; el peso se redondea a 0,5. Se corrigió que Esc guardaba lo que se quería cancelar.
- [x] **Paquete de diseño (5)** (31-oct-2026). **Falta probarlo en el teléfono.**
  - Archivar un ejercicio desde el selector: ⋯ con Renombrar y Archivar en el teléfono, ícono que archiva al instante en el escritorio; la fila se cierra, sale «Deshacer» y al final queda «N archivados · Ver en Ajustes». Archivados ganó la pestaña Ejercicios, con su historial por sesión y la mejor serie (`core/gym/history.ts`).
  - Borrar un sobre: mantener presionado 550 ms con un relleno rojo que recorre la tarjeta; la confirmación ofrece primero «Archivar en su lugar» (Enter) y después «Borrar para siempre»; la tarjeta se cierra antes de irse. En el escritorio, clic derecho o ⋯ abre un menú con Editar (E), Archivar (A) y Borrar… (Supr), y la confirmación es una ventana de 420 px.
  - Gasto: los chips muestran el saldo de cada sobre (en rojo si el monto no alcanza) y una línea dice cómo queda el elegido: neutra, ámbar desde el 85 % del tope, roja si queda negativo (`balance.ts › expenseStatus`). Nunca impide guardar.
  - Ctrl+Z deshace desde el toast en el escritorio.
- [x] **Paquete de diseño (6): Ajustes y Archivados en el escritorio** (31-oct-2026). Desde 1024 px, Ajustes lleva su título y la lista de secciones a la izquierda (220 px), sin el título repetido ni «← Ajustes». Archivados tiene encabezado con pestañas y buscador (que se oculta sin nada que buscar); con datos, lista e historial lado a lado si el contenido mide al menos 1100 px, y si no, el historial se abre encima. La vista vacía explica cómo archivar. El menú lateral dice «lock in» en minúsculas y marca Ajustes en lima. Notificaciones y Atajos de teclado, que el diseño pone en la lista, quedan pendientes: Atajos en F8 y Notificaciones en F9.
- [x] **Ajustes v2** (13-dic-2026, paquete `ajustes_v2_handoff`; reemplaza la vista del paquete 6). Una sección por pantalla: en el teléfono `/settings` es un índice con el estado de cada una en una línea; en el escritorio, menú de 280 px y solo la sección elegida. El marco es `SettingsLayout.tsx` y la lista, `sections.ts`. Cuenta reúne cerrar sesión y borrar la cuenta; Archivados suma las rutinas; Importar va en tres pasos con plantilla; Exportar deja elegir formato y áreas. Atajos nuevos: `?` y Ctrl `,`. Sin migración. **Falta probarlo en el teléfono.** Distinto del diseño, a propósito:
  - Conexiones sigue con los tres niveles de D39, que son los que hace cumplir la base, y no con un interruptor por área. Desconectar pide un segundo toque porque no se puede deshacer.
  - Importar no omite filas con error: no guarda nada hasta que el archivo esté bien. Deshacer no vence a las 24 horas.
  - Ctrl K sigue abriendo Registrar (D28), y las animaciones no se apagan (D35).
- [x] **Bienvenida de una cuenta nueva** (14-dic-2026, paquete `bienvenida_handoff`). Saludo, recorrido de cuatro pantallas y cierre sobre Hoy; después, la tarjeta «Primeros pasos» y un solo consejo sobre el +. Todo se puede saltar y se vuelve a abrir en **Ajustes › Ayuda**. Vive en `features/welcome/`. Migración 13. **Falta probarla con una cuenta nueva de verdad.** Distinto del diseño, a propósito:
  - Google Calendar no está entre los pasos (son 5 y no 6) y en el recorrido dice «Pronto»: la conexión todavía no existe. Lo que hay que sumar está en [`GOOGLE_CALENDAR.md`](GOOGLE_CALENDAR.md).
  - El recorrido muestra las opciones reales de Registrar (Gasto, Tarea, Serie, Ingreso) y no Bloque ni Peso.
  - «Conectar una IA» lleva a Ajustes › Conexiones, porque se conecta desde la IA y no desde Lock In.
- [x] **Revisión del código** (23-dic-2026). Cinco arreglos, con pruebas. Probados en producción por el autor y en Chrome, salvo los del ingreso, que cubren las pruebas automáticas.
  - Plata: un ingreso que ningún sobre puede recibir ya no se da por guardado, y no se reparte sin los movimientos cargados (los fijos cobraban de nuevo).
  - Hoy: cada sobre muestra lo disponible, igual que en Plata (`balance.ts › envelopeAmount`).
  - Tareas: completar una y cambiar de pantalla al tiro ya no la pierde.
  - Horario: deshacer el borrado de un bloque conserva su vigencia.
- [x] **Fase cerrada por decisión del autor** (23-dic-2026). Los 5 segundos por registro los midió el autor, y se cumplen (anotado el 24-dic). No quedó anotado el repaso de los paneles Hoy, Horario, Tareas y Plata uno por uno, ni el día entero dentro de la app.

Ctrl K con el sobre a mano, transferir entre sobres y el barrido de fin de mes
pasaron a la F8, y sumar los saldos en la base, a la F10 (23-dic-2026).

## F4 · PWA y uso de prueba

*Termina cuando la app se abrió a diario durante las dos semanas, o se entiende
por qué no.*

La PWA va aquí y no antes, a propósito: instalar una app que no hace nada es
una forma rápida de que se desinstale.

- [x] Manifest, íconos (incluido el *maskable*) y color de tema (30-oct-2026, del paquete de marca «Logo final»). El ícono de afuera es **siempre el oscuro**, sea cual sea el tema de la persona; dentro de la app el logo (`LogoMark`) sigue el tema.
- [x] Service worker: cachea la cáscara y los recursos. Es para la web y la PWA: dentro de las apps de F10b los archivos ya vienen empaquetados (D34). 03-nov: `vite-plugin-pwa` 2.0 con `registerType: 'prompt'` (aviso «Hay una versión nueva · Recargar» en `UpdatePrompt.tsx`, revisa cada hora con la app abierta), 15 archivos guardados (solo el alfabeto latino de las fuentes) y `sw.js` con `no-cache` en Vercel y nginx. Falta verlo en el teléfono. ⚠️ `npm audit` marca 10 avisos (2 bajos, 8 moderados) en `workbox-build`, que solo corre en el build sobre archivos propios: el bundle queda en 0 (`npm audit --omit=dev`). El arreglo que propone npm baja el plugin a la 1.1, que no es compatible con Vite 8; se revisa cuando salga una versión nueva de Workbox.
- [x] Instalar en el teléfono y en el computador.
- [x] **Dos semanas de uso real** (cerradas por el autor el 23-dic-2026). Anotar cada fricción en un issue, sin arreglar nada en el momento.
- [ ] Al final: recortar lo que no se usó. **Se recorta, nunca se agrega.**

## F5 · Sincronía y sin conexión

*Termina cuando las cuatro pruebas manuales pasan en el teléfono real.*

- [x] Persistir la caché de TanStack Query en IndexedDB: la app abre con los últimos datos sin señal. 03-nov: `lib/persist.ts`, una caché por cuenta, vence a los 7 días, se borra al cerrar sesión. 6 pruebas en `persist.test.ts`.
- [x] Persistir las **creaciones** pendientes y reintentarlas al volver la señal, con el aviso «pendiente de sincronizar». Editar y borrar siguen pidiendo conexión (D24). 03-nov: la cola es un outbox en IndexedDB con DLQ visible «No se pudo guardar» (D36); gastos, tareas, sesiones y series; la hora la pone el teléfono. 29 pruebas en `core/sync`, 21 en `outbox.test.ts`, 11 de textos y una de punta a punta en `App.test.tsx`.
- [ ] Refrescar al volver a la pestaña; evaluar Supabase Realtime para que el computador vea al instante lo que se anotó en el teléfono.
- [x] Pruebas manuales escritas, paso a paso: eran 7 y son 9 desde D41, en [`CORRER.md`](CORRER.md#6--probar-sin-conexión) (03-nov). Las cuatro originales más el orden sesión → series, borrar algo pendiente y el aviso al cerrar sesión.
- [x] Pasar las 9 pruebas manuales en el teléfono (24-dic-2026). En la base, cada cosa llegó una sola vez y con la hora en que se anotó.
- [x] Completar una tarea o terminar una sesión sin señal va a la cola (24-dic, D41). Antes quedaba solo en memoria y se perdía al cerrar la app. Suma las pruebas manuales 8 y 9.

## F6 · Importar y exportar

*Termina cuando se carga un mes completo de gastos desde un CSV en menos de un
minuto, y exportar e importar devuelve lo mismo.*

- [x] [`FORMATO_CSV.md`](FORMATO_CSV.md): una plantilla por área (columnas, tipos, ejemplos) **y un texto listo para pedírselo a una IA** (8-dic, versión 1 en `core/csv/format.ts`).
- [x] El lector de CSV en `core/`, puro y con pruebas (8-dic): `core/csv/parse.ts` (coma o punto y coma, comillas, BOM) y `core/csv/read.ts` (movimientos y tareas, un error en español por fila con su línea). Sin Zod: las reglas son por columna y los mensajes tenían que nombrar el dato. 9-dic: `core/csv/read-schedule.ts` (horario) y `core/csv/read-gym.ts` (rutinas y sesiones), con pruebas de ida y vuelta contra lo que exporta la app.
- [x] Pantalla de importación (8-dic, **Ajustes › Importar**, movimientos y tareas): elegir área → subir → **vista previa** con errores → confirmar. Con un error no se guarda nada; si la base falla a la mitad, se borra lo que alcanzó a entrar. 9-dic: las cinco áreas (horario, rutinas y sesiones se suman). 24-dic: probada en el teléfono con Plata (un mes de 43 movimientos y un archivo con errores). Ahí apareció que, al pasar un CSV por WhatsApp entre el teléfono y el computador, llega reescrito en GBK (el JSON llega sano): la importación lo repara (`repairEncoding`).
- [x] Deshacer una importación desde Ajustes: borra su fila de `imports` y, con ella, solo lo que trajo (8-dic, en la misma pantalla, con doble confirmación).
- [x] Exportar por área en el mismo formato, más el JSON completo (D25). 8-dic: **Ajustes › Exportar** (`/settings/export`), los archivos se arman en el navegador con la sesión de la persona; cinco CSV (movimientos, tareas, horario, rutinas, sesiones) con BOM y el JSON de las 15 tablas. 24-dic: probados en el teléfono el CSV de Plata y el JSON.
- [x] Prueba de ida y vuelta: exportar → importar en una cuenta vacía → los datos son iguales. 9-dic: `core/csv/roundtrip.test.ts`, las cinco áreas en el orden en que se importan (rutinas → horario → tareas → sesiones), comparando por nombre. 24-dic: hecha a mano con Plata y la base de verdad; los 43 movimientos volvieron iguales, con sus tildes, comillas y emojis.

## F7 · Seguridad y protección de datos

*Empieza en F1 y se cierra antes de F10.*
*Termina cuando la prueba de RLS corre en CI y pasa, y una persona con dos
cuentas no logra ver nada de la otra.*

- [x] **Prueba automatizada de RLS** con dos cuentas de prueba, para **cada tabla**: leer, insertar con un `user_id` ajeno, editar y borrar lo de otro → todo debe fallar. 28-oct: escrita (`scripts/rls-check.sql`) y pasada a mano en producción; 24-dic: corre en el CI con `scripts/rls-ci.sh`, que arma un Postgres temporal con todas las migraciones (1 s) y no necesita Docker ni claves. Son 173 pruebas desde que también revisa que `delete_my_account()` borre solo a quien la llama.
- [x] Ninguna tabla sin RLS ni sin `grant` explícito: lo revisa el bloque 1 de `scripts/rls-check.sql`, que además falla si aparece una tabla nueva sin cubrir.
- [x] *Advisors* de Supabase revisados (24-dic-2026): **0 errores**. Quedan 2 avisos de seguridad aceptados y 3 sugerencias de rendimiento.
  - `delete_my_account()` es *security definer* y la puede llamar quien tiene sesión: es a propósito. No recibe parámetros, borra solo a quien la llama, y rechaza a una IA conectada y a quien no tiene sesión.
  - *Leaked password protection* apagada: no aplica, se entra solo con Google y no hay claves (D32).
  - Tres índices sin usar (`imports`, `movements`, `tasks`): se dejan. Con una sola cuenta y pocas filas Postgres no los necesita; se revisan cuando haya uso real.
- [x] *Site URL* fijado al dominio de Vercel y registro abierto solo por Google (D32, 28-oct-2026).
- [x] **Topes por cuenta**: con el registro abierto, que una sola cuenta no pueda llenar los 500 MB del plan. 28-oct: migración `topes_por_cuenta` escrita y probada en un Postgres temporal (tope exacto, sentencias de varias filas, dos inserts a la vez, RLS sigue mandando); el mensaje «Llegaste al límite de esta cuenta» está listo en `src/lib/row-cap.ts`, para engancharlo en cada formulario de crear (F3). Aplicada el mismo día: los 14 triggers en producción, la función sin `execute` para la API y `rls-check.sql` sigue en 127/127. Números y motivo en la regla 9 de `MODELO_DATOS.md`.
- [x] Cabeceras de seguridad en `vercel.json`: CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` y anti-iframe (28-oct-2026, iguales a las de `docker/security-headers.conf`). Probado en producción: login con Google, Ajustes y guardar funcionan. Vercel agrega HSTS solo.
- [x] La caché de una cuenta se borra al cerrar sesión o al entrar otra (28-oct, `AuthProvider` + 3 pruebas).
- [x] `npm audit` sin vulnerabilidades altas. 8-dic: el bundle en 0 (`--omit=dev`); `npm audit fix` subió `cross-spawn` (crítica, solo Windows) y `terser`. Quedan 4 moderadas de desarrollo en `workbox-build` (ver F4).
- [x] **Borrar mi cuenta** desde Ajustes, con **doble confirmación** (D30): primero se ofrece exportar y se avisa qué se pierde, después se escribe «BORRAR». 8-dic: migración 11 `borrar_mi_cuenta` (función `delete_my_account()`, borra solo a quien la llama; probada en un Postgres temporal con dos cuentas y aplicada el mismo día) y la pantalla `/settings/delete-account`, que después cierra la sesión y limpia el teléfono. 24-dic: probado en producción con una segunda cuenta; la del autor siguió intacta.
- [x] Que un CSV no pueda colar fórmulas al exportarlo (`=`, `+`, `-`, `@` al inicio de una celda): salen con un apóstrofo adelante (`core/csv/csv.ts`, 8-dic). La importación tiene que quitarlo.

## F8 · Profundidad, según el uso

Antes era el Hito 3.
**El orden lo decide lo que efectivamente se esté abriendo en F4**, no esta
lista. Nada de aquí es bloqueante: son mejoras a algo que ya funciona.

| | Tarea | Detalle | Prio |
|:---:|---|---|:---:|
| ✅ | **Gimnasio v2** (26-nov) | Paquete de diseño `gimnasio_v2_handoff`, pedido en [`BRIEF_GIMNASIO.md`](BRIEF_GIMNASIO.md), D37. Hecho: migración 10 (aplicada el 26-nov), lógica en `core/gym/v2.ts` con pruebas, sesión con casillas de calentamiento y efectivas, descanso con agua, plan de hoy (arrastrar, saltar, reemplazar), corregir serie, terminar con confirmación y animación, resumen con «Actualizar rutina» y «Guardar como rutina», panel nuevo (semana, peso corporal, Rutinas · Historial · Progreso, primera vez), hoja de rutina con arrastre, selector con sugerencias y «Crear ejercicio», Ajustes › Gimnasio. Escritorio (26-nov, `GymDesktop.tsx` y `RoutinesDesktop.tsx`): pestaña Tablero (hoy, 4 números, progreso grande, calendario, tus ejercicios, sesión elegida, peso corporal, series por semana) y pestaña Rutinas (tabla de lectura → «Editar» con arrastre, − y +, agregar o crear ejercicios); en el escritorio no se empiezan sesiones. **Revisado por el autor el 8-dic** | 🔴 |
| ⬜ | Historial del gimnasio de más de 120 días | Hoy el panel, el historial y el resumen traen solo 120 días (y hasta 1000 series). Paginar las consultas cuando haya más de 4 meses de datos. El gráfico de un ejercicio ya trae todo | 🟢 |
| 🚧 | **Google Calendar en las dos direcciones** (D38, 8-dic) | Diseño completo en [`GOOGLE_CALENDAR.md`](GOOGLE_CALENDAR.md); 9-dic, la lógica pura en `core/calendar/`. Pedido del autor: el Horario se escribe en un calendario «Lock In» de su Google, sus eventos personales aparecen en Hoy y Horario, y los cambios de la serie hechos en Google vuelven. Pasos C0–C7; la verificación de Google (C7) va junto con la F11 y necesita la política de privacidad. Adelantada el 8-dic: va en el paso 6 de «Lo que toca ahora», sin esperar el fin de la F4 | 🟡 |
| ✅ | **Servidor MCP** (D39, 8-dic; v1.2 y MCP local funcionando el 9-dic, la Edge Function queda en pausa a propósito) | Pedido del autor: que cada persona conecte su propia IA (Claude, ChatGPT…) a su Lock In. Edge Function con MCP por HTTP; entra con OAuth y una pantalla de permiso en la app, con el token de la persona, así que RLS y los topes siguen mandando. v1 solo lee y crea, como D24: resumen de Hoy, sobres con su disponible, tareas, horario de un día y progreso del gimnasio; crear gasto, tarea y sesión con series. Diseño y pasos M0–M6 en [`MCP.md`](MCP.md) | 🟡 |
| ✅ | Reparto al ingresar plata | Las tres perillas del sobre en la interfaz. Hecho en la F3 (hoja del sobre con fijo/porcentaje, `IncomeForm` con `allocateIncome`). Verificado en el código el 9-dic: la fila había quedado sin marcar | 🟡 |
| ✅ | Topes con reinicio | Cuánto queda del período, calculado (D6). Hecho en la F3: tope mensual en el sobre, consumo del mes con `spentIn` y estado con `capStatus` en Plata y Hoy. Verificado en el código el 9-dic: la fila había quedado sin marcar | 🟡 |
| ⬜ | Ctrl K eligiendo el sobre a mano | Escribir el gasto completo en el escritorio (D28). Hoy Ctrl K abre Registrar. Viene de la F3; espera a que el autor lo pida | 🟢 |
| ⬜ | Transferir entre sobres | El modelo lo tiene (`kind = 'transfer'`); en la interfaz solo existe al archivar un sobre con saldo. Viene de la F3; espera a que el autor lo pida | 🟢 |
| ⬜ | Barrido de fin de mes | Pregunta una vez por sobre y mes, recuerda la respuesta en `period_closures` y se puede deshacer | 🟢 |
| ⬜ | Metas con ritmo | Cuánto falta y a qué ritmo (D21) | 🟢 |
| ✅ | Rutinas y racha | Rutinas configurables; racha sobre los días que tocaba (D22). Hecho en la F3 y el Gimnasio v2 (`streakDays`, `weekStrip`). Verificado en el código el 9-dic: la fila había quedado sin marcar | 🟢 |
| 🚧 | **Dashboards con historial por mes** | Pedido del autor: en el gimnasio, peso y repeticiones del mes pasado contra este; en la plata, gastos de meses anteriores y los sobres archivados con el estado en que quedaron. 9-dic: los cálculos están en `core/money/monthly.ts` (resumen por mes, cambio en puntos base, «a esta altura del mes pasado») y `core/gym/monthly.ts` (cada ejercicio este mes contra el anterior, resumen del mes); el estado de un sobre archivado ya estaba (`envelopeTotals`). **Faltan las pantallas, que se diseñan con el autor** | 🟡 |
| ✅ | Vista semana | El horario completo de un vistazo. Hecho en la F3: Horario › Semana. Verificado en el código el 9-dic: la fila había quedado sin marcar | 🟢 |
| ✅ | Medidas corporales | Peso y medidas en el tiempo. Hecho en el Gimnasio v2: peso corporal con nota (`BodyWeightSheet`), que es lo que guarda `body_measurements`. Verificado en el código el 9-dic: la fila había quedado sin marcar | 🟢 |
| ⬜ | Ctrl K con palabras clave | «uber» → Transporte. Solo si el uso lo pide (D28) | 🟢 |
| ⬜ | Exportar a PDF | Resumen imprimible con `window.print()` (D25) | 🟢 |
| ⬜ | Widget en la pantalla de inicio | «Disponible hoy» o el bloque que sigue, sin abrir la app. Solo existe con la app de Capacitor (F10b) y es código nativo aparte, en Kotlin (D34) | 🟢 |
| ✅ | **Ajustes › Atajos de teclado** | Pedido del autor (31-oct): la sección que el paquete de diseño (6) pone en la lista de Ajustes. Muestra los atajos que ya existen: 1–5 (áreas), N (registrar), `[` (menú lateral), Ctrl K, `?` y Ctrl `,` (13-dic), `/` (buscar en Archivados), Ctrl+Z (deshacer), Ctrl+Enter (guardar un sobre) y E/A/Supr en el menú de un sobre. 9-dic: `/settings/shortcuts`, solo en la lista del escritorio (en el teléfono no hay teclado). La lista es a mano: un atajo nuevo se suma ahí | 🟡 |

## F9 · Notificaciones (prueba de concepto)

*Opcional (D26).* Solo sigue si el primer paso funciona y las alarmas del
teléfono no alcanzan.

- [ ] Una notificación de prueba llega al teléfono con la PWA instalada. Si la app de Capacitor (F10b) ya existe, se prueban primero las **locales**: se programan en el teléfono, sin servidor (nota en D26).
- [ ] Recién si funciona: tabla `push_subscriptions`, la Edge Function que envía y `pg_cron` que la llama.
- [ ] Qué avisar, en una lista corta y apagable: tarea que vence hoy, toca entrenar, tope al 85 %.
- [ ] **Ajustes › Notificaciones**: pedido del autor (31-oct). Es la sección que el paquete de diseño (6) pone en la lista de Ajustes, donde se prenden y apagan los avisos de arriba. Entra junto con ellos, no antes: una sección sin avisos detrás sería un interruptor que no hace nada.

## F10 · Revisión de arquitectura y buenas prácticas

- [ ] Reescribir [`ARQUITECTURA.md`](ARQUITECTURA.md) explicando **cada parte, cómo se conecta y por qué es así**: base → RLS → cliente → caché → pantallas → `core/`.
- [ ] Sumar los saldos en la base: hoy el navegador pide todos los movimientos de a 1.000 y los suma. Con años de uso conviene una vista (una migración). Viene de la F3.
- [ ] `core/` sigue puro y con pruebas; cobertura de `core/` sobre 90 %.
- [ ] Revisar `DECISIONES.md`: si alguna quedó vieja, se marca como reemplazada, no se borra.
- [ ] Accesibilidad: contraste AA (ya viene en los tokens), foco visible, navegación con teclado en el escritorio.
- [ ] Lighthouse en el teléfono: rendimiento, PWA y accesibilidad sobre 90.

## F10b · Las apps: Tauri en el PC y Capacitor en el teléfono

*Decidida en D34. Termina cuando Lock In se instala desde la Play Store y desde
un instalador en el PC, se entra con Google sin ver una página de Google en el
teléfono, y abre sin señal.*

Envuelven el mismo `dist/` de Vite: el código de las pantallas no cambia. Los
archivos van **dentro de la app**, no se cargan desde Vercel (D34). Cada
instalación (Rust, CLI de Tauri, Capacitor, Android Studio) se hace con OK
explícito del autor.

**Lo común**

- [ ] `src/lib/native.ts`: sabe si corre en la web, en Tauri o en Capacitor. Fuera de ahí nadie pregunta por la plataforma.
- [ ] La CSP de `vercel.json` repetida como `<meta>` en `index.html`, porque las cabeceras de Vercel no viajan dentro de las apps.
- [ ] El login con un camino por plataforma: Google bloquea el login dentro de un WebView (`disallowed_useragent`). La web sigue con PKCE (D32).

**PC · Tauri** 🟡

- [ ] Instalar Rust y el CLI de Tauri. Crear `src-tauri/` con la ventana, el nombre y el ícono del paquete de marca.
- [ ] Login: se abre el navegador del sistema **solo para entrar** y vuelve por `lockin://`. La URL de retorno se agrega en Supabase.
- [ ] Instaladores: `.AppImage` y `.deb` en Linux; `.msi` o `.exe` se arman en Windows (decidir dónde: otra máquina o un runner de Windows, sin romper D15).
- [ ] 🟢 Actualizaciones con el *updater* de Tauri, firmadas.

**Teléfono · Capacitor** 🔴

- [ ] Instalar `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` y Android Studio con el SDK. `cap add android` deja el proyecto en `android/`; el flujo es `npm run build` → `cap sync` → Android Studio.
- [ ] Ícono adaptable y pantalla de inicio desde el paquete de marca.
- [ ] Login nativo: cliente Android en Google Cloud con la huella de la firma, registrado en Supabase; el plugin de Google entrega el token y entra con `supabase.auth.signInWithIdToken`.
- [ ] Botón atrás de Android: cierra la hoja abierta o vuelve a Hoy, no sale de la app.
- [ ] Barra de estado del color del tema (StatusBar) y el teclado con el plugin Keyboard, en vez de los arreglos de `interactive-widget`.
- [ ] Hápticos (Haptics) donde hoy hay `navigator.vibrate`: mantener presionado un sobre, completar una tarea, récord nuevo.
- [ ] La llave de firma (*keystore*) fuera del repo y respaldada: perderla significa no poder actualizar la app. Se usa *Play App Signing*.

**Play Store**

- [ ] Cuenta de desarrollador (US$25, una vez).
- [ ] Ficha: descripción, capturas, clasificación de contenido, la sección de seguridad de datos y la **política de privacidad** (se adelanta de F11).
- [ ] Prueba cerrada con **12 personas durante 14 días**, que Google exige a las cuentas nuevas antes de publicar. Se arma la lista antes de empezar.

## F11 · Publicación del servicio

Antes era «Publicación forkeable»: cambió con D32. Lock In ya no se monta por
copia; hay una sola instancia y se abre a todos.
*Termina cuando una persona que no conoce el proyecto entra con Google, instala
la PWA y la usa sin preguntar nada, y el servicio cumple la ley de datos
personales.*

- [ ] **Política de privacidad y términos de uso**, en la app y enlazados en la pantalla de consentimiento de Google. Exigidos por la Ley 21.719 y por Google para publicar. 9-dic: borrador en [`PRIVACIDAD.md`](PRIVACIDAD.md), con los campos que faltan entre corchetes (responsable, correo, región de Supabase, retención de respaldos). Falta que el autor lo revise y llevarlo a una ruta pública de la app.
- [ ] **Revisar quién puede entrar hoy** (Google Auth Platform › Público): el 24-dic entró una segunda cuenta sin que el autor la agregara a los usuarios de prueba. Puede que ya estuviera en la lista, que la app esté publicada o que Google no aplique la lista a un inicio de sesión básico.
- [ ] **Rotar el secreto de Google** (el del 28-oct quedó expuesto) y **publicar la app** en Google Cloud: sale del modo Prueba y entra cualquier cuenta.
- [ ] Repetir el login con la **PWA instalada** en Android y con las dos apps de F10b.
- [ ] Pasar la app de la prueba cerrada a **producción** en la Play Store y subir los instaladores del PC a GitHub Releases.
- [ ] `README.md` con capturas y un GIF de registrar un gasto.
- [ ] Guía corta de uso: entrar, instalar (Play Store, instalador del PC o PWA) y armar el primer día.
- [ ] Revisión de secretos sobre todo el historial (`npm run check:secrets`).
- [ ] Plantillas de issue (bug, idea) y `CONTRIBUTING.md` con el flujo de [`CORRER.md`](CORRER.md).

## F12 · Prueba final y cierre

- [ ] Una semana de uso con la versión publicada; cada bug es un issue.
- [ ] Repaso de las decisiones abiertas: cada una queda tomada o explícitamente aplazada.
- [ ] Etiquetar `v1.0.0` y escribir el `CHANGELOG.md`.

---

## F13 · Lock In Pro (después de la v1)

*Decidida en D40. Todo lo de F0–F12 es gratis. Pro suma lo que Lock In te
dice de tus datos; nunca cobra por registrar, por ver el historial ni por
exportar o borrar la cuenta.*

Aún sin diseño. Falta además algo que haga que la gente realmente quiera
pagar: se piensa más adelante.

- [ ] **Análisis que cruza las áreas**: lo que solo Lock In puede ver, porque tiene la plata, el gimnasio, las tareas y el horario juntos («las semanas que entrenas 3 veces completas más tareas»). Resumen semanal o mensual con una sola sugerencia.
- [ ] **Proyecciones de plata**: cuándo se acaba un sobre a este ritmo, cuándo se llega a una meta y un simulador de «qué pasa si…» con el reparto real.
- [ ] Todo con reglas propias en `core/`, sin IA (no reabre «IA integrada» de [`PLAN.md`](PLAN.md)).
- [ ] Antes de cobrar: pasarela (en la Play Store manda Google Play Billing; en la web y el PC hay que elegir una que funcione desde Chile), quién es Pro lo marca solo el servidor por webhook y lo hace cumplir la base, y la parte tributaria (boletas).

## Ideas sin fase

Valen la pena, pero todavía no tienen lugar. Se suben a una fase cuando haga
falta.

| Idea | Por qué |
|---|---|
| **Pipeline en orden** (verificar → migrar → publicar) | Hoy Vercel, Supabase y el CI corren en paralelo al hacer push y el CI no frena nada. Que la migración y el deploy salgan de GitHub Actions solo si pasan las pruebas, más la prueba de RLS contra Supabase local. Pendiente hasta que haya usuarios (28-oct) y resolver el runner |
| **Dependabot** | Alertas y PR semanales de parches agrupados. Hoy las alertas están apagadas en GitHub |
| **Supabase local con Docker** (`supabase start`) | Que `npm run dev` no escriba en producción y probar migraciones y RLS antes del push (revisa D27) |
| **Respaldo semanal automático** con `supabase db dump` | El plan Free no deja bajar sus respaldos. Puede ir en el runner propio con una tarea programada |
| **Pruebas de punta a punta** (Playwright) del flujo de 5 segundos | Que nadie rompa la regla principal sin enterarse. Requiere instalar el navegador de pruebas |
| **Cuotas del plan Free** a la vista | 500 MB de base y 50.000 usuarios activos al mes sobran, pero conviene saber dónde mirarlo |
| **Dependabot sin `pull_request`** | Mantener las dependencias al día sin romper D15 |
| **Copia automática semanal en Google Drive** (8-dic) | Interruptor en Ajustes que sube el JSON de exportar a una carpeta «Lock In» con el permiso `drive.file` (solo ve lo que Lock In creó). Drive como almacenamiento principal se descartó: rompe RLS, el MCP y la sincronía, y la base no es el cuello de botella. Candidata a Pro (D40) |
| **Informe mensual por correo** (8-dic) | Un resumen en PDF que llega solo. Candidata a Pro (D40) |
| **Mensajes de error con código**, como en el diseño | Un usuario puede reportar «LI-MOV-03» y se sabe dónde buscar |

## Lo que nunca entra aquí

**Fuera de alcance** ([`PLAN.md`](PLAN.md)) no entra a esta hoja sin una
decisión explícita, y esa decisión se escribe en
[`DECISIONES.md`](DECISIONES.md). Si al mes la app no se abre a diario, el
problema no se arregla con una tarea más.
