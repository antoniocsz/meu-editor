/** "1 cena", "3 cenas", "0 cenas": a contagem sempre acompanha a palavra certa. */
export function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`
}

/** Tipo de arquivo legível: "image/svg+xml" → "SVG", "video/mp4" → "MP4". */
export function fileTypeLabel(mime: string) {
  const subtype = mime.split('/')[1] ?? mime
  const known: Record<string, string> = {
    'svg+xml': 'SVG',
    jpeg: 'JPEG',
    mpeg: 'MP3',
    'x-wav': 'WAV',
    wav: 'WAV',
    quicktime: 'MOV',
    plain: 'Texto',
    pdf: 'PDF'
  }
  return known[subtype] ?? subtype.replace(/^x-/, '').toUpperCase()
}
