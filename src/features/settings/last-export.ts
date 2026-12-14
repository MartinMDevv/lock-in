/**
 * Cuándo se exportó por última vez desde este dispositivo, por cuenta. Es solo
 * un recordatorio («Último: hoy»): vive en el navegador y se borra al cerrar
 * sesión, como todo lo de la cuenta (D32).
 */
const key = (userId: string) => `lock-in:last-export:${userId}`

export function readLastExport(userId: string): Date | null {
  try {
    const saved = localStorage.getItem(key(userId))
    const date = saved === null ? null : new Date(saved)
    return date && !Number.isNaN(date.getTime()) ? date : null
  } catch {
    return null
  }
}

export function saveLastExport(userId: string, at: Date) {
  try {
    localStorage.setItem(key(userId), at.toISOString())
  } catch {
    // Sin almacenamiento (incógnito estricto): solo se pierde el recordatorio.
  }
}

export function forgetLastExport(userId: string) {
  try {
    localStorage.removeItem(key(userId))
  } catch {
    // Nada guardado, nada que borrar.
  }
}
