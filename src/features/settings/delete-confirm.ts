/**
 * La palabra que confirma «Borrar mi cuenta» (D30). Aparte de
 * `delete-account.ts` para que se pruebe sin cargar el cliente de Supabase.
 */

/** Lo que hay que escribir para confirmar. En mayúsculas, como lo muestra la pantalla. */
export const CONFIRM_WORD = 'BORRAR'

/** Si lo escrito confirma el borrado. Se perdonan espacios y minúsculas: lo que cuenta es la intención. */
export function confirmsDeletion(text: string): boolean {
  return text.trim().toUpperCase() === CONFIRM_WORD
}
