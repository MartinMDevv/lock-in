import { describe, expect, it } from 'vitest'
import { crc32, zipFiles } from './zip'

describe('zip', () => {
  it('calcula el CRC-32 de referencia', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('cada archivo queda entero, con su nombre, y el índice del final apunta bien', () => {
    const archivos = [
      { name: 'horario.csv', text: 'ramo\r\nCálculo\r\n' },
      { name: 'peso-ñandú.csv', text: '' },
    ]
    const zip = zipFiles(archivos, '2026-12-13')
    const v = new DataView(zip.buffer)
    const leer = (desde: number, largo: number) => new TextDecoder().decode(zip.subarray(desde, desde + largo))

    const fin = zip.length - 22
    expect(v.getUint32(fin, true)).toBe(0x06054b50)
    expect(v.getUint16(fin + 10, true)).toBe(2)
    let p = v.getUint32(fin + 16, true)
    for (const a of archivos) {
      expect(v.getUint32(p, true)).toBe(0x02014b50)
      const largoNombre = v.getUint16(p + 28, true)
      expect(leer(p + 46, largoNombre)).toBe(a.name)
      const local = v.getUint32(p + 42, true)
      expect(v.getUint32(local, true)).toBe(0x04034b50)
      expect(leer(local + 30 + largoNombre, v.getUint32(local + 18, true))).toBe(a.text)
      p += 46 + largoNombre
    }
    expect(p).toBe(fin)
  })
})
