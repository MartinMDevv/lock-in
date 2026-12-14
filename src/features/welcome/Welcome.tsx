import { useEffect, useId, useRef, useState } from 'react'
import { AREAS } from '@/components/layout/areas'
import { Button } from '@/components/ui/Button'
import { LogoMark } from '@/components/ui/LogoMark'
import { IconoCheck, IconoIzquierda } from '@/components/ui/icons'
import { useProfile } from '@/features/settings/profile'
import { WelcomeArt } from './WelcomeArt'

const PANTALLAS = [
  {
    titulo: 'Todo lo de hoy, en una pantalla',
    texto:
      'Hoy junta tu horario, lo que vence, qué toca en el gimnasio y cuánto te queda. Es lo primero que ves al abrir.',
  },
  {
    titulo: 'Cuatro áreas, siempre a mano',
    texto:
      'Horario, Tareas, Gimnasio y Plata están siempre en el menú. Gimnasio y Plata te explican lo suyo la primera vez que entras.',
  },
  {
    titulo: 'Anota en segundos',
    texto: 'El botón + registra un gasto, una tarea, una serie o un ingreso desde cualquier área.',
  },
  {
    titulo: 'Trae lo que ya tienes',
    texto: 'Importa un CSV de otra app o conecta una IA. Todo es opcional y se cambia en Ajustes.',
  },
] as const

const IDEAS = [
  { titulo: 'Hoy es tu inicio', texto: 'Lo que toca, lo que vence y cuánto te queda, apenas abres.' },
  {
    titulo: 'El + anota lo que sea',
    texto: 'Un gasto, una tarea, una serie o un ingreso. En el computador, la tecla N.',
  },
  { titulo: 'Conecta cuando quieras', texto: 'Importar y las IA te esperan en Hoy y en Ajustes. Nada es obligatorio.' },
] as const

const SALUDO = 0
const CIERRE = PANTALLAS.length + 1

/**
 * La primera vez que alguien abre Lock In: un saludo, cuatro pantallas y un
 * cierre. Se puede saltar en cualquier momento (también con Esc o con atrás
 * en Android) y siempre termina en Hoy.
 *
 * Va sobre un <dialog> nativo, como las hojas: en el teléfono ocupa toda la
 * pantalla y en el escritorio es una ventana de 1040 × 620 sobre Hoy, con la
 * ilustración a la izquierda. Se monta solo mientras está abierta.
 */
