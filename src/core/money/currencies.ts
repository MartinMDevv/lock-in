/**
 * Monedas ofrecidas en Ajustes, con sus decimales.
 *
 * Lista cerrada a propósito: la base solo exige tres mayúsculas, y lo que
 * evita que alguien elija una moneda con los decimales equivocados es que
 * moneda y decimales viajen siempre juntos desde acá (D5).
 */
export const CURRENCIES = [
  { code: 'CLP', decimals: 0, label: 'Peso chileno' },
  { code: 'USD', decimals: 2, label: 'Dólar estadounidense' },
  { code: 'EUR', decimals: 2, label: 'Euro' },
  { code: 'ARS', decimals: 2, label: 'Peso argentino' },
  { code: 'PEN', decimals: 2, label: 'Sol peruano' },
  { code: 'MXN', decimals: 2, label: 'Peso mexicano' },
  { code: 'COP', decimals: 2, label: 'Peso colombiano' },
] as const
