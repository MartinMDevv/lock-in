/**
 * Leer un CSV (RFC 4180) a filas de texto, para la importación (D25).
 *
 * Acepta lo que sale de Lock In y lo que guarda una planilla:
 * - Con o sin BOM, saltos de línea CRLF o LF.
 * - Con las tildes rotas por el camino, si se pueden recuperar (`repairEncoding`).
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

/**
 * Cómo se ve el BOM de UTF-8 según con qué codificación lo leyó la otra app.
 * GBK es la de los sistemas en chino, y también la usan apps de teléfonos de
 * esas marcas aunque el teléfono esté en español (visto el 24-dic-2026).
 */
const BROKEN = [
  { bom: 'ï»¿', encoding: 'windows-1252' },
  { bom: '锘', encoding: 'gbk' },
] as const

/**
 * Arregla un archivo UTF-8 que una app leyó con otra codificación y volvió a
 * guardar, algo que pasa al mandarlo de un aparato a otro: «Café» llega como
 * «CafÃ©» o «Caf茅», y la primera columna deja de llamarse `fecha`.
 *
 * Solo actúa si el BOM llegó roto, que es la prueba de que pasó. Si algún
 * carácter no calza, devuelve el texto tal cual en vez de adivinar.
 */
export function repairEncoding(text: string): string {
  const roto = BROKEN.find((b) => text.startsWith(b.bom))
  if (!roto) return text
  const bytesOf = roto.encoding === 'gbk' ? gbkBytes() : windowsBytes()
  const bytes: number[] = []
  for (let i = 0; i < text.length; i++) {
    const b = bytesOf.get(text.charAt(i))
    if (b === undefined) return text
    bytes.push(...b)
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes))
  } catch {
    return text
  }
}

/** Si el archivo llegó con el inicio dañado y no se pudo reparar. */
export const looksBroken = (header: readonly string[]) =>
  BROKEN.some((b) => header[0]?.startsWith(b.bom)) || header[0]?.startsWith('\uFFFD') === true

/** Qué byte dio cada carácter. Los de control quedan igual que en Latin-1. */
function windowsBytes() {
  const map = new Map<string, number[]>()
  const decoder = new TextDecoder('windows-1252')
  for (let b = 0; b < 256; b++) {
    map.set(String.fromCharCode(b), [b])
    map.set(decoder.decode(Uint8Array.of(b)), [b])
  }
  return map
}

/**
 * Lo mismo para GBK, que usa dos bytes por carácter. El navegador sabe leerlo
 * pero no escribirlo: se leen todos los pares de una vez y se da vuelta la
 * tabla (24 mil, unos milisegundos, y solo si el archivo llegó roto).
 */
function gbkBytes() {
  const map = new Map<string, number[]>()
  for (let b = 0; b < 0x80; b++) map.set(String.fromCharCode(b), [b])
  const pares: [number, number][] = []
  for (let a = 0x81; a <= 0xfe; a++) {
    for (let b = 0x40; b <= 0xfe; b++) if (b !== 0x7f) pares.push([a, b])
  }
  const leidos = new TextDecoder('gbk').decode(Uint8Array.from(pares.flatMap(([a, b]) => [a, b, 0x0a]))).split('\n')
  pares.forEach((par, i) => {
    const ch = leidos[i]
    if (ch?.length === 1 && ch !== '\uFFFD' && !map.has(ch)) map.set(ch, par)
  })
  return map
}

export function parseCsv(input: string): ParsedCsv {
  const sano = repairEncoding(input)
  const text = sano.startsWith('\uFEFF') ? sano.slice(1) : sano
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
