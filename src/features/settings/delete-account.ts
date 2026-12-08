import { useMutation } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { signOutAndForget } from '@/features/auth/sign-out'
import { useUserId } from './profile'

/**
 * Borra la cuenta de quien tiene la sesión y todo lo que cuelga de ella
 * (migración 11, `delete_my_account`). La base decide a quién borrar con el
 * token: no hay id que se pueda cambiar desde acá. Después se cierra la
 * sesión olvidando la caché y la cola del teléfono, como al cerrar sesión.
 */
export function useDeleteAccount() {
  const userId = useUserId()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('delete_my_account')
      if (error) throw error
      // La cuenta ya no existe: si el servidor rechaza el cierre, igual se
      // cierra en el teléfono (supabase-js ignora el 401/403/404 del logout).
      await signOutAndForget(userId)
    },
  })
}
