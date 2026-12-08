import * as pdfjs from 'pdfjs-dist/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import mammoth from 'mammoth/mammoth.browser.js'
import { formatSize, getFileKind } from './documentContext.js'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const MAX_BYTES = { pdf: 15 * 1024 * 1024, docx: 12 * 1024 * 1024, txt: 4 * 1024 * 1024 }
const MAX_TEXT = 80000

const htmlToText = (html) => {
  if (typeof DOMParser === 'undefined') {
    return String(html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  }
  const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html')
  const lines = []
  const seen = new Set()
  parsed.body.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li').forEach((node) => {
    const text = (node.textContent || '').replace(/\s+/g, ' ').trim()
    if (!text || seen.has(text)) return
    seen.add(text)
    const tag = node.tagName.toLowerCase()
    if (/^h[1-6]$/.test(tag)) lines.push(`${'#'.repeat(Number(tag[1]))} ${text}`)
    else if (tag === 'li') lines.push(`- ${text}`)
    else lines.push(text)
  })
  return lines.join('\n\n')
}

const pdfPageText = async (page) => {
  const content = await page.getTextContent()
  const rows = new Map()
  for (const item of content.items || []) {
    if (!item.str) continue
    const y = Math.round((item.transform?.[5] || 0) / 3)
    const row = rows.get(y) || []
    row.push({ x: item.transform?.[4] || 0, text: item.str })
    rows.set(y, row)
  }
  return [...rows.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, row]) => row.sort((a, b) => a.x - b.x).map((item) => item.text).join(' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

export const extractDocument = async (file, onProgress = () => {}) => {
  const kind = getFileKind(file)
  if (!kind) throw new Error('Unsupported file. Upload a PDF, DOCX or TXT file.')
  if (!file.size) throw new Error('This file is empty.')
  if (file.size > MAX_BYTES[kind]) throw new Error(`${kind.toUpperCase()} is too large. Maximum size is ${formatSize(MAX_BYTES[kind])}.`)

  const pages = []
  onProgress(8)
  if (kind === 'pdf') {
    const data = new Uint8Array(await file.arrayBuffer())
    const pdf = await pdfjs.getDocument({ data, isEvalSupported: false }).promise
    try {
      for (let number = 1; number <= pdf.numPages; number += 1) {
        const page = await pdf.getPage(number)
        pages.push({ page: number, text: await pdfPageText(page) })
        onProgress(10 + Math.round((number / pdf.numPages) * 78))
      }
    } finally {
      if (typeof pdf?.destroy === 'function') await pdf.destroy()
    }
  } else if (kind === 'docx') {
    const arrayBuffer = await file.arrayBuffer()
    const result = await mammoth.convertToHtml({ arrayBuffer })
    pages.push({ page: 1, text: htmlToText(result.value) })
    onProgress(88)
  } else {
    pages.push({ page: 1, text: (await file.text()).replace(/\r\n/g, '\n') })
    onProgress(88)
  }

  const full = pages
    .map((entry) => (entry.text.trim() ? `--- Page ${entry.page} ---\n${entry.text.trim()}` : ''))
    .filter(Boolean)
    .join('\n\n')
  if (!full.trim()) {
    throw new Error(kind === 'pdf'
      ? 'No readable text found. This PDF may be scanned — OCR is not available yet.'
      : 'No readable text found in this document.')
  }
  const text = full.length > MAX_TEXT ? `${full.slice(0, MAX_TEXT)}\n\n[Text truncated — document too large]` : full
  onProgress(100)
  return {
    name: file.name,
    kind: 'document',
    docType: kind,
    mime: file.type || (kind === 'pdf' ? 'application/pdf' : 'text/plain'),
    size: file.size,
    sizeLabel: formatSize(file.size),
    pageCount: kind === 'pdf' ? pages.length : 1,
    text,
    preview: text.slice(0, 1800),
    truncated: text.length < full.length,
  }
}
