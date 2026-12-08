import { describe, expect, it } from 'vitest'
import { csvCell, encodeCsv } from './csv.ts'

describe('csvCell', () => {
  it('deja el texto simple tal cual', () => {
    expect(csvCell('Almuerzo')).toBe('Almuerzo')
    expect(csvCell('')).toBe('')
  })

  it('pone entre comillas lo que lleva coma, comillas o saltos de línea', () => {
    expect(csvCell('pan, leche')).toBe('"pan, leche"')
    expect(csvCell('dijo "hola"')).toBe('"dijo ""hola"""')
    expect(csvCell('línea 1\nlínea 2')).toBe('"línea 1\nlínea 2"')
  })

  it('protege lo que una planilla leería como fórmula', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell('+56 9')).toBe("'+56 9")
    expect(csvCell('-20% en la feria')).toBe("'-20% en la feria")
    expect(csvCell('@sum')).toBe("'@sum")
    expect(csvCell('\tcosa')).toBe("'\tcosa")
  })

  it('no toca un signo que no está al inicio', () => {
    expect(csvCell('2026-12-08T13:42:00-03:00')).toBe('2026-12-08T13:42:00-03:00')
    expect(csvCell('a = b')).toBe('a = b')
  })
})

describe('encodeCsv', () => {
  it('une encabezado y filas con CRLF y termina en salto de línea', () => {
    expect(encodeCsv(['a', 'b'], [['1', 'x,y'], ['2', '']])).toBe('a,b\r\n1,"x,y"\r\n2,\r\n')
  })

  it('sin filas queda solo el encabezado', () => {
    expect(encodeCsv(['a', 'b'], [])).toBe('a,b\r\n')
  })
})
