import { describe, expect, it } from 'vitest'
import { encodeCsv } from './csv.ts'
import { MOVEMENTS_HEADER, movementsCsv, TASKS_HEADER, tasksCsv } from './format.ts'
import { parseCsv } from './parse.ts'
import { readAmount, readDay, readInstant, readMovements, readTasks, readTime } from './read.ts'

const TZ = 'America/Santiago'
const CLP = { timeZone: TZ, currencyDecimals: 0, separator: ',' as const }
const SOBRES = [
  { id: 's1', name: 'Vida diaria', archived: false },
  { id: 's2', name: 'Ahorro', archived: false },
  { id: 's3', name: 'Viejo', archived: true },
]

describe('celdas', () => {
  it('montos: sin miles, con punto, y con coma si el archivo usa punto y coma', () => {
    expect(readAmount('12500', 0, ',')).toBe(12500)
    expect(readAmount('12.50', 2, ',')).toBe(1250)
    expect(readAmount('12,5', 2, ';')).toBe(1250)
    expect(readAmount('12.500', 0, ',')).toMatch(/no usa decimales/)
    expect(readAmount('$12500', 0, ',')).toMatch(/sin \$/)
    expect(readAmount('0', 0, ',')).toMatch(/mayor que cero/)
    expect(readAmount('-5', 0, ',')).toMatch(/no válido/)
  })

  it('días: ISO y los que reescribe Excel en español, solo si existen', () => {
    expect(readDay('2026-12-08')).toBe('2026-12-08')
    expect(readDay('08-12-2026')).toBe('2026-12-08')
    expect(readDay('8/12/2026')).toBe('2026-12-08')
    expect(readDay('2026-02-30')).toBeNull()
    expect(readDay('mañana')).toBeNull()
  })

  it('horas', () => {
    expect(readTime('9:05')).toBe('09:05')
    expect(readTime('14:30:00')).toBe('14:30')
    expect(readTime('24:00')).toBeNull()
  })

  it('instantes: con desfase, en la zona del perfil, o solo el día a mediodía', () => {
    expect(readInstant('2026-12-08T13:42:05-03:00', TZ)).toBe('2026-12-08T16:42:05.000Z')
    expect(readInstant('2026-12-08 13:42', TZ)).toBe('2026-12-08T16:42:00.000Z')
    expect(readInstant('08-12-2026 13:42', TZ)).toBe('2026-12-08T16:42:00.000Z')
    expect(readInstant('2026-12-08', TZ)).toBe('2026-12-08T15:00:00.000Z')
    expect(readInstant('2026-13-01', TZ)).toBeNull()
  })
})

describe('readMovements', () => {
  it('lee lo que exporta Lock In: ida y vuelta', () => {
    const movs = [
      { kind: 'income' as const, amount_minor: 100000, envelope_from: null, envelope_to: 's2', note: null, occurred_at: '2026-12-01T12:00:00Z', batch_id: 'b1' },
      { kind: 'expense' as const, amount_minor: 4500, envelope_from: 's1', envelope_to: null, note: '-20% en la feria', occurred_at: '2026-12-08T16:42:05Z', batch_id: null },
    ]
    const t = movementsCsv(movs, SOBRES, { timeZone: TZ, currencyDecimals: 0 })
    const r = readMovements(parseCsv(encodeCsv(t.header, t.rows)), CLP, SOBRES)
    expect(r.errors).toEqual([])
    expect(r.rows.map(({ line: _l, batchKey: _b, ...m }) => m)).toEqual(
      movs.map(({ batch_id: _b, occurred_at, ...m }) => ({ ...m, occurred_at: new Date(occurred_at).toISOString() })),
    )
    expect(r.rows[0]?.batchKey).toBe('b1')
  })

  it('columnas en otro orden, con mayúsculas y de más; nombres sin importar mayúsculas', () => {
    const csv = 'Monto,Tipo,Fecha,Sobre_Origen,Sobre_Destino,Categoria\n4500,Gasto,2026-12-08,vida  diaria,,comida\n'
    const r = readMovements(parseCsv(csv), CLP, SOBRES)
    expect(r.errors).toEqual([])
    expect(r.warnings[0]?.message).toMatch(/categoria/)
    expect(r.rows[0]).toMatchObject({ kind: 'expense', amount_minor: 4500, envelope_from: 's1' })
  })

  it('un error por fila, con su línea, y la lista de sobres que faltan', () => {
    const csv = encodeCsv(MOVEMENTS_HEADER, [
      ['2026-12-08', 'gasto', '4500', 'Vida diaria', '', '', ''],
      ['2026-12-08', 'compra', '4500', 'Vida diaria', '', '', ''],
      ['2026-12-08', 'gasto', '4.500', 'Vida diaria', '', '', ''],
      ['2026-12-08', 'gasto', '4500', 'Salidas', '', '', ''],
      ['2026-12-08', 'ingreso', '4500', 'Vida diaria', '', '', ''],
      ['2026-12-08', 'transferencia', '4500', 'Ahorro', 'ahorro', '', ''],
      ['ayer', 'gasto', '4500', 'Vida diaria', '', '', ''],
    ])
    const r = readMovements(parseCsv(csv), CLP, SOBRES)
    expect(r.rows).toHaveLength(1)
    expect(r.errors.map((e) => e.line)).toEqual([3, 4, 5, 6, 7, 8])
    expect(r.missingEnvelopes).toEqual(['Salidas'])
  })

  it('falta una columna obligatoria: un solo error en la línea 1', () => {
    const r = readMovements(parseCsv('fecha,monto\n2026-12-08,4500\n'), CLP, SOBRES)
    expect(r.errors).toEqual([{ line: 1, message: expect.stringMatching(/tipo, sobre_origen, sobre_destino/) }])
  })

  it('un sobre archivado sirve para datos viejos', () => {
    const csv = encodeCsv(MOVEMENTS_HEADER, [['2025-01-08', 'gasto', '100', 'Viejo', '', '', '']])
    expect(readMovements(parseCsv(csv), CLP, SOBRES).rows[0]?.envelope_from).toBe('s3')
  })
})

