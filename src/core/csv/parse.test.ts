import { describe, expect, it } from 'vitest'
import { csvCell, encodeCsv } from './csv.ts'
import { detectSeparator, parseCsv, repairEncoding, uncell } from './parse.ts'

describe('parseCsv', () => {
  it('lee lo que escribe la exportación, ida y vuelta', () => {
    const filas = [
      ['Almuerzo, con postre', 'dijo "hola"', 'línea 1\nlínea 2'],
      ['simple', '', '12.50'],
    ]
    const texto = '﻿' + encodeCsv(['a', 'b', 'c'], filas)
    const leido = parseCsv(texto)
    expect(leido.separator).toBe(',')
    expect(leido.header).toEqual(['a', 'b', 'c'])
    expect(leido.rows.map((r) => r.cells)).toEqual(filas)
  })

  it('numera las filas por su línea en el archivo, aunque una celda traiga saltos', () => {
    const leido = parseCsv('a,b\r\n"uno\ndos",x\r\n\r\ntres,y\r\n')
    expect(leido.rows.map((r) => r.line)).toEqual([2, 5])
  })

  it('acepta punto y coma, como guarda Excel en español', () => {
    const leido = parseCsv('Fecha;Monto\n2026-12-01;12,50\n')
    expect(leido.separator).toBe(';')
    expect(leido.header).toEqual(['fecha', 'monto'])
    expect(leido.rows[0]?.cells).toEqual(['2026-12-01', '12,50'])
  })

  it('salta las filas vacías y las que solo tienen separadores', () => {
    expect(parseCsv('a,b\n,\n\n1,2').rows).toHaveLength(1)
  })

  it('un archivo vacío no tiene encabezado ni filas', () => {
    expect(parseCsv('')).toEqual({ separator: ',', header: [], rows: [] })
  })
})

describe('detectSeparator', () => {
  it('no cuenta lo que va entre comillas', () => {
    expect(detectSeparator('"a;b;c",d\n')).toBe(',')
    expect(detectSeparator('"a,b,c";d;e\n')).toBe(';')
  })
})

describe('uncell', () => {
  it('quita el apóstrofo que puso la exportación', () => {
    expect(uncell(csvCell('-20% en la feria'))).toBe('-20% en la feria')
    expect(uncell(csvCell('=SUMA(A1)'))).toBe('=SUMA(A1)')
  })

  it('deja los apóstrofos que son texto', () => {
    expect(uncell("'90s")).toBe("'90s")
    expect(uncell('normal')).toBe('normal')
  })
})

describe('repairEncoding: un UTF-8 que otra app leyó con otra codificación', () => {
  const sano = 'fecha,nota\r\n2026-11-04,Café Ñoquis Ánimo «ya» 🍝\r\n'
  const bytes = new TextEncoder().encode('\uFEFF' + sano)

  it('recupera el encabezado, las tildes y los emojis, venga de Latin-1 o de Windows-1252', () => {
    const latin1 = Array.from(bytes, (b) => String.fromCharCode(b)).join('')
    const windows = new TextDecoder('windows-1252').decode(bytes)
    for (const roto of [latin1, windows]) {
      expect(parseCsv(roto)).toEqual(parseCsv(sano))
      expect(parseCsv(roto).header).toEqual(['fecha', 'nota'])
    }
  })

  it('recupera también lo leído como GBK, con todas las letras del español', () => {
    const letras = 'fecha,nota\n1,áéíóúüñÁÉÍÓÚÜÑ¿¡«»°ºª·\n2,Ñoquis 🍝 y café\n'
    const roto = new TextDecoder('gbk').decode(new TextEncoder().encode('\uFEFF' + letras))
    // Lo que se vio en el teléfono.
    expect(roto.startsWith('锘縡echa,nota')).toBe(true)
    expect(parseCsv(roto)).toEqual(parseCsv(letras))
  })

  it('GBK pierde algunos signos («…» al final de una línea): ahí no se inventa nada', () => {
    const roto = new TextDecoder('gbk').decode(new TextEncoder().encode('\uFEFFfecha,nota\n1,Pan…\n'))
    expect(roto).toContain('\uFFFD')
    expect(repairEncoding(roto)).toBe(roto)
  })

  it('si no calza entero, deja el texto como venía en vez de adivinar', () => {
    const mezclado = 'ï»¿fecha\n漢字\n'
    expect(repairEncoding(mezclado)).toBe(mezclado)
    const cortado = 'ï»¿fecha\nÃ\n'
    expect(repairEncoding(cortado)).toBe(cortado)
  })

  it('no toca un archivo sano', () => {
    expect(repairEncoding(sano)).toBe(sano)
  })
})