export function Welcome({ startAt, onDone }: { startAt: 'hello' | 'tour'; onDone: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const tituloId = useId()
  const [paso, setPaso] = useState(startAt === 'tour' ? 1 : SALUDO)
  const nombre = useProfile().data?.display_name?.split(/\s+/)[0]

  useEffect(() => {
    const d = dialog.current
    if (d && !d.open) d.showModal()
    // Sin esto el foco cae en el primer botón, que es «Saltar».
    d?.focus({ preventScroll: true })
    document.documentElement.style.overflow = 'hidden'
    return () => void (document.documentElement.style.overflow = '')
  }, [])

  const pantalla = PANTALLAS[paso - 1]
  const esSaludo = paso === SALUDO
  const esCierre = paso === CIERRE

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-labelledby={tituloId}
      onCancel={(e) => {
        e.preventDefault()
        onDone()
      }}
      className="settings-fade m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-bg p-0 text-ink outline-none backdrop:bg-scrim lg:m-auto lg:h-155 lg:max-h-[94dvh] lg:w-260 lg:max-w-[94vw] lg:rounded-[28px] lg:border lg:border-line lg:bg-surface-sheet lg:shadow-popover"
    >
      <div className="flex h-full flex-col lg:flex-row">
        {/* La ilustración, solo en el escritorio: en el teléfono va sobre el texto. */}
        <div className="hidden w-[46%] shrink-0 place-items-center overflow-hidden border-r border-line bg-bg lg:grid">
          {pantalla ? (
            <div className="scale-115">
              <WelcomeArt key={paso} step={(paso - 1) as 0 | 1 | 2 | 3} />
            </div>
          ) : (
            <LogoMark key={paso} className={`size-44 ${esSaludo ? 'gym-pop' : ''}`} />
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col px-6 pt-[env(safe-area-inset-top)] pb-[calc(24px+env(safe-area-inset-bottom))] lg:px-10 lg:pt-8 lg:pb-9">
          <div className="flex h-15 shrink-0 items-center justify-between lg:h-10">
            {esCierre ? (
              <button
                type="button"
                aria-label="Volver a la última pantalla"
                onClick={() => setPaso(paso - 1)}
                className="-ml-3 grid size-12 place-items-center text-[22px] text-ink-muted lg:hidden"
              >
                <IconoIzquierda />
              </button>
            ) : (
              <span className="text-body-sm text-ink-muted lg:hidden">
                {pantalla && `Lock In · ${paso} de ${PANTALLAS.length}`}
              </span>
            )}
            <span className="hidden text-body-sm text-ink-muted lg:block">
              {esSaludo ? 'Bienvenida' : esCierre ? 'Listo' : `${paso} de ${PANTALLAS.length}`}
            </span>
            {!esCierre && (
              <button
                type="button"
                onClick={onDone}
                // En el teléfono el saludo ya trae «Explorar por mi cuenta».
                className={`h-10 items-center gap-2 rounded-lg border border-line px-3.5 text-body-sm font-medium text-ink-muted hover:border-line-strong hover:text-ink ${
                  esSaludo ? 'hidden lg:flex' : 'flex'
                }`}
              >
                Saltar
                <kbd
                  aria-hidden="true"
                  className="hidden rounded-[5px] border border-line-strong bg-bg px-1.5 font-mono text-[11px] lg:block"
                >
                  Esc
                </kbd>
              </button>
            )}
          </div>

          {/* Si la pantalla es baja, esto se desplaza y los botones quedan siempre a la vista. */}
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="flex min-h-full flex-col justify-center gap-7 py-3 max-lg:[@media(max-height:700px)]:gap-4">
              {esSaludo && <Saludo nombre={nombre} tituloId={tituloId} />}
              {pantalla && (
                <>
                  <div className="grid shrink-0 place-items-center lg:hidden">
                    <WelcomeArt key={paso} step={(paso - 1) as 0 | 1 | 2 | 3} />
                  </div>
                  <div key={paso} className="settings-in flex flex-col gap-2.5 lg:gap-3.5">
                    <h2
                      id={tituloId}
                      className="text-[28px] leading-[1.15] font-semibold tracking-[-0.03em] lg:text-[36px]"
                    >
                      {pantalla.titulo}
                    </h2>
                    <p className="text-body text-ink-muted lg:text-lg lg:leading-7">{pantalla.texto}</p>
                  </div>
                </>
              )}
              {esCierre && <Cierre nombre={nombre} tituloId={tituloId} />}
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-4 pt-3 lg:flex-row lg:items-center lg:gap-2.5">
            <Puntos paso={paso} onPick={setPaso} />
            {esSaludo && (
              <div className="flex flex-col gap-2.5 lg:flex-row-reverse">
                <Button variant="primary" className={GRANDE} onClick={() => setPaso(1)}>
                  Ver cómo funciona
                </Button>
                <Button className={`${GRANDE} border-line-strong! bg-transparent! lg:hidden`} onClick={onDone}>
                  Explorar por mi cuenta
                </Button>
              </div>
            )}
            {pantalla && (
              <div className="flex gap-2">
                <Button className={`${GRANDE} border-line-strong! bg-transparent!`} onClick={() => setPaso(paso - 1)}>
                  Atrás
                </Button>
                <Button variant="primary" className={`${GRANDE} flex-1`} onClick={() => setPaso(paso + 1)}>
                  Siguiente
                </Button>
              </div>
            )}
            {esCierre && (
              <div className="flex flex-col gap-2.5 lg:flex-row-reverse">
                <Button variant="primary" className={GRANDE} onClick={onDone}>
                  Ir a Hoy
                </Button>
                <Button variant="ghost" className={GRANDE} onClick={() => setPaso(1)}>
                  Ver el recorrido de nuevo
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </dialog>
  )
}

const GRANDE = 'h-14! rounded-[14px]! px-5! text-body! lg:h-13!'

/** En el teléfono, uno por pantalla del recorrido; en el escritorio también el saludo y el cierre. */
function Puntos({ paso, onPick }: { paso: number; onPick: (i: number) => void }) {
  const enRecorrido = paso !== SALUDO && paso !== CIERRE
  return (
    <div className={`justify-center lg:flex lg:flex-1 lg:justify-start ${enRecorrido ? 'flex' : 'hidden'}`}>
      {Array.from({ length: CIERRE + 1 }, (_, i) => (
        <button
          key={i}
          type="button"
          aria-label={i === SALUDO ? 'Saludo' : i === CIERRE ? 'Cierre' : `Pantalla ${i}`}
          aria-current={i === paso ? 'step' : undefined}
          onClick={() => onPick(i)}
          // El punto mide 8 px; el botón, más, para poder tocarlo.
          className={`h-8 items-center px-0.75 ${i === SALUDO || i === CIERRE ? 'hidden lg:flex' : 'flex'}`}
        >
          <span
            className={`h-2 rounded-full transition-[width,background-color] duration-260 ease-out ${
              i === paso ? 'w-6 bg-accent' : 'w-2 bg-line-strong'
            }`}
          />
        </button>
      ))}
    </div>
  )
}

function Saludo({ nombre, tituloId }: { nombre: string | undefined; tituloId: string }) {
  return (
    <>
      <LogoMark className="gym-pop size-21 lg:hidden" />
      <div className="welcome-rise flex flex-col gap-3" style={{ animationDelay: '140ms' }}>
        <p className="text-[15px] font-semibold text-accent-text lg:text-body">{nombre ? `Hola, ${nombre}` : 'Hola'}</p>
        <h2 id={tituloId} className="text-[34px] leading-[1.1] font-semibold tracking-[-0.03em] lg:text-display">
          Te damos la bienvenida a Lock In
        </h2>
        <p className="text-[17px] leading-6.5 text-ink-muted lg:text-lg lg:leading-7">
          Tu horario, tus tareas, el gimnasio y la plata en un solo lugar. Te mostramos cómo se usa en cuatro pantallas.
          Nada de esto es obligatorio.
        </p>
      </div>
      <ul className="welcome-rise flex flex-wrap gap-2 lg:hidden" style={{ animationDelay: '260ms' }}>
        {AREAS.filter((a) => a.to !== '/').map(({ to, etiqueta, Icono }) => (
          <li
            key={to}
            className="flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[13px] text-ink-muted"
          >
            <Icono className="text-sm text-accent-text" />
            {etiqueta}
          </li>
        ))}
      </ul>
    </>
  )
}

/** Quieta a propósito: es para leerla, no para mirarla. */
function Cierre({ nombre, tituloId }: { nombre: string | undefined; tituloId: string }) {
  return (
    <>
      <LogoMark className="size-22 lg:hidden [@media(max-height:700px)]:size-10" />
      <div className="flex flex-col gap-2">
        <p className="text-[15px] font-semibold text-accent-text lg:text-body">{nombre ? `Listo, ${nombre}` : 'Listo'}</p>
        <h2 id={tituloId} className="text-[32px] leading-[1.1] font-semibold tracking-[-0.03em] lg:text-display">
          Ya sabes lo básico
        </h2>
      </div>
      <ul className="flex flex-col gap-4.5">
        {IDEAS.map((i) => (
          <li key={i.titulo} className="flex items-start gap-3.5">
            <span className="mt-px grid size-7 shrink-0 place-items-center rounded-full bg-accent text-sm text-accent-ink">
              <IconoCheck strokeWidth={3} />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-body font-semibold lg:text-lg">{i.titulo}</span>
              <span className="text-body-sm text-ink-muted lg:text-[15px]">{i.texto}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}
