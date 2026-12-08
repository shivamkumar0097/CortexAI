const CONV_KEY = 'cortexai:conversations'
const SETTINGS_KEY = 'cortexai:settings'
const SCHEDULE_KEY = 'cortexai:scheduled'
const ACTIVE_KEY = 'cortexai:active'
const VIEW_KEY = 'cortexai:view'
const MEMORY_KEY = 'cortexai:memory'
const IMAGE_KEY = 'cortexai:image-usage'
const IMAGE_LIMIT = 7
const IMAGE_WINDOW = 24 * 60 * 60 * 1000
const SESSION_WINDOW = 2 * 60 * 60 * 1000
const PROMPT_VERSION = 4

const DEFAULT_SETTINGS = {
  model: 'openai/gpt-oss-120b',
  theme: 'dark',
  accent: 'indigo',
  promptVersion: PROMPT_VERSION,
  features: { think: true, voice: true, files: true, suggestions: true, webSearch: true, memory: true },
  systemPrompt:
    'Answer directly in the language and script the user wrote in — Roman English or Hinglish stays in Roman letters, Devanagari stays in Devanagari. Keep it short by default: 1-3 sentences for simple questions, no long paragraphs, no recaps or filler. Use clean Markdown only when it helps — short bullets, tables, fenced code with a language and inline code. Go detailed only when the user explicitly asks for depth.',
}

export const MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
  'allam-2-7b',
]

export const loadConversations = () => {
  try {
    const value = JSON.parse(localStorage.getItem(CONV_KEY) || '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

export const saveConversations = (value) => {
  try {
    localStorage.setItem(CONV_KEY, JSON.stringify(value))
  } catch {}
}

export const loadSettings = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')
    if (typeof stored.systemPrompt === 'string' && stored.systemPrompt.includes('say clearly and proudly')) {
      delete stored.systemPrompt
    }
    if (stored.promptVersion !== PROMPT_VERSION) {
      const untouched = typeof stored.systemPrompt !== 'string'
        || !stored.systemPrompt.trim()
        || stored.systemPrompt.includes('helpful, friendly and concise AI assistant')
        || stored.systemPrompt.includes('say clearly and proudly')
        || stored.systemPrompt.includes('Add examples where useful and skip filler intros or conclusions.')
      if (untouched) stored.systemPrompt = DEFAULT_SETTINGS.systemPrompt
      stored.promptVersion = PROMPT_VERSION
    }
    return { ...DEFAULT_SETTINGS, ...stored }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export const saveSettings = (value) => {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(value))
  } catch {}
}

export const loadScheduled = () => {
  try {
    const value = JSON.parse(localStorage.getItem(SCHEDULE_KEY) || '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

export const saveScheduled = (value) => {
  try {
    localStorage.setItem(SCHEDULE_KEY, JSON.stringify(value))
  } catch {}
}

const readSession = (key) => {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    let parsed
    try { parsed = JSON.parse(raw) } catch { parsed = { value: raw, at: 0 } }
    return {
      value: typeof parsed === 'string' ? parsed : parsed?.value,
      at: typeof parsed === 'string' ? 0 : Number(parsed?.at) || 0,
    }
  } catch {
    return null
  }
}

export const loadActiveId = () => {
  const session = readSession(ACTIVE_KEY)
  if (!session?.value || Date.now() - session.at > SESSION_WINDOW) {
    try { localStorage.removeItem(ACTIVE_KEY) } catch {}
    return null
  }
  return session.value
}

export const saveActiveId = (value) => {
  try {
    if (value) localStorage.setItem(ACTIVE_KEY, JSON.stringify({ value, at: Date.now() }))
    else localStorage.removeItem(ACTIVE_KEY)
  } catch {}
}

export const loadView = () => {
  const session = readSession(VIEW_KEY)
  if (!session?.value || !['chat', 'images', 'library', 'scheduled', 'plugins', 'explore'].includes(session.value)
    || Date.now() - session.at > SESSION_WINDOW) {
    try { localStorage.removeItem(VIEW_KEY) } catch {}
    return 'chat'
  }
  return session.value
}

export const saveView = (value) => {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify({ value, at: Date.now() }))
  } catch {}
}

export const loadMemory = () => {
  try {
    const value = JSON.parse(localStorage.getItem(MEMORY_KEY) || '[]')
    return Array.isArray(value) ? value.filter((item) => item && typeof item.text === 'string') : []
  } catch {
    return []
  }
}

export const saveMemory = (value) => {
  try {
    localStorage.setItem(MEMORY_KEY, JSON.stringify(value.slice(-40)))
  } catch {}
}

const loadImageUsage = () => {
  try {
    const value = JSON.parse(localStorage.getItem(IMAGE_KEY) || '[]')
    return Array.isArray(value) ? value.filter((time) => Number.isFinite(time)) : []
  } catch {
    return []
  }
}

export const imageAttachmentsLeft = () => {
  const now = Date.now()
  return Math.max(0, IMAGE_LIMIT - loadImageUsage().filter((time) => now - time < IMAGE_WINDOW).length)
}

export const recordImageAttachments = (count = 1) => {
  const now = Date.now()
  const recent = loadImageUsage().filter((time) => now - time < IMAGE_WINDOW)
  if (count > IMAGE_LIMIT - recent.length) return false
  try {
    localStorage.setItem(IMAGE_KEY, JSON.stringify([...recent, ...Array(count).fill(now)]))
  } catch {}
  return true
}

export const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
