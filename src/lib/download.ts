/**
 * Descarga un texto como archivo, sin pasar por ningún servidor: el archivo
 * se arma en el navegador con los datos que ya llegaron.
 */

/** El BOM de UTF-8. Sin él, Excel abre el CSV como Latin-1 y rompe las tildes. */
const BOM = '﻿'

export function downloadText(fileName: string, content: string, mime: 'text/csv' | 'application/json') {
  downloadBlob(fileName, new Blob([withBom(content, mime)], { type: `${mime};charset=utf-8` }))
}

/** El texto de un archivo tal como queda en el disco: los CSV llevan BOM, también dentro de un .zip. */
export const withBom = (content: string, mime: 'text/csv' | 'application/json') =>
  mime === 'text/csv' ? BOM + content : content

export function downloadBlob(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.append(a)
  a.click()
  a.remove()
  // Se suelta después: algunos navegadores todavía están leyendo el archivo al volver de click().
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
