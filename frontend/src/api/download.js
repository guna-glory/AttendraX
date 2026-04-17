import { api } from './axios.js'

function inferFilenameFromDisposition(disposition) {
  if (!disposition) return null
  const match = /filename\*=UTF-8''([^;]+)|filename="?([^;\"]+)"?/i.exec(disposition)
  const raw = match?.[1] || match?.[2]
  if (!raw) return null
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

export async function downloadCsv({ url, filename, params }) {
  const res = await api.get(url, {
    params,
    responseType: 'blob',
    headers: { Accept: 'text/csv' },
  })

  const disposition = res.headers?.['content-disposition']
  const inferred = inferFilenameFromDisposition(disposition)
  const finalName = filename || inferred || 'report.csv'

  const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = finalName
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(href)
}
