/**
 * Descarga un texto como archivo, sin pasar por ningún servidor: el archivo
 * se arma en el navegador con los datos que ya llegaron.
 */

/** El BOM de UTF-8. Sin él, Excel abre el CSV como Latin-1 y rompe las tildes. */
const BOM = '﻿'

export function downloadText(fileName: string, content: string, mime: 'text/csv' | 'application/json') {
  const body = mime === 'text/csv' ? BOM + content : content
  const url = URL.createObjectURL(new Blob([body], { type: `${mime};charset=utf-8` }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.append(a)
  a.click()
  a.remove()
  // Se suelta después: algunos navegadores todavía están leyendo el archivo al volver de click().
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
