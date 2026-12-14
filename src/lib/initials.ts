/** Hasta dos iniciales del nombre; si no hay nombre, la del correo. */
export function iniciales(nombre: string | null | undefined, correo: string | undefined): string {
  const palabras = (nombre ?? '').trim().split(/\s+/).filter(Boolean)
  if (palabras.length > 0) {
    return palabras
      .slice(0, 2)
      .map((p) => p.charAt(0))
      .join('')
      .toUpperCase()
  }
  return (correo ?? '?').charAt(0).toUpperCase()
}
