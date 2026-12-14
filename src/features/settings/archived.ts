import { useExercises, useRoutines } from '@/features/gym/gym'
import { useEnvelopes } from '@/features/money/money'

/** Cuántos sobres, ejercicios y rutinas hay archivados, para el índice y el menú. */
export function useArchivedCount(): number {
  const sobres = useEnvelopes().data ?? []
  const ejercicios = useExercises().data ?? []
  const rutinas = useRoutines().data?.routines ?? []
  return [...sobres, ...ejercicios, ...rutinas].filter((e) => e.archived_at !== null).length
}
