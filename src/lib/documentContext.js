export const getFileKind = (file) => {
  const name = String(file?.name || '').toLowerCase()
  if (name.endsWith('.pdf')) return 'pdf'
  if (name.endsWith('.docx')) return 'docx'
  if (/\.(txt|md|csv|json|log)$/.test(name) || file?.type === 'text/plain') return 'txt'
  return null
}

export const formatSize = (bytes) => {
  if (!Number.isFinite(bytes)) return ''
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export const chunkDocument = (document, maxChars = 1800) => {
  const chunks = []
  let current = ''
  let page = 1
  for (const line of String(document?.text || '').split('\n')) {
    const marker = line.match(/^--- Page (\d+) ---$/)
    if (marker) {
      if (current.trim()) chunks.push({ text: current.trim(), page })
      current = ''
      page = Number(marker[1])
      continue
    }
    if (current.length + line.length > maxChars && current.trim()) {
      chunks.push({ text: current.trim(), page })
      current = line
    } else {
      current += `${current ? '\n' : ''}${line}`
    }
  }
  if (current.trim()) chunks.push({ text: current.trim(), page })
  return chunks.slice(0, 150)
}

const STOPWORDS = new Set(['the', 'and', 'for', 'with', 'this', 'that', 'from', 'what', 'which', 'about', 'into', 'your', 'have', 'does', 'they', 'their', 'are', 'was', 'were', 'please', 'tell', 'show', 'give'])
const tokensOf = (text) => (String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
  .filter((token) => token.length > 2 && !STOPWORDS.has(token))

export const retrieveChunks = (document, question, limit = 4) => {
  const chunks = Array.isArray(document?.chunks) && document.chunks.length
    ? document.chunks
    : chunkDocument(document)
  const tokens = tokensOf(question)
  const scored = chunks.map((chunk, index) => {
    const lower = chunk.text.toLowerCase()
    let score = 0
    for (const token of tokens) {
      const count = lower.split(token).length - 1
      if (count) score += Math.min(count, 4)
    }
    if (tokens.length && lower.includes(String(question || '').toLowerCase().slice(0, 30))) score += 3
    return { chunk, score, index }
  })
  scored.sort((a, b) => b.score - a.score || a.index - b.index)
  const selected = scored.filter((item) => item.score > 0).slice(0, limit)
  return (selected.length ? selected : scored.slice(0, Math.min(limit, 2))).map((item) => item.chunk)
}

export const buildDocumentContext = (documents, question, budget = 10000) => {
  const usable = (Array.isArray(documents) ? documents : []).filter((item) => item?.kind === 'document' && item.text)
  if (!usable.length) return ''
  const limit = usable.length > 1 ? 3 : 5
  const blocks = []
  let used = 0
  for (const document of usable) {
    for (const chunk of retrieveChunks(document, question, limit)) {
      const header = `[Document: ${document.name}${chunk.page ? `, p. ${chunk.page}` : ''}]\n`
      const size = header.length + chunk.text.length + 2
      if (used + size > budget) break
      blocks.push(`${header}${chunk.text}`)
      used += size
    }
  }
  return blocks.join('\n\n')
}
