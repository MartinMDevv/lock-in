import { describe, expect, it } from 'vitest'
import { parseCsv } from '@/core/csv/parse'
import { readMovements, readTasks } from '@/core/csv/read'
import { readRoutines, readWorkouts } from '@/core/csv/read-gym'
import { readSchedule } from '@/core/csv/read-schedule'
import type { ParsedCsv } from '@/core/csv/parse'
import { withBom } from '@/lib/download'
import type { ImportArea } from './import'
import { templateCsv } from './csv-template'

/**
 * La plantilla que baja Importar, llenada por la persona y vuelta a subir:
 * sana, y con las tildes rotas por la app con que se pasó de un aparato a otro.
 */
const ctx = { timeZone: 'America/Santiago', currencyDecimals: 0, separator: ',' as const }

const casos: Record<ImportArea, { fila: Record<string, string>; leer: (csv: ParsedCsv) => { rows: unknown[]; errors: unknown[] } }> = {
  movements: {
    fila: { fecha: '2026-11-04', tipo: 'gasto', monto: '1500', sobre_origen: 'Año nuevo', nota: 'Café' },
    leer: (csv) => readMovements(csv, ctx, [{ id: 's', name: 'Año nuevo', archived: false }]),
  },
  tasks: { fila: { titulo: 'Leer capítulo' }, leer: (csv) => readTasks(csv, ctx, [], [], new Date('2026-11-04T12:00:00Z')) },
  schedule: {
    fila: { ramo: 'Cálculo', dia: 'miércoles', inicio: '09:00', fin: '10:00' },
    leer: (csv) => readSchedule(csv, ctx, [], [], '2026-11-04'),
  },
  routines: { fila: { rutina: 'Tirón', ejercicio: 'Jalón' }, leer: (csv) => readRoutines(csv, ctx, [], []) },
  workouts: {
    fila: { inicio: '2026-11-04T18:00', fin: '2026-11-04T19:00', ejercicio: 'Jalón', reps: '8' },
    leer: (csv) => readWorkouts(csv, ctx, [], []),
  },
}

const areas: ImportArea[] = ['movements', 'tasks', 'schedule', 'routines', 'workouts']

/** Los bytes del archivo, leídos en la codificación que no es. */
const romper = (texto: string, como: string) => new TextDecoder(como).decode(new TextEncoder().encode(texto))

describe('la plantilla de Importar', () => {
  it.each(areas)('%s: llena y vuelta a subir se lee igual, sana o con las tildes rotas', (area) => {
    const { fila, leer } = casos[area]
    const encabezado = templateCsv(area).trim()
    const columnas = encabezado.split(',')
    // Todas las columnas de la fila existen en la plantilla.
    expect(columnas).toEqual(expect.arrayContaining(Object.keys(fila)))

    const archivo = withBom(`${encabezado}\r\n${columnas.map((c) => fila[c] ?? '').join(',')}\r\n`, 'text/csv')
    const sana = leer(parseCsv(archivo))
    expect(sana.errors).toEqual([])
    expect(sana.rows).toHaveLength(1)

    for (const como of ['windows-1252', 'gbk']) {
      const rota = romper(archivo, como)
      expect(rota).not.toBe(romper(archivo, 'utf-8'))
      // Los ids son nuevos en cada lectura: se compara el CSV leído y que entre sin errores.
      expect(parseCsv(rota)).toEqual(parseCsv(archivo))
      expect(leer(parseCsv(rota))).toMatchObject({ errors: [], rows: [expect.anything()] })
    }
  })

  it('si llegó dañado y no se puede reparar, lo dice y explica qué hacer', () => {
    const r = casos.movements.leer(parseCsv('\uFFFDfecha,tipo,monto,sobre_origen,sobre_destino\n'))
    expect(r.errors).toEqual([{ line: 1, message: expect.stringMatching(/se dañó.*\.zip/) }])
  })

  it.each(areas)('%s: vacía no da error, solo no trae filas', (area) => {
    const r = casos[area].leer(parseCsv(romper(withBom(templateCsv(area), 'text/csv'), 'gbk')))
    expect(r).toMatchObject({ rows: [], errors: [] })
  })
})
