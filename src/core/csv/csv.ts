/**
 * Texto CSV a partir de filas, según RFC 4180: separado por comas, filas con
 * CRLF y las celdas con coma, comillas o saltos de línea entre comillas.
 *
 * El BOM de UTF-8 no va acá: lo agrega quien arma el archivo, porque es parte
 * del archivo y no del texto (sin él, Excel lee mal las tildes).
 */

/**
 * Lo que una planilla toma como el inicio de una fórmula. Una nota que
 * empieza con «=» podría ejecutar algo al abrir el CSV en Excel (inyección
 * de fórmulas), así que esas celdas salen con un apóstrofo adelante, que la
 * planilla muestra como texto. El lector de la importación lo quita.
 */
const FORMULA_START = /^[=+\-@\t\r]/

/** Una celda lista para el CSV: protegida contra fórmulas y entre comillas si hace falta. */
export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** El encabezado y las filas, como texto CSV. Termina con un salto de línea. */
export function encodeCsv(header: readonly string[], rows: readonly (readonly string[])[]): string {
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