describe('readTasks', () => {
  const ahora = new Date('2026-12-08T20:00:00Z')
  const CATS = [{ id: 'c1', name: 'Universidad' }]
  const BLOQUES = [{ id: 'b1', title: 'Cálculo' }]

  it('lee lo que exporta Lock In: ida y vuelta', () => {
    const tareas = [
      { title: 'Entregar informe', notes: 'con anexos', category_id: 'c1', schedule_block_id: 'b1', due_on: '2026-12-10', due_time: '23:59:00', priority: 2, completed_at: null, created_at: '2026-12-01T00:00:00Z' },
      { title: 'Comprar pan', notes: null, category_id: null, schedule_block_id: null, due_on: null, due_time: null, priority: 0, completed_at: '2026-12-08T13:00:00Z', created_at: '2026-12-02T00:00:00Z' },
    ]
    const bloque = { id: 'b1', title: 'Cálculo', category: null, color: 'azul', location: null, valid_from: '2026-08-01', valid_until: null }
    const t = tasksCsv(tareas, [{ id: 'c1', name: 'Universidad', color: 'azul' }], [bloque], { timeZone: TZ, currencyDecimals: 0 })
    const r = readTasks(parseCsv(encodeCsv(t.header, t.rows)), CLP, CATS, BLOQUES, ahora)
    expect(r.errors).toEqual([])
    expect(r.newCategories).toEqual([])
    expect(r.rows[0]).toMatchObject({ title: 'Entregar informe', category: 'Universidad', schedule_block_id: 'b1', due_on: '2026-12-10', due_time: '23:59', priority: 2, completed_at: null })
    expect(r.rows[1]).toMatchObject({ title: 'Comprar pan', category: null, completed_at: '2026-12-08T13:00:00.000Z' })
  })

  it('basta el título; las categorías nuevas se juntan una vez, con su color', () => {
    const csv = 'titulo,categoria,color_categoria,completada\nLeer,Casa,verde,si\nLavar,casa,,\nNada,,,no\n'
    const r = readTasks(parseCsv(csv), CLP, CATS, BLOQUES, ahora)
    expect(r.errors).toEqual([])
    expect(r.newCategories).toEqual([{ name: 'Casa', color: 'verde' }])
    expect(r.rows[0]?.completed_at).toBe(ahora.toISOString())
    expect(r.rows[2]?.completed_at).toBeNull()
  })

  it('un ramo que no existe es aviso, no error', () => {
    const r = readTasks(parseCsv('titulo,ramo\nEstudiar,Física\n'), CLP, CATS, BLOQUES, ahora)
    expect(r.rows[0]?.schedule_block_id).toBeNull()
    expect(r.warnings[0]?.line).toBe(2)
  })

  it('errores por fila', () => {
    const csv = encodeCsv(TASKS_HEADER, [
      ['', '', '', '', '', '', '', '', ''],
      ['A', '', '', 'fucsia', '', '', '', '', ''],
      ['B', '', '', '', '', '31-02-2026', '', '', ''],
      ['C', '', '', '', '', '', '10:00', '', ''],
      ['D', '', '', '', '', '', '', 'máxima', ''],
      ['E', '', '', '', '', '2026-12-10', '10:00', 'alta', ''],
    ])
    const r = readTasks(parseCsv(csv), CLP, CATS, BLOQUES, ahora)
    expect(r.errors.map((e) => e.line)).toEqual([3, 4, 5, 6])
    expect(r.rows.map((t) => t.title)).toEqual(['E'])
  })
})
