# Política de privacidad y términos de uso (BORRADOR)

> **Borrador del 9-dic-2026, sin publicar.** Lo revisa el autor antes de que
> entre a la app (F11). Los campos entre `[corchetes]` faltan por completar y
> las notas «Para el autor» se borran al publicar. Es la base que piden la
> verificación de Google (paso C7 de [`GOOGLE_CALENDAR.md`](GOOGLE_CALENDAR.md))
> y el MCP abierto a otras personas (M6 de [`MCP.md`](MCP.md)). No es asesoría
> legal: si Lock In empieza a cobrar (D40), conviene que la lea un abogado.

---

## Política de privacidad

**Última actualización:** [fecha de publicación]

Lock In es una app personal para ordenar tu horario, tus tareas, tu
entrenamiento y tu plata en un solo lugar. Esta política explica qué datos
guarda, para qué, quién más los toca y cómo los sacas o los borras. Se rige
por la ley chilena de protección de datos personales (Ley 19.628, modificada
por la Ley 21.719).

### Quién es responsable

[Nombre del responsable], en Chile. Contacto: [correo de contacto].

> Para el autor: un correo propio del proyecto (no el personal) evita
> publicar tu dirección. Ese correo es el que va también en la pantalla de
> consentimiento de Google.

### Qué datos guarda

| Dato | De dónde sale | Para qué |
|---|---|---|
| Tu nombre, tu correo y tu foto de Google | Google, al entrar con tu cuenta | Identificarte y mostrar tu nombre en la app. Lock In no recibe tu contraseña de Google |
| Lo que anotas: horario, tareas, rutinas, sesiones, sobres, movimientos y medidas | Tú, o un archivo que importas | Es la app: mostrártelo y hacer las cuentas (saldos, topes, rachas, récords) |
| Tus preferencias: moneda, zona horaria, unidad de peso, tema, ajustes del gimnasio | Tú | Que la app funcione como la configuraste |
| Las IA que conectaste y qué puede hacer cada una | Tú, al aprobar una conexión | Dejar entrar solo a las que autorizaste, con el nivel que elegiste |
| [Si se activa Google Calendar] Los eventos de tus calendarios de Google, solo para leerlos | Google, con tu permiso | Mostrar tus eventos personales en Hoy y Horario. Lock In solo escribe en el calendario «Lock In» que crea |

Lock In **no** usa publicidad, analítica, cookies de seguimiento ni
herramientas que registren lo que haces en la app. No vende ni comparte tus
datos con nadie para fines comerciales.

En tu dispositivo, la app guarda el tema, si el menú lateral está abierto y
una copia de tus datos para funcionar sin conexión. Esa copia se borra al
cerrar sesión.

### Quién más los toca

Lock In funciona sobre servicios de terceros que procesan los datos solo
para que la app funcione:

| Servicio | Qué hace | Dónde |
|---|---|---|
| Supabase | La base de datos y el inicio de sesión | [Región del proyecto de Supabase] |
| Vercel | Sirve la app web | Red global |
| Google | El inicio de sesión y, si lo activas, Google Calendar | Según la política de Google |

> Para el autor: la región sale de Supabase › Project Settings › General.
> Si está fuera de Chile (lo normal), la Ley 21.719 lo trata como
> transferencia internacional: basta con decirlo aquí, como está.

**Tus datos están separados de los de las demás personas en la base**:
cada fila lleva tu identificador y la base rechaza cualquier consulta que no
sea tuya (seguridad a nivel de fila). Eso vale también para las IA
conectadas: entran con tu permiso y solo ven lo tuyo.

### IA conectadas (MCP)

Si conectas una IA (Claude, ChatGPT u otra) a tu Lock In, esa IA puede leer
y, según el nivel que elijas, anotar, editar o borrar en tu cuenta. Lo que la
IA hace después con esos datos se rige por la política de quien la ofrece,
no por esta. Puedes cambiar el nivel o quitarle el acceso cuando quieras en
**Ajustes › Conexiones**.

### Google Calendar [solo si se activa]

El uso que Lock In hace de la información recibida de las API de Google se
ajusta a la [Política de datos de usuario de los servicios de las API de
Google](https://developers.google.com/terms/api-services-user-data-policy),
incluidos los requisitos de uso limitado. En concreto: Lock In usa tus
eventos solo para mostrártelos en la app, no los usa para publicidad, no los
transfiere a terceros y ninguna persona los lee, salvo que tú lo pidas para
resolver un problema o que lo exija la ley.

### Cuánto tiempo los guarda

Mientras tengas tu cuenta. Al borrarla (**Ajustes › Borrar mi cuenta**) se
eliminan de inmediato tu perfil y todo lo que anotaste. [Las copias de
respaldo del proveedor pueden conservarlos hasta N días antes de
desaparecer.]

> Para el autor: revisar en Supabase › Database › Backups qué retención
> tiene el plan actual y escribir el número, o borrar la frase si el plan
> Free no hace respaldos.

### Tus derechos

Puedes, en cualquier momento:

- **Ver y sacar tus datos:** **Ajustes › Exportar** descarga todo en CSV
  por área o en un JSON completo.
- **Corregirlos:** se editan en la misma app.
- **Borrarlos:** **Ajustes › Borrar mi cuenta**.
- **Llevártelos a otro lado:** los CSV tienen un formato público y
  documentado.
- **Oponerte a un uso o pedir que se bloquee:** escribiendo a [correo de
  contacto].

Lo que no puedas hacer desde la app, pídelo a [correo de contacto]. La
respuesta llega dentro de los plazos que fija la ley. Si no quedas
conforme, puedes reclamar ante la Agencia de Protección de Datos Personales.

### Menores de edad

Lock In no está pensado para menores de 14 años y no les pide datos a
sabiendas.

### Cambios

Si esta política cambia en algo importante, la app lo avisa antes de que
rija. La fecha de arriba dice cuál es la versión vigente.

---

## Términos de uso

**Última actualización:** [fecha de publicación]

1. **Qué es.** Lock In es una herramienta personal y gratuita para ordenar
   tu día. Usarla significa aceptar estos términos y la política de
   privacidad de arriba.
2. **Tu cuenta.** Entras con tu cuenta de Google y eres responsable de lo
   que se haga con ella, incluidas las IA que conectes.
3. **Tus datos son tuyos.** Lock In no reclama ningún derecho sobre lo que
   anotas. Los puedes exportar o borrar cuando quieras.
4. **Uso razonable.** Cada cuenta tiene topes de filas para que nadie llene
   la base que comparten todas las personas. No se permite usar la app para
   atacarla, saltarse esos topes o entrar a datos ajenos.
5. **Sin garantías.** La app se ofrece tal como está. Se cuida que funcione
   y que tus datos estén seguros, pero puede tener errores o quedar fuera de
   servicio. Lock In no da consejos financieros ni médicos: los números de
   Plata y del Gimnasio son cuentas sobre lo que tú anotas. Exporta de vez
   en cuando si tus datos te importan.
6. **Fin del servicio.** Si Lock In deja de funcionar, se avisa con tiempo
   para que exportes tus datos.
7. **Ley aplicable.** Estos términos se rigen por las leyes de Chile.

Contacto: [correo de contacto].
