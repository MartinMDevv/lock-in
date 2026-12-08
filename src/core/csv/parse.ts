/**
 * Leer un CSV (RFC 4180) a filas de texto, para la importación (D25).
 *
 * Acepta lo que sale de Lock In y lo que guarda una planilla:
 * - Con o sin BOM, saltos de línea CRLF o LF.
 * - Separado por coma o por punto y coma (Excel en español guarda con `;`).
 *   Se decide mirando la primera línea, fuera de las comillas.
 * - Celdas entre comillas con comas, saltos de línea y comillas dobles adentro.
 */

export type Separator = ',' | ';'

export interface ParsedCsv {
  separator: Separator
  /** El encabezado, en minúsculas y sin espacios alrededor. */
  header: string[]
  /** Cada fila con su número de línea en el archivo (el encabezado es la 1), sin las filas vacías. */
  rows: { line: number; cells: string[] }[]
}

/** La primera línea decide: gana el separador que más aparece fuera de comillas. */
export function detectSeparator(text: string): Separator {
  let comas = 0
  let puntoYComa = 0
  let quoted = false
  for (const ch of text) {
    if (ch === '"') quoted = !quoted
    else if (!quoted && (ch === '\n' || ch === '\r')) break
    else if (!quoted && ch === ',') comas++
    else if (!quoted && ch === ';') puntoYComa++
  }
  return puntoYComa > comas ? ';' : ','
}

export function parseCsv(input: string): ParsedCsv {
  const text = input.startsWith('﻿') ? input.slice(1) : input
  const separator = detectSeparator(text)
  const records: { line: number; cells: string[] }[] = []

  let cells: string[] = []
  let cell = ''
  let quoted = false
  let line = 1
  let startLine = 1

  const endCell = () => {
    cells.push(cell)
    cell = ''
  }
  const endRecord = () => {
    endCell()
    // Una fila sin nada (ni siquiera separadores con contenido) no cuenta.
    if (cells.some((c) => c.trim() !== '')) records.push({ line: startLine, cells })
    cells = []
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else {
        if (ch === '\n') line++
        cell += ch
      }
      continue
    }
    if (ch === '"' && cell === '') quoted = true
    else if (ch === separator) endCell()
    else if (ch === '\r' && text[i + 1] === '\n') continue
    else if (ch === '\n' || ch === '\r') {
      endRecord()
      line++
      startLine = line
    } else cell += ch
  }
  if (cell !== '' || cells.length > 0) endRecord()

  const [first, ...rows] = records
  return {
    separator,
    header: (first?.cells ?? []).map((h) => h.trim().toLowerCase()),
    rows,
  }
}

/**
 * Deshace el resguardo contra fórmulas de la exportación: «'=algo» → «=algo».
 * Solo si el apóstrofo va antes de uno de los caracteres que se resguardan.
 */
export function uncell(value: string): string {
  return /^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value
}
