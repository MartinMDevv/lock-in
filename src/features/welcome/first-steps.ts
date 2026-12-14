import type { ComponentType, SVGProps } from 'react'
import { IconoGimnasio, IconoIA, IconoPlata, IconoSubir, IconoTareas } from '@/components/ui/icons'
import { stepsProgress } from '@/core/welcome/steps'
import type { StepId, StepsProgress } from '@/core/welcome/steps'
import { useRoutines } from '@/features/gym/gym'
import { useEnvelopes } from '@/features/money/money'
import { useConnections } from '@/features/settings/connections'
import { useImports } from '@/features/settings/import'
import { useHasTasks } from '@/features/tasks/tasks'

interface Step {
  title: string
  sub: string
  doneSub: string
  Icono: ComponentType<SVGProps<SVGSVGElement>>
  /** El título y la explicación de su hoja. */
  sheetTitle: string
  body: string
  /** A dónde ir si ya está hecho. */
  to: string
  toLabel: string
}

export const STEPS: Record<StepId, Step> = {
  import: {
    title: 'Traer datos de otra app',
    sub: 'Importa un CSV de Excel, Sheets u otra app',
    doneSub: 'Ya importaste algo',
    Icono: IconoSubir,
    sheetTitle: 'Traer datos de otra app',
    body: 'Si ya anotabas en Excel, Sheets u otra app, impórtalo en tres pasos.',
    to: '/settings/import',
    toLabel: 'Ir a Importar',
  },
  ai: {
    title: 'Conectar una IA',
    sub: 'Pregúntale por tu día o pídele que anote',
    doneSub: 'Conectada',
    Icono: IconoIA,
    sheetTitle: 'Conectar una IA',
    body: 'Conecta Claude u otra IA para preguntarle por tu día o pedirle que anote por ti, desde el chat que ya usas.',
    to: '/settings/connections',
    toLabel: 'Ver Conexiones',
  },
  task: {
    title: 'Anotar tu primera tarea',
    sub: 'Las de hoy aparecen en Qué vence',
    doneSub: 'Anotada',
    Icono: IconoTareas,
    sheetTitle: 'Tu primera tarea',
    body: 'Escribe algo que tengas pendiente. Si es para hoy, aparece en Qué vence; las demás, en Tareas.',
    to: '/tasks',
    toLabel: 'Ir a Tareas',
  },
  routine: {
    title: 'Armar una rutina',
    sub: 'Con plantillas, en un minuto',
    doneSub: 'Rutina lista',
    Icono: IconoGimnasio,
    sheetTitle: 'Armar una rutina',
    body: 'Gimnasio funciona con rutinas: eliges ejercicios y series, y en la sesión solo tocas «Listo».',
    to: '/gym',
    toLabel: 'Ir a Gimnasio',
  },
  envelopes: {
    title: 'Crear tus sobres',
    sub: 'Para saber cuánto te queda en el mes',
    doneSub: 'Sobres creados',
    Icono: IconoPlata,
    sheetTitle: 'Crear tus sobres',
    body: 'Un sobre es lo que quieres gastar en algo durante el mes. Elige con cuáles partir.',
    to: '/money',
    toLabel: 'Ir a Plata',
  },
}

export const STEP_GROUPS: readonly { title: string; ids: readonly StepId[] }[] = [
  { title: 'Conecta lo que ya usas', ids: ['import', 'ai'] },
  { title: 'Empieza a usarla', ids: ['task', 'routine', 'envelopes'] },
]

/**
 * Cuáles están hechos, calculado de los datos (regla 4): nada se guarda. Lo
 * archivado también cuenta: quien archivó su rutina ya sabe armar una.
 */
export function useFirstSteps(): StepsProgress & { done: Record<StepId, boolean>; isLoading: boolean } {
  const importaciones = useImports()
  const conexiones = useConnections()
  const tareas = useHasTasks()
  const rutinas = useRoutines()
  const sobres = useEnvelopes()
  const done = {
    import: (importaciones.data?.length ?? 0) > 0,
    ai: (conexiones.data?.length ?? 0) > 0,
    task: tareas.has,
    routine: (rutinas.data?.routines.length ?? 0) > 0,
    envelopes: (sobres.data?.length ?? 0) > 0,
  }
  return {
    ...stepsProgress(done),
    done,
    // isLoading y no isPending: sin señal hay que mostrar igual lo que se sepa.
    isLoading: [importaciones, conexiones, tareas, rutinas, sobres].some((q) => q.isLoading),
  }
}
