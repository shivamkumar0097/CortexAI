import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarClock, Compass, Download, FileText, Image as ImageIcon, Library,
  MessageSquare, Moon, Palette, Plug, Plus, Search, Settings2, Sparkles, Sun, X,
} from 'lucide-react'

const PANELS = [
  { key: 'images', label: 'Images', icon: ImageIcon },
  { key: 'library', label: 'Library', icon: Library },
  { key: 'scheduled', label: 'Scheduled', icon: CalendarClock },
  { key: 'plugins', label: 'Plugins', icon: Plug },
  { key: 'explore', label: 'Explore', icon: Compass },
]

export default function CommandPalette({ open, onClose, conversations, onOpenChat, onNew, onModelChange, models, onNavigate, onSettings, onToggleTheme, theme, onExport, onToggleThink, think }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)

  const actions = useMemo(() => {
    const list = [
      { id: 'new', group: 'Actions', label: 'New chat', hint: 'Start fresh', icon: Plus, run: onNew },
      { id: 'theme', group: 'Actions', label: `Switch to ${theme === 'light' ? 'dark' : 'light'} mode`, hint: 'Appearance', icon: theme === 'light' ? Moon : Sun, run: onToggleTheme },
      { id: 'think', group: 'Actions', label: think ? 'Turn Think mode off' : 'Turn Think mode on', hint: 'Reasoning', icon: Sparkles, run: onToggleThink },
      { id: 'settings', group: 'Actions', label: 'Settings', hint: 'Model, appearance, system prompt', icon: Settings2, run: onSettings },
      { id: 'export-md', group: 'Actions', label: 'Export chat as Markdown', hint: 'Download .md', icon: FileText, run: () => onExport('md') },
      { id: 'export-pdf', group: 'Actions', label: 'Export chat as PDF', hint: 'Print / save as PDF', icon: Download, run: () => onExport('pdf') },
      ...conversations.slice(0, 10).map((chat) => ({
        id: `chat-${chat.id}`,
        group: 'Chats',
        label: chat.title || 'New conversation',
        hint: 'Open chat',
        icon: MessageSquare,
        run: () => onOpenChat(chat.id),
      })),
      ...models.map((model) => ({
        id: `model-${model}`,
        group: 'Models',
        label: model,
        hint: 'Switch model',
        icon: Sparkles,
        run: () => onModelChange(model),
      })),
      ...PANELS.map(({ key, label, icon }) => ({
        id: `panel-${key}`,
        group: 'Panels',
        label: `Open ${label}`,
        hint: 'Panel',
        icon,
        run: () => onNavigate(key),
      })),
    ]
    return list
  }, [conversations, models, theme, think, onNew, onOpenChat, onModelChange, onToggleTheme, onToggleThink, onNavigate, onSettings, onExport])

  const filtered = useMemo(() => actions
    .filter((action) => `${action.label} ${action.hint || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 12), [actions, query])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    const timer = setTimeout(() => inputRef.current?.focus(), 20)
    return () => clearTimeout(timer)
  }, [open])

  useEffect(() => setActive(0), [query])

  if (!open) return null

  const select = (action) => {
    action.run()
    onClose()
  }

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((value) => (value + 1) % Math.max(1, filtered.length))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((value) => (value - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (filtered[active]) select(filtered[active])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
    }
  }

  return (
    <div className="palette-overlay fixed inset-0 z-[90] flex items-start justify-center bg-black/70 p-4 pt-[12vh] backdrop-blur-sm" onClick={onClose}>
      <div className="palette-panel modal-in w-full max-w-[600px] overflow-hidden rounded-2xl border shadow-2xl" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4">
          <Search size={16} className="shrink-0 text-white/40" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search chats, models and commands..."
            className="min-w-0 flex-1 bg-transparent py-3.5 text-[13px] text-white/90 outline-none placeholder:text-white/30"
            aria-label="Search commands"
          />
          <button type="button" onClick={onClose} className="grid h-6 w-6 place-items-center rounded-md text-white/35 hover:bg-white/10 hover:text-white" aria-label="Close">
            <X size={14} />
          </button>
        </div>
        <div className="max-h-[52vh] overflow-y-auto p-1.5">
          {filtered.length === 0 && (
            <p className="px-3 py-6 text-center text-[12px] text-white/35">No matching command</p>
          )}
          {filtered.map((action, index) => {
            const Icon = action.icon
            const showGroup = index === 0 || filtered[index - 1].group !== action.group
            return (
              <div key={action.id}>
                {showGroup && <p className="palette-group">{action.group}</p>}
                <button
                  type="button"
                  onClick={() => select(action)}
                  onMouseEnter={() => setActive(index)}
                  className={`palette-row flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left ${index === active ? 'palette-active' : ''}`}
                >
                  <Icon size={15} strokeWidth={1.8} className="shrink-0 text-indigo-200" />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-white/85">{action.label}</span>
                  <span className="palette-hint shrink-0 text-[10.5px] text-white/30">{action.hint}</span>
                </button>
              </div>
            )
          })}
        </div>
        <div className="palette-foot flex items-center gap-3 border-t border-white/[0.08] px-4 py-2 text-[10px] text-white/30">
          <span>↑↓ navigate</span><span>↵ select</span><span>esc close</span>
          <span className="ml-auto flex items-center gap-1"><Palette size={11} /> CortexAI</span>
        </div>
      </div>
    </div>
  )
}
