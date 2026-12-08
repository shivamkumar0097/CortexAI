import { useEffect, useRef, useState } from 'react'
import { Menu } from 'lucide-react'
import Sidebar from './components/Sidebar.jsx'
import ChatView from './components/ChatView.jsx'
import SettingsModal from './components/SettingsModal.jsx'
import AuthModal from './components/AuthModal.jsx'
import Toaster from './components/Toaster.jsx'
import CommandPalette from './components/CommandPalette.jsx'
import {
  ImagesPanel, LibraryPanel, ScheduledPanel, PluginsPanel, ExplorePanel,
} from './components/Panels.jsx'
import { MODELS, loadConversations, saveConversations, loadMemory, saveMemory, loadSettings, saveSettings, loadActiveId, saveActiveId, loadView, saveView, uid } from './lib/storage.js'
import { showToast } from './lib/toast.js'
import { buildDocumentContext } from './lib/documentContext.js'
import {
  isFirebaseConfigured, loadCloud, onAuthChange, saveCloud, signOutUser,
} from './lib/firebase.js'

export default function App() {
  const [conversations, setConversations] = useState(loadConversations)
  const [activeId, setActiveId] = useState(loadActiveId)
  const [settings, setSettings] = useState(loadSettings)
  const [memory, setMemory] = useState(loadMemory)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [think, setThink] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [view, setView] = useState(loadView)
  const [streaming, setStreaming] = useState(false)
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [cloudLoading, setCloudLoading] = useState(false)
  const [cloudReady, setCloudReady] = useState(false)
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true)
  const [justOnline, setJustOnline] = useState(false)
  const abortRef = useRef(null)
  const titleRequestedRef = useRef(new Set())
  const memoryRequestedRef = useRef(new Set())
  const mainRef = useRef(null)
  const onlineTimerRef = useRef(null)
  const historyReadyRef = useRef(false)
  const navRef = useRef({ view, activeId, settingsOpen, authOpen, sidebarOpen })
  navRef.current = { view, activeId, settingsOpen, authOpen, sidebarOpen }
  const conversationsRef = useRef(conversations)
  conversationsRef.current = conversations

  useEffect(() => saveConversations(conversations), [conversations])
  useEffect(() => saveSettings(settings), [settings])
  useEffect(() => saveMemory(memory), [memory])
  useEffect(() => { saveView(view) }, [view])
  useEffect(() => onAuthChange((next) => { setUser(next); setAuthLoading(false) }), [])
  useEffect(() => {
    const theme = settings.theme === 'light' ? 'light' : 'dark'
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
  }, [settings.theme])
  useEffect(() => {
    document.documentElement.dataset.accent = ['cyan', 'emerald', 'rose', 'amber', 'violet'].includes(settings.accent) ? settings.accent : 'indigo'
  }, [settings.accent])
  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!historyReadyRef.current) {
      window.history.replaceState({ cortexai: true }, '')
      window.history.pushState({ cortexai: true }, '')
      historyReadyRef.current = true
    }
    const onPopState = () => {
      const current = navRef.current
      if (current.settingsOpen) setSettingsOpen(false)
      else if (current.authOpen) setAuthOpen(false)
      else if (current.sidebarOpen) setSidebarOpen(false)
      else if (current.view !== 'chat' || current.activeId) {
        setView('chat')
        setActiveId(null)
      }
      window.history.pushState({ cortexai: true }, '')
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true)
      setJustOnline(true)
      if (user && cloudReady) saveCloud(user.uid, conversations, settings).catch(() => {})
      clearTimeout(onlineTimerRef.current)
      onlineTimerRef.current = setTimeout(() => setJustOnline(false), 2500)
    }
    const handleOffline = () => {
      setOnline(false)
      setJustOnline(false)
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      clearTimeout(onlineTimerRef.current)
    }
  }, [user, cloudReady, conversations, settings])

  useEffect(() => {
    const isMobile = () => window.matchMedia('(max-width: 767px)').matches
    const inHorizontalScroller = (target) => {
      let node = target instanceof Element ? target : null
      while (node && node !== document.body) {
        const style = window.getComputedStyle(node)
        if (/(auto|scroll)/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 4) return true
        node = node.parentElement
      }
      return false
    }
    const keyboardOpen = () => {
      const active = document.activeElement
      if (active instanceof Element && active.closest('input, textarea, select, [contenteditable="true"]')) return true
      const viewport = window.visualViewport
      return Boolean(viewport && window.innerHeight - viewport.height > 120)
    }
    let startX = null
    let startY = 0
    let startTime = 0
    let blocked = false
    const onStart = (event) => {
      if (!isMobile() || event.touches.length !== 1 || keyboardOpen()) { startX = null; return }
      const target = event.target
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) { startX = null; return }
      startX = event.touches[0].clientX
      startY = event.touches[0].clientY
      startTime = Date.now()
      blocked = inHorizontalScroller(target)
    }
    const onEnd = (event) => {
      if (startX === null) return
      const touch = event.changedTouches[0]
      const dx = touch.clientX - startX
      const dy = touch.clientY - startY
      const elapsed = Date.now() - startTime
      startX = null
      if (blocked || elapsed > 700) return
      if (Math.abs(dx) < 55 || Math.abs(dy) > Math.abs(dx) * 0.7) return
      if (dx > 0 && !sidebarOpen && !keyboardOpen()) setSidebarOpen(true)
      else if (dx < 0 && sidebarOpen) setSidebarOpen(false)
    }
    const onCancel = () => { startX = null }
    document.addEventListener('touchstart', onStart, { passive: true })
    document.addEventListener('touchend', onEnd, { passive: true })
    document.addEventListener('touchcancel', onCancel, { passive: true })
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', onCancel)
    }
  }, [sidebarOpen])

  useEffect(() => {
    if (!user) {
      setCloudReady(false)
      return
    }
    let cancelled = false
    setCloudLoading(true)
    const local = loadConversations()
    const mergeLocalImages = (cloudConversations) => cloudConversations.map((conversation) => {
      const localConversation = local.find((item) => item.id === conversation.id)
      if (!localConversation?.messages?.length) return conversation
      return {
        ...conversation,
        messages: conversation.messages.map((message) => {
          if (message.attachments?.some((item) => item.dataUrl)) return message
          const localMessage = localConversation.messages.find((item) => item.id === message.id)
          const attachments = localMessage?.attachments
          return attachments?.some((item) => item.dataUrl) ? { ...message, attachments } : message
        }),
      }
    })
    loadCloud(user.uid)
      .then(async (data) => {
        if (cancelled) return
        if (data?.conversations?.length) {
          setConversations(mergeLocalImages(data.conversations))
          setActiveId((prev) => (prev && data.conversations.some((item) => item.id === prev)) ? prev : null)
          if (data.settings) setSettings((prev) => ({ ...prev, ...data.settings }))
        } else {
          const initial = local.length ? local : conversations
          if (local.length && !conversations.length) setConversations(local)
          await saveCloud(user.uid, initial, settings)
        }
      })
      .catch((error) => {
        if (cancelled) return
        if (!conversations.length && local.length) setConversations(local)
        if (navigator.onLine) showToast(`Could not load cloud history: ${error?.code || error?.message || 'unknown'}`, 'error')
      })
      .finally(() => { if (!cancelled) { setCloudLoading(false); setCloudReady(true) } })
    return () => { cancelled = true }
  }, [user])

  useEffect(() => {
    if (!user || !cloudReady || cloudLoading) return
    const timer = setTimeout(() => {
      saveCloud(user.uid, conversations, settings)
        .catch((error) => { if (navigator.onLine) showToast(`Cloud sync failed: ${error?.code || error?.message || 'unknown'}`, 'error') })
    }, streaming ? 300 : 0)
    return () => clearTimeout(timer)
  }, [conversations, settings, user, cloudLoading, cloudReady, streaming])

  const active = conversations.find((item) => item.id === activeId) || null
  const messages = active?.messages || []

  useEffect(() => { saveActiveId(activeId) }, [activeId, messages.length])

  const patchConversation = (id, updater) => {
    setConversations((prev) => prev.map((item) => (item.id === id ? updater(item) : item)))
  }

  const renameChat = (id, title) => patchConversation(id, (item) => ({ ...item, title, titleLocked: true, autoTitled: true }))

  const togglePin = (id) => patchConversation(id, (item) => ({ ...item, pinned: !item.pinned }))

  const setChatFolder = (id, folder) => patchConversation(id, (item) => ({
    ...item,
    folder: folder ? String(folder).trim().slice(0, 40) : null,
  }))

  const exportChat = (format = 'md') => {
    if (!active || !messages.length) {
      showToast('Nothing to export in this chat', 'info')
      return
    }
    const stamp = new Date().toISOString().slice(0, 10)
    if (format === 'pdf') {
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(active.title || 'Chat')}</title><style>body{font:14px/1.7 system-ui,sans-serif;max-width:760px;margin:40px auto;color:#111}h1{font-size:24px}h2{font-size:15px;margin-top:28px;color:#555}p{white-space:pre-wrap}pre{background:#f4f4f5;padding:12px;border-radius:8px;overflow:auto}hr{border:0;border-top:1px solid #ddd}@media print{body{margin:0}}</style></head><body><h1>${escapeHtml(active.title || 'Chat')}</h1>${messages.map((message) => `<h2>${message.role === 'user' ? 'You' : 'CortexAI'}</h2><p>${escapeHtml(message.content || '')}</p>`).join('<hr>')}</body></html>`
      const printWindow = window.open('', '_blank')
      if (!printWindow) {
        showToast('Allow popups to export as PDF', 'error')
        return
      }
      printWindow.document.write(html)
      printWindow.document.close()
      setTimeout(() => printWindow.print(), 350)
      return
    }
    const lines = [`# ${active.title || 'Chat'}`, '']
    for (const message of messages) {
      lines.push(`## ${message.role === 'user' ? 'You' : 'CortexAI'}`, '', message.content || '', '')
      const names = (message.attachments || []).map((item) => item.name).filter(Boolean)
      if (names.length) lines.push(`Attachments: ${names.join(', ')}`, '')
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${String(active.title || 'chat').replace(/[^\w\s-]/g, '').trim().slice(0, 40) || 'chat'}-${stamp}.md`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    showToast('Chat exported as Markdown', 'success')
  }

  const buildUserContext = () => conversations
    .filter((item) => item.messages?.length)
    .slice(0, 8)
    .map((item) => {
      const first = item.messages.find((message) => message.role === 'user')
      const snippet = String(first?.content || '').replace(/\s+/g, ' ').slice(0, 80)
      return `${item.title || 'New chat'}${snippet ? `: ${snippet}` : ''}`
    })
    .join(' | ')
    .slice(0, 1200)

  const generateFollowups = async (id, messageId, history, reply) => {
    try {
      const recent = history.slice(-4).map((item) => ({
        role: item.role,
        content: String(typeof item.content === 'string' ? item.content : '').slice(0, 500),
      })).filter((item) => item.content)
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'followups',
          messages: [...recent, { role: 'assistant', content: reply.slice(0, 600) }],
        }),
      })
      const data = await response.json()
      const suggestions = Array.isArray(data.suggestions) ? data.suggestions.slice(0, 3) : []
      if (suggestions.length) {
        patchConversation(id, (item) => ({
          ...item,
          messages: item.messages.map((message) =>
            message.id === messageId ? { ...message, followups: suggestions } : message,
          ),
        }))
      }
    } catch {}
  }

  const extractMemory = async (history) => {
    if (settings?.features?.memory === false) return
    const lastUser = [...history].reverse().find((item) => item.role === 'user')
    const text = typeof lastUser?.content === 'string'
      ? lastUser.content
      : (Array.isArray(lastUser?.content) ? String(lastUser.content.find((part) => part?.type === 'text')?.text || '') : '')
    if (!text || text.trim().length < 12) return
    const signature = text.trim().slice(0, 120)
    if (memoryRequestedRef.current.has(signature)) return
    memoryRequestedRef.current.add(signature)
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'memory', text: text.slice(0, 2000) }),
      })
      const data = await response.json()
      const facts = Array.isArray(data.facts) ? data.facts : []
      if (!facts.length) return
      setMemory((prev) => {
        const next = [...prev]
        for (const fact of facts) {
          const value = String(fact).trim().slice(0, 160)
          if (value && !next.some((item) => item.text.toLowerCase() === value.toLowerCase())) {
            next.push({ id: uid(), text: value, createdAt: Date.now() })
          }
        }
        return next.slice(-40)
      })
    } catch {}
  }

  const streamReply = async (id, history, think = false, documents = []) => {
    const assistantId = uid()
    patchConversation(id, (item) => ({
      ...item,
      messages: [...item.messages, { id: assistantId, role: 'assistant', content: '', createdAt: Date.now() }],
    }))

    const controller = new AbortController()
    abortRef.current = controller
    setStreaming(true)
    let full = ''
    let shown = ''
    let finished = false
    let aborted = false
    let failed = false
    let followupsStarted = false
    let timer = null
    const question = [...history].reverse().find((item) => item.role === 'user')?.content
    const documentContext = buildDocumentContext(documents, typeof question === 'string' ? question : '')
    const paint = (text) => patchConversation(id, (item) => ({
      ...item,
      messages: item.messages.map((message) =>
        message.id === assistantId ? { ...message, content: text } : message,
      ),
    }))
    const reveal = () => {
      if (shown.length < full.length) {
        let end = full.length
        for (let i = shown.length; i < full.length; i += 1) {
          if (full[i] === ' ' || full[i] === '\n') { end = i + 1; break }
        }
        shown = full.slice(0, end)
        paint(shown)
      } else if (finished) {
        clearInterval(timer)
        setStreaming(false)
        if (!aborted && !failed) {
          extractMemory(history)
          maybeGenerateTitle(id, history, full)
          if (!followupsStarted) {
            followupsStarted = true
            generateFollowups(id, assistantId, history, full)
          }
        }
      }
    }
    timer = setInterval(reveal, 20)
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history,
          model: settings.model,
          systemPrompt: settings.systemPrompt,
          context: buildUserContext(),
          documentContext,
          memory: memory.map((item) => item.text),
          search: settings?.features?.webSearch !== false,
          think,
        }),
      })
      if (!response.ok || !response.body) throw new Error(await response.text())
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        full += decoder.decode(value, { stream: true })
      }
      finished = true
    } catch (error) {
      if (error?.name === 'AbortError') {
        aborted = true
        clearInterval(timer)
        if (full.trim()) {
          paint(full)
        } else {
          patchConversation(id, (item) => ({
            ...item,
            messages: item.messages.filter((message) => message.id !== assistantId),
          }))
        }
        setStreaming(false)
      } else {
        failed = true
        const offline = !navigator.onLine || error instanceof TypeError
        showToast(offline ? 'You’re offline — message not sent.' : (error?.message || 'Request failed'), 'error')
        full = offline ? 'You’re offline. Reconnect and try again.' : fullText(error)
        shown = full
        paint(full)
      }
      finished = true
    } finally {
      abortRef.current = null
    }
  }

  const maybeGenerateTitle = async (id, history, reply) => {
    if (titleRequestedRef.current.has(id)) return
    const current = conversationsRef.current.find((item) => item.id === id)
    if (!current || current.titleLocked || current.autoTitled || (current.title && current.title !== 'New Chat')) return
    titleRequestedRef.current.add(id)
    let title = ''
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'title',
          messages: [...history.slice(-2), { role: 'assistant', content: String(reply || '').slice(0, 900) }],
        }),
      })
      const data = await response.json()
      title = String(data.title || '').slice(0, 60)
    } catch {}
    if (!title) {
      title = String(history.find((item) => item.role === 'user')?.content || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40) || 'New Chat'
    }
    setConversations((prev) => prev.map((item) => {
      if (item.id !== id || item.titleLocked || item.autoTitled || (item.title && item.title !== 'New Chat')) return item
      return { ...item, title, autoTitled: true }
    }))
  }

  const toApiMessage = (message, images) => {
    if (!images.length) return { role: message.role, content: message.content }
    return {
      role: message.role,
      content: [
        ...(message.content ? [{ type: 'text', text: message.content }] : []),
        ...images.map((image) => ({ type: 'image_url', image_url: { url: image.dataUrl } })),
      ],
    }
  }

  const buildApiHistory = (items) => {
    let budget = 3
    const built = []
    for (let index = items.length - 1; index >= 0; index -= 1) {
      const message = items[index]
      const images = (message.attachments || []).filter((item) => item.kind === 'image' && item.dataUrl)
      const allowed = images.slice(Math.max(0, images.length - budget))
      budget -= allowed.length
      built.push(toApiMessage(message, allowed))
    }
    return built.reverse()
  }

  const send = async (text, think = false, attachments = []) => {
    if (!navigator.onLine) {
      showToast('You’re offline — reconnect to send messages.', 'info')
      return
    }
    let id = activeId
    if (!id) {
      id = uid()
      setActiveId(id)
      setConversations((prev) => [{ id, title: 'New Chat', messages: [], createdAt: Date.now() }, ...prev])
    }
    const userMessage = { id: uid(), role: 'user', content: text, createdAt: Date.now() }
    if (attachments.length) userMessage.attachments = attachments
    const history = buildApiHistory([...messages, userMessage])
    const documents = [...messages, userMessage]
      .flatMap((message) => (message.attachments || []).filter((attachment) => attachment.kind === 'document'))
    patchConversation(id, (item) => ({
      ...item,
      title: item.messages.length === 0 ? 'New Chat' : item.title,
      messages: [...item.messages, userMessage],
    }))
    await streamReply(id, history, think, documents)
  }

  const regenerate = async (messageId) => {
    if (!navigator.onLine) {
      showToast('You’re offline — reconnect to regenerate a reply.', 'info')
      return
    }
    const conversation = conversations.find((item) => item.id === activeId)
    if (!conversation) return
    const index = conversation.messages.findIndex((message) => message.id === messageId)
    if (index < 0) return
    const kept = conversation.messages.slice(0, index)
    const history = kept.map(({ role, content }) => ({ role, content }))
    const documents = kept.flatMap((message) => (message.attachments || []).filter((attachment) => attachment.kind === 'document'))
    setConversations((prev) => prev.map((item) => (item.id === activeId ? { ...item, messages: kept } : item)))
    await streamReply(activeId, history, false, documents)
  }

  const stop = () => abortRef.current?.abort()

  const openSidebar = () => {
    if (sidebarCollapsed) setSidebarCollapsed(false)
    else setSidebarOpen(true)
  }

  const handleSignOut = async () => {
    await signOutUser()
    showToast('Signed out', 'info')
  }

  const newChat = () => {
    setConversations((prev) => prev.filter((item) => item.messages.length > 0))
    setActiveId(null)
    setView('chat')
  }

  const removeChat = (id) => {
    setConversations((prev) => {
      const next = prev.filter((item) => item.id !== id)
      if (id === activeId) setActiveId(null)
      return next
    })
  }

  const clearAll = () => {
    setConversations([])
    setActiveId(null)
    showToast('All chats cleared', 'info')
  }

  const openChat = (id) => {
    setActiveId(id)
    setView('chat')
  }

  const toggleStar = (messageId) => {
    if (!activeId) return
    patchConversation(activeId, (item) => ({
      ...item,
      messages: item.messages.map((message) =>
        message.id === messageId ? { ...message, starred: !message.starred } : message,
      ),
    }))
  }

  const setFeedback = (messageId, type) => {
    if (!activeId) return
    patchConversation(activeId, (item) => ({
      ...item,
      messages: item.messages.map((message) =>
        message.id === messageId ? { ...message, feedback: message.feedback === type ? null : type } : message,
      ),
    }))
    showToast('Feedback noted — thanks!', 'success')
  }

  const deleteMessage = (messageId) => {
    if (!activeId) return
    patchConversation(activeId, (item) => ({
      ...item,
      messages: item.messages.filter((message) => message.id !== messageId),
    }))
    showToast('Message deleted', 'info')
  }

  const changeModel = (model) => {
    setSettings((prev) => ({ ...prev, model }))
    showToast(`Model set to ${model}`, 'info')
  }

  const toggleFeature = (key, enabled) => {
    setSettings((prev) => ({ ...prev, features: { ...prev.features, [key]: enabled } }))
    showToast(`${key} ${enabled ? 'enabled' : 'disabled'}`, 'success')
  }

  const sendPrompt = (text) => {
    setView('chat')
    send(text)
  }

  const panelProps = {
    conversations,
    onOpenChat: openChat,
    onBack: () => setView('chat'),
  }

  return (
    <div className="app-surface flex h-full w-full bg-[#08080a] text-white/90">
      {(!online || justOnline) && (
        <div
          className={`status-banner pointer-events-none fixed left-1/2 top-2 z-[60] -translate-x-1/2 rounded-full px-3 py-1.5 text-[12px] shadow-lg ring-1 ${
            online
              ? 'status-online text-emerald-200 ring-emerald-400/25'
              : 'status-offline text-amber-200 ring-amber-400/25'
          }`}
        >
          {online ? 'Back online — synced' : 'Offline — you can browse chats, sending paused'}
        </div>
      )}
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onSelect={openChat}
        onNew={newChat}
        onDelete={removeChat}
        onRename={renameChat}
        onSettings={() => setSettingsOpen(true)}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((value) => !value)}
        user={user}
        authLoading={authLoading}
        onAuthOpen={() => setAuthOpen(true)}
        onSignOut={handleSignOut}
        isFirebaseConfigured={isFirebaseConfigured}
        view={view}
        onNavigate={setView}
        theme={settings.theme}
        onToggleTheme={() => setSettings((prev) => ({ ...prev, theme: prev.theme === 'light' ? 'dark' : 'light' }))}
        onTogglePin={togglePin}
        onSetFolder={setChatFolder}
        onOpenPalette={() => setPaletteOpen(true)}
      />
      <main ref={mainRef} className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="icon-btn absolute left-3 top-3 z-30 grid h-8 w-8 place-items-center rounded-lg text-white/50 hover:bg-white/[0.07] md:hidden"
          aria-label="Open menu"
        >
          <Menu size={19} />
        </button>
        {view === 'chat' && (
          <ChatView
            messages={messages}
            streaming={streaming}
            online={online}
            onSend={send}
            onStop={stop}
            settings={settings}
            sidebarCollapsed={sidebarCollapsed}
            onOpenSidebar={openSidebar}
            onToggleStar={toggleStar}
            onFeedback={setFeedback}
            onRegenerate={regenerate}
            onDeleteMessage={deleteMessage}
            onModelChange={changeModel}
            onPrompt={sendPrompt}
            think={think}
            onToggleThink={() => setThink((value) => !value)}
            onNewChat={newChat}
            onExport={() => exportChat('md')}
            onClearChats={clearAll}
            onToggleTheme={() => setSettings((prev) => ({ ...prev, theme: prev.theme === 'light' ? 'dark' : 'light' }))}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
        {view === 'images' && <ImagesPanel {...panelProps} />}
        {view === 'library' && <LibraryPanel {...panelProps} />}
        {view === 'scheduled' && <ScheduledPanel onBack={() => setView('chat')} />}
        {view === 'plugins' && <PluginsPanel settings={settings} onToggleFeature={toggleFeature} onBack={() => setView('chat')} />}
        {view === 'explore' && <ExplorePanel onPrompt={sendPrompt} onBack={() => setView('chat')} />}
      </main>
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onSave={(value) => { setSettings((prev) => ({ ...prev, ...value })); setSettingsOpen(false) }}
          onClear={() => { setConversations([]); setActiveId(null); setSettingsOpen(false) }}
          onExport={exportChat}
        />
      )}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        conversations={conversations}
        onOpenChat={openChat}
        onNew={newChat}
        onModelChange={changeModel}
        models={MODELS}
        onNavigate={setView}
        onSettings={() => setSettingsOpen(true)}
        theme={settings.theme}
        onToggleTheme={() => setSettings((prev) => ({ ...prev, theme: prev.theme === 'light' ? 'dark' : 'light' }))}
        onExport={exportChat}
        think={think}
        onToggleThink={() => setThink((value) => !value)}
      />
      <Toaster />
    </div>
  )
}

const fullText = (error) => `Sorry, something went wrong.\n\n\`\`\`\n${error?.message || error}\n\`\`\``

const escapeHtml = (value) => String(value || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
