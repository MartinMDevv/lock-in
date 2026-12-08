/**
 * A dónde volver después de entrar con Google.
 *
 * El login vuelve siempre al origen (la lista de Redirect URLs de Supabase
 * solo tiene los orígenes), así que una pantalla que necesita la sesión y
 * llegó desde afuera (la de permiso del MCP, con su `authorization_id`) se
 * anota antes de ir a Google y la app vuelve a ella al regresar.
 *
 * Solo se aceptan rutas de la lista: una URL armada por otro no puede usar
 * esto para mandar a la persona a cualquier parte.
 */
const KEY = 'lockin:after-login'
const ALLOWED = ['/oauth/consent']

function allowed(path: string): boolean {
  return ALLOWED.some((p) => path === p || path.startsWith(`${p}?`))
}

/** Anota la ruta actual si es de las que vuelven. */
export function rememberReturn(location: Pick<Location, 'pathname' | 'search'>, store: Storage = sessionStorage) {
  const path = location.pathname + location.search
  if (allowed(path)) store.setItem(KEY, path)
}

/** La ruta anotada, una sola vez. */
export function takeReturn(store: Storage = sessionStorage): string | null {
  const path = store.getItem(KEY)
  store.removeItem(KEY)
  return path !== null && allowed(path) ? path : null
}
