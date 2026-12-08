/**
 * Salir de la app hacia otra dirección (la de vuelta de una IA tras el
 * permiso del MCP). Aparte para que las pruebas lo puedan simular: jsdom no
 * navega.
 */
export function leaveTo(url: string) {
  window.location.assign(url)
}
