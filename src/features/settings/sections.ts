import {
  IconoApariencia,
  IconoArchivar,
  IconoAyuda,
  IconoControles,
  IconoDescargar,
  IconoEnchufe,
  IconoGimnasio,
  IconoPersona,
  IconoSubir,
  IconoTeclado,
} from '@/components/ui/icons'

/**
 * Las secciones de Ajustes (Ajustes v2, 13-dic). Esta lista es la única
 * fuente: de acá salen el índice del teléfono, el menú del escritorio y el
 * título de cada pantalla. El `id` es también la ruta: `/settings/<id>`.
 */
export const SECTIONS = [
  { id: 'account', group: 'General', label: 'Cuenta', desc: 'Tu sesión y la opción de borrar la cuenta.', Icono: IconoPersona },
  {
    id: 'preferences',
    group: 'General',
    label: 'Preferencias',
    desc: 'Tu nombre, la moneda, la zona horaria y cómo se muestran pesos y semanas.',
    Icono: IconoControles,
  },
  {
    id: 'appearance',
    group: 'General',
    label: 'Apariencia',
    desc: 'El tema de la app: oscuro, claro o el del sistema.',
    Icono: IconoApariencia,
  },
  {
    id: 'shortcuts',
    group: 'General',
    label: 'Atajos de teclado',
    desc: 'Para moverte por Lock In sin el mouse.',
    Icono: IconoTeclado,
  },
  {
    id: 'help',
    group: 'General',
    label: 'Ayuda',
    desc: 'Vuelve a ver la bienvenida y los primeros pasos.',
    Icono: IconoAyuda,
  },
  {
    id: 'gym',
    group: 'Áreas',
    label: 'Gimnasio',
    desc: 'Descanso, carga de peso y cómo se comporta la sesión.',
    Icono: IconoGimnasio,
  },
  {
    id: 'archived',
    group: 'Tus datos',
    label: 'Archivados',
    desc: 'Lo que sacaste de tus listas. Su historial se guarda y puedes restaurarlo.',
    Icono: IconoArchivar,
  },
  {
    id: 'connections',
    group: 'Tus datos',
    label: 'Conexiones',
    desc: 'Las IA que usan tu Lock In y qué puede hacer cada una.',
    Icono: IconoEnchufe,
  },
  {
    id: 'import',
    group: 'Tus datos',
    label: 'Importar',
    desc: 'Carga cualquier área desde un archivo CSV.',
    Icono: IconoSubir,
  },
  {
    id: 'export',
    group: 'Tus datos',
    label: 'Exportar',
    desc: 'Tus datos son tuyos: descárgalos en CSV o en un JSON.',
    Icono: IconoDescargar,
  },
] as const

export type Section = (typeof SECTIONS)[number]
export type SectionId = Section['id']

export const GROUPS = ['General', 'Áreas', 'Tus datos'] as const

/** La sección de una ruta, o `null` en el índice. */
export function sectionOf(pathname: string): Section | null {
  return SECTIONS.find((s) => pathname === `/settings/${s.id}`) ?? null
}
