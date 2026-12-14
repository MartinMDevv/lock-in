/**
 * Un .zip sin comprimir («store»), armado a mano para no sumar una librería:
 * Exportar junta unos pocos CSV chicos y solo necesita que vengan en un
 * archivo. Lo abre cualquier sistema. Sin ZIP64: hasta 4 GB, de sobra.
 */

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

/** El CRC-32 que pide el formato para comprobar cada archivo. */
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes) c = (TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** UTF-8 en los nombres, para que las tildes salgan bien. */
const UTF8_FLAG = 0x0800
const VERSION = 20

/** `day` es 'AAAA-MM-DD': la fecha que muestran los archivos al descomprimir. */
export function zipFiles(files: readonly { name: string; text: string }[], day: string): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder()
  const [year = 1980, month = 1, date = 1] = day.split('-').map(Number)
  const dosDate = ((year - 1980) << 9) | (month << 5) | date

  const entries = files.map((f) => {
    const data = encoder.encode(f.text)
    return { name: encoder.encode(f.name), data, crc: crc32(data) }
  })
  const size = entries.reduce((n, e) => n + 30 + 46 + 2 * e.name.length + e.data.length, 22)
  const out = new Uint8Array(size)
  const view = new DataView(out.buffer)
  let at = 0
  const u16 = (v: number) => {
    view.setUint16(at, v, true)
    at += 2
  }
  const u32 = (v: number) => {
    view.setUint32(at, v, true)
    at += 4
  }
  const put = (bytes: Uint8Array) => {
    out.set(bytes, at)
    at += bytes.length
  }
  /** Lo que se repite en el encabezado de cada archivo y en el índice del final. */
  const common = (e: (typeof entries)[number]) => {
    u16(VERSION)
    u16(UTF8_FLAG)
    u16(0) // sin comprimir
    u16(0) // hora
    u16(dosDate)
    u32(e.crc)
    u32(e.data.length)
    u32(e.data.length)
    u16(e.name.length)
    u16(0) // sin campos extra
  }

  const offsets = entries.map((e) => {
    const offset = at
    u32(0x04034b50)
    common(e)
    put(e.name)
    put(e.data)
    return offset
  })

  const start = at
  entries.forEach((e, i) => {
    u32(0x02014b50)
    u16(VERSION)
    common(e)
    u16(0) // comentario
    u16(0) // disco
    u16(0) // atributos internos
    u32(0) // atributos externos
    u32(offsets[i] ?? 0)
    put(e.name)
  })
  const length = at - start

  u32(0x06054b50)
  u16(0)
  u16(0)
  u16(entries.length)
  u16(entries.length)
  u32(length)
  u32(start)
  u16(0)
  return out
}
