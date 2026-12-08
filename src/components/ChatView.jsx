import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowDown, ArrowUp, Check, ChevronDown, Eye, File as FileIcon, FileText,
  Globe2, Image as ImageIcon, Loader2, Menu, Mic, Moon, Paperclip, Plus, Settings,
  Square, Trash2, UploadCloud, WifiOff, X,
} from 'lucide-react'
import Message from './Message.jsx'
import { MODELS, imageAttachmentsLeft, recordImageAttachments } from '../lib/storage.js'
import { CAPABILITIES } from '../lib/capabilities.js'
import { getFileKind } from '../lib/documentContext.js'
import { showToast } from '../lib/toast.js'

function Composer({ value, onChange, onSend, onStop, streaming, online, think, onToggleThink, features, attachments, onAttachmentsChange, model, onModelChange, ambient, onFocus, onNewChat, onExport, onClearChats, onToggleTheme, onOpenSettings, hasMessages }) {
  const textareaRef = useRef(null)
  const fileRef = useRef(null)
  const recognitionRef = useRef(null)
  const attachBtnRef = useRef(null)
  const attachMenuRef = useRef(null)
  const [attachOpen, setAttachOpen] = useState(false)
  const [modelOpen, setModelOpen] = useState(false)
  const modelBtnRef = useRef(null)
  const modelMenuRef = useRef(null)
  const [listening, setListening] = useState(false)
  const [processing, setProcessing] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [previewDoc, setPreviewDoc] = useState(null)
  const [slashIndex, setSlashIndex] = useState(0)
  const slashActive = value.startsWith('/') && !/\s/.test(value) && !streaming
  const slashQuery = slashActive ? value.slice(1).toLowerCase() : ''
  const slashCommands = [
    { name: 'new', label: 'New chat', icon: Plus, run: onNewChat },
    ...(hasMessages ? [{ name: 'export', label: 'Export this chat as Markdown', icon: FileText, run: onExport }] : []),
    { name: 'model', label: 'Change model', icon: Globe2, run: () => setModelOpen(true) },
    { name: 'theme', label: 'Toggle light / dark theme', icon: Moon, run: onToggleTheme },
    { name: 'settings', label: 'Open settings', icon: Settings, run: onOpenSettings },
    { name: 'clear', label: 'Clear all chats', icon: Trash2, run: onClearChats },
  ]
  const slashMatches = slashActive
    ? slashCommands.filter((item) => item.name.includes(slashQuery) || item.label.toLowerCase().includes(slashQuery))
    : []
  const runSlash = (command) => {
    onChange('')
    setSlashIndex(0)
    command.run?.()
    textareaRef.current?.focus()
  }

  useEffect(() => { setSlashIndex(0) }, [value])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`
  }, [value])

  useEffect(() => () => recognitionRef.current?.stop(), [])

  useEffect(() => {
    if (!attachOpen) return
    const close = (event) => {
      if (!attachMenuRef.current?.contains(event.target) && !attachBtnRef.current?.contains(event.target)) setAttachOpen(false)
    }
    const escape = (event) => { if (event.key === 'Escape') setAttachOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [attachOpen])

  useEffect(() => {
    if (!modelOpen) return
    const close = (event) => {
      if (!modelMenuRef.current?.contains(event.target) && !modelBtnRef.current?.contains(event.target)) setModelOpen(false)
    }
    const escape = (event) => { if (event.key === 'Escape') setModelOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [modelOpen])

  const pick = (accept) => {
    if (fileRef.current) {
      fileRef.current.accept = accept
      fileRef.current.value = ''
      fileRef.current.click()
    }
    setAttachOpen(false)
  }

  const submit = (event) => {
    event.preventDefault()
    const text = value.trim()
    if ((!text && !attachments.length) || streaming) return
    if (!online) {
      showToast('You’re offline — reconnect to send this message.', 'info')
      return
    }
    const imageCount = attachments.filter((attachment) => attachment.kind === 'image').length
    if (imageCount && !recordImageAttachments(imageCount)) {
      showToast('Image limit reached — 7 images per 24 hours.', 'error')
      return
    }
    onSend(text, attachments)
    onChange('')
    onAttachmentsChange([])
  }

  const readImageDataUrl = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const image = new Image()
      image.onload = () => {
        const maxSide = 1024
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.width * scale))
        canvas.height = Math.max(1, Math.round(image.height * scale))
        const context = canvas.getContext('2d')
        context.fillStyle = '#ffffff'
        context.fillRect(0, 0, canvas.width, canvas.height)
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.75))
      }
      image.onerror = reject
      image.src = reader.result
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })

  const handleFiles = async (files) => {
    const list = Array.from(files || [])
    if (!list.length) return
    const readDataUrl = (file) => new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
    for (const file of list) {
      try {
        if (file.type.startsWith('image/')) {
          const dataUrl = await readImageDataUrl(file)
          onAttachmentsChange((prev) => [...prev, { name: file.name, dataUrl, kind: 'image' }])
          showToast(`${file.name} attached`, 'success')
          continue
        }
        if (getFileKind(file)) {
          setProcessing({ name: file.name, progress: 5 })
          const { extractDocument } = await import('../lib/documents.js')
          const document = await extractDocument(file, (progress) => setProcessing({ name: file.name, progress }))
          onAttachmentsChange((prev) => [...prev, document])
          showToast(`${file.name} ready to chat`, 'success')
          setProcessing(null)
          continue
        }
        const dataUrl = await readDataUrl(file)
        onAttachmentsChange((prev) => [...prev, { name: file.name, dataUrl, kind: 'file' }])
        showToast(`${file.name} attached`, 'success')
      } catch (error) {
        setProcessing(null)
        showToast(error?.message || `Could not read ${file.name}`, 'error')
      }
    }
  }

  const handleFile = (event) => {
    handleFiles(event.target.files)
    event.target.value = ''
  }

  const handleDrop = (event) => {
    event.preventDefault()
    setDragging(false)
    handleFiles(event.dataTransfer?.files)
  }

  const toggleVoice = () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      showToast('Voice input is not supported in this browser', 'error')
      return
    }
    if (listening) {
      recognitionRef.current?.stop()
      return
    }
    const recognition = new Recognition()
    recognition.lang = 'en-US'
    recognition.interimResults = false
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript
      onChange(`${value}${value ? ' ' : ''}${transcript}`)
    }
    recognition.onerror = () => {
      setListening(false)
      showToast('Voice input failed', 'error')
    }
    recognition.onend = () => setListening(false)
    recognitionRef.current = recognition
    recognition.start()
    setListening(true)
  }

  const showFiles = features?.files !== false
  const showThink = features?.think !== false
  const showVoice = features?.voice !== false
  const shortModel = String(model || '').split('/').pop()
  const isMobileView = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches

  return (
    <form
      onSubmit={submit}
      onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false) }}
      onDrop={handleDrop}
      className={`composer relative w-full ${ambient ? 'composer-tinted' : ''}`}
    >
      {slashActive && slashMatches.length > 0 && (
        <div className="slash-menu modal-in absolute bottom-[calc(100%+8px)] left-1 right-1 z-40 max-h-[min(50vh,340px)] overflow-y-auto rounded-xl p-1.5">
          <div className="flex items-center justify-between gap-3 px-2.5 py-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-white/35">Quick commands</span>
            <span className="hidden text-[10px] text-white/25 sm:block">↑↓ navigate · Enter run · Esc close</span>
          </div>
          {slashMatches.map((command, index) => {
            const Icon = command.icon
            return (
              <button
                key={command.name}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => runSlash(command)}
                className={`icon-btn flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] ${
                  index === Math.min(slashIndex, slashMatches.length - 1)
                    ? 'bg-white/[0.1] text-white'
                    : 'text-white/70 hover:bg-white/[0.06]'
                }`}
              >
                <Icon size={15} strokeWidth={1.8} className="shrink-0 opacity-70" />
                <span className="min-w-0 flex-1 truncate">{command.label}</span>
                <kbd className="rounded border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-sans text-[10px] text-white/40">/{command.name}</kbd>
              </button>
            )
          })}
        </div>
      )}
      {dragging && (
        <div className="drop-overlay absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 rounded-[22px]">
          <UploadCloud size={22} strokeWidth={1.7} />
          <span className="text-[12.5px] font-medium">Drop a PDF, DOCX or TXT to analyze</span>
        </div>
      )}
      {attachments.length > 0 && (
        <div className="composer-attachments flex flex-wrap gap-2 px-4 pt-3">
          {attachments.map((attachment, index) => (
            <div key={index} className="group relative overflow-hidden rounded-xl border border-white/10">
              {attachment.kind === 'image' ? (
                <img src={attachment.dataUrl} alt={attachment.name} className="h-14 w-auto max-w-[110px] rounded-lg bg-black/30 object-contain sm:h-16 sm:max-w-[140px]" />
              ) : attachment.kind === 'document' ? (
                <div className="flex items-center gap-2 bg-white/[0.04] py-2 pl-2.5 pr-11">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-500/15 text-indigo-200">
                    <FileText size={15} strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0">
                    <span className="block max-w-[160px] truncate text-[11.5px] font-medium text-white/85">{attachment.name}</span>
                    <span className="block text-[10px] text-white/40">
                      {(attachment.docType || 'doc').toUpperCase()} · {attachment.pageCount || 1} {(attachment.pageCount || 1) === 1 ? 'page' : 'pages'} · {attachment.sizeLabel}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(attachment)}
                    className="absolute right-5 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded-md text-white/40 hover:bg-white/10 hover:text-white"
                    title="Preview document"
                    aria-label="Preview document"
                  >
                    <Eye size={12} />
                  </button>
                </div>
              ) : (
                <div className="flex h-14 max-w-44 items-center gap-1.5 bg-black/30 px-2.5 text-[10.5px] text-white/60">
                  <FileIcon size={14} className="shrink-0" />
                  <span className="truncate">{attachment.name}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => onAttachmentsChange(attachments.filter((_, i) => i !== index))}
                className="absolute right-0 top-0 grid h-4 w-4 place-items-center rounded-bl bg-black/70 text-white/80 hover:text-white"
                aria-label="Remove attachment"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}
      {processing && (
        <div className="composer-attachments px-4 pt-2">
          <div className="doc-progress relative flex items-center gap-2 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
            <Loader2 size={14} className="animate-spin text-indigo-300" />
            <span className="min-w-0 flex-1 truncate text-[11.5px] text-white/65">Reading {processing.name}…</span>
            <span className="text-[10px] tabular-nums text-white/40">{processing.progress}%</span>
            <span className="absolute bottom-0 left-0 h-0.5 bg-indigo-400 transition-all duration-200" style={{ width: `${processing.progress}%` }} />
          </div>
        </div>
      )}
      {previewDoc && createPortal(
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4" onClick={() => setPreviewDoc(null)}>
          <div className="doc-preview modal-in flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-white/10 px-5 py-3">
              <FileText size={16} className="shrink-0 text-indigo-200" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-white/90">{previewDoc.name}</p>
                <p className="text-[11px] text-white/40">{previewDoc.pageCount || 1} {(previewDoc.pageCount || 1) === 1 ? 'page' : 'pages'} · {previewDoc.sizeLabel}</p>
              </div>
              <button type="button" onClick={() => setPreviewDoc(null)} className="grid h-7 w-7 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white" aria-label="Close preview">
                <X size={15} />
              </button>
            </div>
            <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap px-5 py-4 font-sans text-[12.5px] leading-relaxed text-white/70">
              {(previewDoc.preview || previewDoc.text || '').slice(0, 5000)}
            </pre>
          </div>
        </div>,
        document.body,
      )}
      {!online && (
        <p className="composer-offline flex items-center gap-1.5 px-4 pb-1 text-[11px] text-amber-200/80">
          <WifiOff size={12} strokeWidth={1.8} className="shrink-0" />
          Offline — your draft stays here until you reconnect.
        </p>
      )}
      <textarea
        ref={textareaRef}
        rows={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={onFocus}
        onKeyDown={(event) => {
          if (slashMatches.length) {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setSlashIndex((index) => (index + 1) % slashMatches.length)
              return
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault()
              setSlashIndex((index) => (index - 1 + slashMatches.length) % slashMatches.length)
              return
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              onChange('')
              setSlashIndex(0)
              return
            }
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              runSlash(slashMatches[Math.min(slashIndex, slashMatches.length - 1)])
              return
            }
          }
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            submit(event)
          }
        }}
        placeholder={isMobileView ? 'Ask to CortexAI' : 'Write anything · / for commands'}
        className="composer-input max-h-44 min-h-[44px] w-full resize-none bg-transparent px-4 pb-1 pt-3.5 text-[15px] leading-relaxed text-white/90 outline-none placeholder:text-white/35"
      />
      <div className="composer-controls flex items-center justify-between gap-2 px-3 pb-3 pt-1">
        <div className="composer-left relative flex items-center gap-1">
          {showFiles && (
            <>
              <button
                ref={attachBtnRef}
                type="button"
                onClick={() => setAttachOpen((open) => !open)}
                className="icon-btn grid h-8 w-8 place-items-center rounded-full text-white/55 hover:bg-white/[0.08] hover:text-white"
                title="Add photo or file"
                aria-label="Add photo or file"
              >
                <Plus size={19} strokeWidth={1.8} />
              </button>
              <input ref={fileRef} type="file" multiple className="hidden" onChange={handleFile} />
              {attachOpen && (
                <div ref={attachMenuRef} className="absolute bottom-11 left-0 z-30 w-56 rounded-xl border border-white/10 bg-[#1e1e20] p-1.5 shadow-2xl">
                  <p className="px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-wider text-white/35">Add to message</p>
                  <p className="px-2.5 pb-1.5 text-[10px] text-white/30">{imageAttachmentsLeft()} of 7 images left in 24h</p>
                  <button
                    type="button"
                    onClick={() => pick('image/*')}
                    className="icon-btn flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-white/75 hover:bg-white/[0.08] hover:text-white"
                  >
                    <ImageIcon size={15} strokeWidth={1.8} /> Photos &amp; images
                  </button>
                  <button
                    type="button"
                    onClick={() => pick('.pdf,.docx,.txt,.md,.csv,.json')}
                    className="icon-btn flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-white/75 hover:bg-white/[0.08] hover:text-white"
                  >
                    <FileText size={15} strokeWidth={1.8} /> Documents (PDF, DOCX, TXT)
                  </button>
                  <button
                    type="button"
                    onClick={() => pick('')}
                    className="icon-btn flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-white/75 hover:bg-white/[0.08] hover:text-white"
                  >
                    <Paperclip size={15} strokeWidth={1.8} /> Any file
                  </button>
                </div>
              )}
            </>
          )}
        </div>
        <div className="composer-right relative flex items-center gap-1">
          <button
            ref={modelBtnRef}
            type="button"
            onClick={() => setModelOpen((open) => !open)}
            className="composer-model icon-btn flex max-w-[110px] items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-2 py-1 text-[11px] text-white/55 hover:text-white/90"
            title="Change model"
          >
            <span className="truncate">{shortModel}</span>
            <ChevronDown size={12} className="shrink-0" />
          </button>
          {modelOpen && (
            <div ref={modelMenuRef} className="absolute bottom-9 left-0 z-30 w-56 rounded-xl border border-white/10 bg-[#1e1e20] p-1.5 shadow-2xl">
              <p className="px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-wider text-white/35">Model</p>
              {MODELS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => { onModelChange(item); setModelOpen(false) }}
                  className="icon-btn flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] text-white/70 hover:bg-white/[0.08] hover:text-white"
                >
                  <Check size={13} className={`shrink-0 ${item === model ? 'text-white' : 'opacity-0'}`} />
                  <span className="model-dot shrink-0" data-provider={item.split('/')[0]} />
                  <span className="model-name truncate">{item}</span>
                </button>
              ))}
            </div>
          )}
          {showThink && (
            <button
              type="button"
              onClick={onToggleThink}
              className={`composer-think icon-btn flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] ${
                think ? 'bg-white/[0.12] text-white' : 'text-white/50 hover:bg-white/[0.07] hover:text-white/85'
              }`}
              title="Think step by step"
            >
              <Globe2 size={15} strokeWidth={1.8} /> Think
            </button>
          )}
          {showVoice && (
            <button
              type="button"
              onClick={toggleVoice}
              className={`icon-btn grid h-8 w-8 place-items-center rounded-full ${
                listening ? 'bg-red-500/20 text-red-300' : 'text-white/55 hover:bg-white/[0.08] hover:text-white'
              }`}
              title={listening ? 'Stop listening' : 'Voice input'}
              aria-label="Voice input"
            >
              {listening ? (
                <span className="voice-wave flex h-4 items-end gap-[2px]" aria-hidden="true"><i /><i /><i /><i /></span>
              ) : (
                <Mic size={16} strokeWidth={1.8} />
              )}
            </button>
          )}
          {streaming ? (
            <button
              type="button"
              onClick={onStop}
              className="grid h-8 w-8 place-items-center rounded-full bg-red-500/20 text-red-300 hover:bg-red-500/30"
              aria-label="Stop"
            >
              <Square size={12} fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!online || !value.trim()}
              className="send-btn grid h-8 w-8 place-items-center rounded-full text-white disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Send"
            >
              <ArrowUp size={17} strokeWidth={2.2} />
            </button>
          )}
        </div>
      </div>
    </form>
  )
}

export default function ChatView({ messages, streaming, online, onSend, onStop, settings, sidebarCollapsed, onOpenSidebar, onToggleStar, onFeedback, onRegenerate, onDeleteMessage, onModelChange, onPrompt, think, onToggleThink, onNewChat, onExport, onClearChats, onToggleTheme, onOpenSettings }) {
  const [input, setInput] = useState('')
  const [attachments, setAttachments] = useState([])
  const [showSuggestions, setShowSuggestions] = useState(true)
  const [showScrollButton, setShowScrollButton] = useState(false)
  const [brandMounted, setBrandMounted] = useState(messages.length === 0)
  const [brandActive, setBrandActive] = useState(messages.length === 0)
  const [ambientMounted, setAmbientMounted] = useState(messages.length === 0)
  const [ambientActive, setAmbientActive] = useState(messages.length === 0)
  const scrollRef = useRef(null)
  const atBottomRef = useRef(true)
  const activeModel = String(settings?.model || '').split('/').pop()
  const chatLabel = messages.find((message) => message.role === 'user' && message.content)?.content.replace(/\s+/g, ' ').trim().slice(0, 64) || 'Conversation'

  useEffect(() => {
    if (messages.length === 0) setShowSuggestions(true)
  }, [messages.length])

  useEffect(() => {
    if (messages.length > 0) {
      setBrandActive(false)
      const timer = setTimeout(() => setBrandMounted(false), 1000)
      return () => clearTimeout(timer)
    }
    setBrandMounted(true)
    setBrandActive(true)
  }, [messages.length])

  useEffect(() => {
    if (messages.length > 0) {
      const fadeTimer = setTimeout(() => setAmbientActive(false), 6500)
      const unmountTimer = setTimeout(() => setAmbientMounted(false), 8000)
      return () => { clearTimeout(fadeTimer); clearTimeout(unmountTimer) }
    }
    setAmbientMounted(true)
    setAmbientActive(true)
  }, [messages.length])

  useEffect(() => {
    if (!atBottomRef.current || !scrollRef.current) return
    const el = scrollRef.current
    el.scrollTo({ top: el.scrollHeight, behavior: streaming ? 'auto' : 'smooth' })
  }, [messages])

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    atBottomRef.current = atBottom
    setShowScrollButton(!atBottom)
  }

  const scrollToBottom = () => {
    atBottomRef.current = true
    setShowScrollButton(false)
    const el = scrollRef.current
    el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }

  const handleSend = (text, files = []) => {
    atBottomRef.current = true
    setShowScrollButton(false)
    onSend(text, settings?.features?.think !== false && think, files)
  }

  const composerProps = {
    value: input,
    onChange: setInput,
    onSend: handleSend,
    onStop,
    streaming,
    online,
    think,
    onToggleThink,
    features: settings?.features,
    attachments,
    onAttachmentsChange: setAttachments,
    model: settings.model,
    onModelChange,
    ambient: ambientActive,
    onFocus: () => setShowSuggestions(false),
    hasMessages: messages.length > 0,
    onNewChat,
    onExport,
    onClearChats,
    onToggleTheme,
    onOpenSettings,
  }

  return (
    <div className="app-surface relative flex min-h-0 min-w-0 flex-1 flex-col bg-[#08080a]">
      {ambientMounted && (
        <div className={`pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[66%] overflow-hidden transition-opacity duration-[1500ms] ease-out sm:h-[58%] ${ambientActive ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true">
          <div className="home-ambient absolute -bottom-[20%] left-[-15%] right-[-15%] top-[5%]" />
        </div>
      )}
      {sidebarCollapsed && (
        <button
          type="button"
          onClick={onOpenSidebar}
          className="icon-btn absolute left-3 top-3 z-20 grid h-8 w-8 place-items-center rounded-lg text-white/55 hover:bg-white/[0.07] hover:text-white"
          aria-label="Open menu"
        >
          <Menu size={19} />
        </button>
      )}

      <div className="relative flex min-h-0 flex-1 flex-col">
        {messages.length > 0 && (
          <div className="chat-titlebar">
            <span className="sidebar-label">Chat</span>
            <span className="chat-titlebar-name">{chatLabel}</span>
            <span className="chat-titlebar-model">{activeModel}</span>
          </div>
        )}
        <div ref={scrollRef} onScroll={handleScroll} className="relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-8">
          {messages.length === 0 ? (
            <div className="flex min-h-full flex-col">
              {brandMounted && (
                <div className={`fade-in flex flex-col items-center px-4 pb-5 pt-12 sm:hidden ${brandActive ? 'opacity-100' : 'opacity-0'}`}>
                  <span className="brand-glow text-[clamp(32px,9vw,50px)] font-semibold tracking-tight">CortexAI</span>
                  <span className="mt-1 text-center text-[13px] font-medium tracking-tight text-white/75">
                    What’s on your mind today?
                  </span>
                </div>
              )}
              <div className="hidden flex-1 flex-col items-center justify-center pb-8 sm:flex sm:pb-12">
                <div className="mx-auto w-full max-w-[960px]">
                  <p className="sidebar-label mb-3">Cortex · Ready</p>
                  {brandMounted && (
                    <span className={`brand-glow mb-2 block text-[clamp(34px,4vw,54px)] font-semibold tracking-tight transition-opacity duration-1000 ease-out ${brandActive ? 'opacity-100' : 'opacity-0'}`}>
                      CortexAI
                    </span>
                  )}
                  <h1 className="max-w-2xl text-left text-[clamp(22px,2.6vw,30px)] font-medium tracking-tight text-white/90">
                    What’s on your mind today?
                  </h1>
                </div>
              </div>
              <div className="mx-auto mt-auto w-full max-w-[960px] pb-6 welcome-composer sm:pb-10">
                {showSuggestions && settings?.features?.suggestions !== false && (
                  <div className="fade-in mb-5 px-1">
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="sidebar-label">What I can help with</span>
                      <button
                        type="button"
                        onClick={() => setShowSuggestions(false)}
                        className="icon-btn grid h-6 w-6 place-items-center rounded-md text-white/35 hover:bg-white/[0.06] hover:text-white"
                        aria-label="Hide suggestions"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {CAPABILITIES.map(({ icon: Icon, title, desc, prompt }, index) => (
                        <button
                          key={title}
                          type="button"
                          onClick={() => handleSend(prompt)}
                          className={`capability-card group flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-3 text-left ${index < 2 ? 'sm:col-span-2 sm:items-center sm:py-4' : ''}`}
                        >
                          <span className="capability-icon grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.06]">
                            <Icon size={15} strokeWidth={1.7} />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[12.5px] font-medium text-white/85">{title}</span>
                            <span className="mt-0.5 block text-[11px] leading-snug text-white/40">{desc}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <Composer {...composerProps} />
              </div>
            </div>
          ) : (
            <div className="chat-sheet mx-auto flex w-full max-w-3xl flex-col gap-6 py-8 sm:gap-7 sm:py-14">
              {messages.map((message, index) => (
                <Message
                  key={message.id}
                  message={message}
                  streaming={streaming && index === messages.length - 1 && message.role === 'assistant'}
                  onToggleStar={onToggleStar}
                  onFeedback={onFeedback}
                  onRegenerate={onRegenerate}
                  onDeleteMessage={onDeleteMessage}
                  onPrompt={onPrompt}
                  isLast={index === messages.length - 1}
                  suggestions={index === messages.length - 1 ? (message.followups || []) : []}
                />
              ))}
            </div>
          )}
        </div>
        {showScrollButton && messages.length > 0 && (
          <button
            type="button"
            onClick={scrollToBottom}
            className="scroll-bottom-btn glass absolute bottom-3 left-1/2 z-10 grid h-8 w-8 -translate-x-1/2 place-items-center rounded-full text-white/60 hover:bg-white/[0.12] hover:text-white"
            aria-label="Scroll to bottom"
          >
            <ArrowDown size={15} />
          </button>
        )}
      </div>

      {messages.length > 0 && (
        <div className="composer-dock relative z-10 shrink-0 px-4 pb-6 pt-1 sm:px-8 sm:pb-3">
          <div className="mx-auto w-full max-w-[960px]">
            <Composer {...composerProps} />
            <p className="mt-2 hidden text-center text-[11px] text-white/30 sm:block">
              CortexAI by Shivam Kumar · can make mistakes, verify important information.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
