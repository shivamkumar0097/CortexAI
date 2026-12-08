import { Component, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import {
  ArrowUpRight, Bookmark, Check, ChevronDown, Copy, FileText, MoreHorizontal,
  RotateCw, Share2, ThumbsDown, ThumbsUp, Trash2, Volume2, X,
} from 'lucide-react'
import { showToast } from '../lib/toast.js'

const ICON_BTN = 'icon-btn grid h-7 w-7 place-items-center rounded-lg text-white/35 hover:bg-white/[0.07] hover:text-white/90'
const HINGLISH = /\b(mujhe|tujhe|aap|unse|unka|unki|banaya|chahiye|dijiye|sakte|karte|raha|gaya|hain|hoon|nahi|toh|bhi|pe|yaar|kya|kaise|kyun|jab|tab|agar|bas|aur|sirf|abhi|aaj|kal|hum|tum|woh|yeh|mein)\b/i

const HL_RULES = {
  js: [
    ['comment', /\/\/[^\n]*|\/\*[\s\S]*?\*\//],
    ['string', /`(?:\\.|[^`\\])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/],
    ['keyword', /\b(?:const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|class|extends|new|import|export|from|default|async|await|try|catch|finally|throw|typeof|instanceof|this|super|null|undefined|true|false|static|get|set|yield|in|of|delete|void)\b/],
    ['number', /\b0x[\da-fA-F]+\b|\b\d+(?:\.\d+)?\b/],
    ['fn', /\b[A-Za-z_$][\w$]*(?=\s*\()/],
  ],
  py: [
    ['comment', /#[^\n]*/],
    ['string', /"""[\s\S]*?"""|(?:f|r|b)?'(?:\\.|[^'\\])*'|(?:f|r|b)?"(?:\\.|[^"\\])*"/],
    ['keyword', /\b(?:def|class|return|if|elif|else|for|while|in|not|and|or|import|from|as|with|try|except|finally|raise|yield|lambda|pass|break|continue|global|nonlocal|assert|del|is|None|True|False|self)\b/],
    ['number', /\b\d+(?:\.\d+)?\b/],
    ['fn', /\b[A-Za-z_]\w*(?=\s*\()/],
  ],
  bash: [
    ['comment', /#[^\n]*/],
    ['string', /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/],
    ['keyword', /\b(?:cd|ls|mkdir|rm|cp|mv|echo|cat|grep|sudo|npm|npx|git|node|python|pip|curl|export|source|if|then|fi|for|do|done)\b/],
    ['number', /\b\d+\b/],
  ],
  css: [
    ['comment', /\/\*[\s\S]*?\*\//],
    ['string', /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/],
    ['attr', /-?[a-zA-Z]+(?=\s*:)/],
    ['number', /#[\da-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|s|ms)?\b/],
    ['keyword', /\b(?:@media|@keyframes|@import|@supports|from|to|important)\b/],
  ],
  html: [
    ['comment', /<!--[\s\S]*?-->/],
    ['string', /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/],
    ['tag', /<\/?[A-Za-z][\w-]*/],
    ['attr', /\b[A-Za-z-]+(?==)/],
  ],
  json: [
    ['string', /"(?:\\.|[^"\\])*"(?=\s*:)|"(?:\\.|[^"\\])*"/],
    ['keyword', /\b(?:true|false|null)\b/],
    ['number', /-?\b\d+(?:\.\d+)?\b/],
  ],
  sql: [
    ['comment', /--[^\n]*|\/\*[\s\S]*?\*\//],
    ['string', /'(?:''|[^'])*'/],
    ['keyword', /\b(?:SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|GROUP|BY|ORDER|LIMIT|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|DROP|ALTER|AND|OR|NOT|NULL|AS|COUNT|SUM|AVG|DISTINCT|HAVING)\b/],
    ['number', /\b\d+\b/],
  ],
}
HL_RULES.jsx = HL_RULES.js
HL_RULES.ts = HL_RULES.js
HL_RULES.tsx = HL_RULES.js
HL_RULES.javascript = HL_RULES.js
HL_RULES.typescript = HL_RULES.js
HL_RULES.python = HL_RULES.py
HL_RULES.sh = HL_RULES.bash
HL_RULES.shell = HL_RULES.bash

const tokenizeCode = (code, language) => {
  const lang = String(language || '').toLowerCase()
  const rules = HL_RULES[lang] || HL_RULES.js
  const matcher = new RegExp(rules.map(([, pattern]) => `(${pattern.source})`).join('|'), lang === 'sql' ? 'gi' : 'g')
  const tokens = []
  let last = 0
  let match
  while ((match = matcher.exec(code)) !== null) {
    if (!match[0]) { matcher.lastIndex += 1; continue }
    if (match.index > last) tokens.push({ text: code.slice(last, match.index) })
    const type = rules.find((_, index) => match[index + 1] !== undefined)?.[0]
    tokens.push({ text: match[0], type })
    last = match.index + match[0].length
  }
  if (last < code.length) tokens.push({ text: code.slice(last) })
  return tokens
}

const nodeText = (node) => {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(nodeText).join('')
  if (node?.props?.children !== undefined) return nodeText(node.props.children)
  return ''
}

const getCodeInfo = (children) => {
  const child = Array.isArray(children) ? children[0] : children
  const props = child?.props || {}
  const language = String(props.className || '').match(/language-([\w+#-]+)/)?.[1] || 'text'
  return { language, text: nodeText(props.children ?? children).replace(/\n$/, '') }
}

function CodeBlock({ children }) {
  const { language, text } = getCodeInfo(children)
  const [copied, setCopied] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const tokens = useMemo(() => tokenizeCode(text, language), [text, language])
  const lines = useMemo(() => {
    const rows = []
    let current = []
    tokens.forEach((token) => {
      const parts = token.text.split('\n')
      parts.forEach((part, index) => {
        if (index > 0) { rows.push(current); current = [] }
        if (part) current.push({ text: part, type: token.type })
      })
    })
    rows.push(current)
    return rows
  }, [tokens])
  const long = text.split('\n').length > 16 || text.length > 900

  useEffect(() => { setExpanded(false); setCopied(false) }, [text])

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      showToast('Code copied', 'success')
      setTimeout(() => setCopied(false), 1500)
    } catch {
      showToast('Copy failed', 'error')
    }
  }

  return (
    <div className="code-block">
      <div className="code-head">
        <span className="code-lang">{language === 'text' ? 'code' : language}</span>
        <div className="ml-auto flex items-center gap-0.5">
          {long && (
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              className="code-action"
              aria-label={expanded ? 'Collapse code' : 'Expand code'}
            >
              <ChevronDown size={12} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
              {expanded ? 'Collapse' : 'Expand'}
            </button>
          )}
          <button type="button" onClick={copyCode} className="code-action" aria-label="Copy code">
            {copied ? <Check size={12} className="text-emerald-300" /> : <Copy size={12} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <div className={`code-body ${long && !expanded ? 'code-collapsed' : ''}`}>
        <pre><code>{lines.map((line, lineIndex) => (
          <span className="code-line" key={lineIndex}>
            <span className="code-line-no" aria-hidden="true">{lineIndex + 1}</span>
            <span className="code-line-text">
              {line.length
                ? line.map((token, index) => (
                  <span key={index} className={token.type ? `tok-${token.type}` : undefined}>{token.text}</span>
                ))
                : '\u00A0'}
            </span>
          </span>
        ))}</code></pre>
      </div>
      {long && !expanded && (
        <button type="button" onClick={() => setExpanded(true)} className="code-more">
          Show all {text.split('\n').length} lines
        </button>
      )}
    </div>
  )
}

const MARKDOWN_COMPONENTS = {
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  a: ({ children, node, ...props }) => <a {...props} target="_blank" rel="noreferrer noopener">{children}</a>,
}

class MarkdownBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error('Markdown render failed:', error)
  }

  componentDidUpdate(prev) {
    if (this.state.failed && prev.children !== this.props.children) this.setState({ failed: false })
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export default function Message({ message, streaming, onToggleStar, onFeedback, onRegenerate, onDeleteMessage, onPrompt, suggestions = [], isLast = false }) {
  const [copied, setCopied] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [preview, setPreview] = useState(null)
  const [previewDoc, setPreviewDoc] = useState(null)
  const moreBtnRef = useRef(null)
  const moreMenuRef = useRef(null)
  const isUser = message.role === 'user'

  useEffect(() => {
    if (!moreOpen) return
    const close = (event) => {
      if (!moreMenuRef.current?.contains(event.target) && !moreBtnRef.current?.contains(event.target)) setMoreOpen(false)
    }
    const escape = (event) => { if (event.key === 'Escape') setMoreOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [moreOpen])

  useEffect(() => () => window.speechSynthesis?.cancel(), [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      showToast('Copied to clipboard', 'success')
      setTimeout(() => setCopied(false), 1500)
    } catch {
      showToast('Copy failed', 'error')
    }
  }

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'CortexAI reply', text: message.content })
      } else {
        await navigator.clipboard.writeText(message.content)
        showToast('Reply copied for sharing', 'success')
      }
    } catch (error) {
      if (error?.name !== 'AbortError') showToast('Share failed', 'error')
    }
  }

  const toggleSpeak = () => {
    if (!('speechSynthesis' in window)) {
      showToast('Read aloud is not supported in this browser', 'error')
      return
    }
    if (speaking) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
      return
    }
    const text = message.content.replace(/[#*`$]/g, '').slice(0, 2000)
    const utterance = new SpeechSynthesisUtterance(text)
    const hindi = /[\u0900-\u097F]/.test(text) || HINGLISH.test(text)
    utterance.lang = hindi ? 'hi-IN' : 'en-US'
    const voice = window.speechSynthesis.getVoices().find((item) => item.lang.toLowerCase().startsWith(hindi ? 'hi' : 'en'))
    if (voice) utterance.voice = voice
    utterance.rate = 0.95
    utterance.onend = () => setSpeaking(false)
    utterance.onerror = () => setSpeaking(false)
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
    setSpeaking(true)
  }

  if (isUser) {
    const images = (message.attachments || []).filter((item) => item.kind === 'image' && item.dataUrl)
    const docs = (message.attachments || []).filter((item) => item.kind === 'document')
    const files = (message.attachments || []).filter((item) => item.kind === 'file')
    return (
      <>
        <div className="message-in group flex flex-col items-end gap-2">
          {images.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              {images.map((attachment, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setPreview(attachment.dataUrl)}
                   className="block max-w-[min(78vw,320px)] shrink-0 overflow-hidden rounded-2xl ring-1 ring-white/10"
                   aria-label={`Open ${attachment.name}`}
                 >
                   <img
                     src={attachment.dataUrl}
                     alt={attachment.name}
                     className="block h-auto max-h-[42dvh] w-full max-w-[min(78vw,320px)] rounded-2xl object-contain sm:max-h-[50vh] sm:max-w-[380px]"
                   />
                </button>
              ))}
            </div>
          )}
          {(message.content || files.length > 0 || docs.length > 0) && (
            <div className="user-bubble max-w-[min(760px,85%)] rounded-3xl px-4 py-2.5 text-[15px] leading-relaxed text-white/95 ring-1 ring-white/[0.05]">
              {docs.length > 0 && (
                <div className="mb-2 flex flex-wrap justify-end gap-2">
                  {docs.map((attachment, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setPreviewDoc(attachment)}
                      className="flex max-w-56 items-center gap-2 rounded-xl border border-white/15 bg-black/25 px-3 py-2 text-left text-[11.5px] text-white/85 hover:border-white/30"
                      title="Preview document"
                    >
                      <FileText size={14} className="shrink-0" />
                      <span className="min-w-0">
                        <span className="block truncate">{attachment.name}</span>
                        <span className="block text-[10px] text-white/55">
                          {(attachment.docType || 'doc').toUpperCase()} · {attachment.pageCount || 1} {(attachment.pageCount || 1) === 1 ? 'page' : 'pages'}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {files.length > 0 && (
                <div className="mb-2 flex flex-wrap justify-end gap-2">
                  {files.map((attachment, index) => (
                    <a
                      key={index}
                      href={attachment.dataUrl}
                      download={attachment.name}
                      className="flex max-w-52 items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-[11.5px] text-white/70 hover:text-white"
                      title={`Download ${attachment.name}`}
                    >
                      <FileText size={13} className="shrink-0" />
                      <span className="truncate">{attachment.name}</span>
                    </a>
                  ))}
                </div>
              )}
              {message.content && <p className="whitespace-pre-wrap">{message.content}</p>}
            </div>
          )}
        </div>
        {preview && createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4"
            onClick={() => setPreview(null)}
          >
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white sm:right-4 sm:top-4"
              aria-label="Close preview"
            >
              <X size={18} />
            </button>
            <img
              src={preview}
              alt="Preview"
              className="mt-8 max-h-[calc(100dvh-6rem)] max-w-full rounded-lg object-contain"
              onClick={(event) => event.stopPropagation()}
            />
          </div>,
          document.body,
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
      </>
    )
  }

  return (
    <div className="message-in flex">
      <div className="group min-w-0 flex-1">
        {message.content ? (
          <div className="prose-ai text-[15px] leading-[1.75] text-white/85">
            <MarkdownBoundary fallback={<p className="whitespace-pre-wrap">{message.content}</p>}>
              <ReactMarkdown
                remarkPlugins={[remarkGfm, remarkMath]}
                rehypePlugins={[[rehypeKatex, { throwOnError: false }]]}
                components={MARKDOWN_COMPONENTS}
              >
                {message.content}
              </ReactMarkdown>
            </MarkdownBoundary>
            {streaming && <span className="stream-cursor ml-0.5 inline-block h-4 w-0.5 bg-white/70 align-middle" />}
          </div>
        ) : (
          <div className="thinking-state" role="status" aria-live="polite">
            <span className="thinking-mark" aria-hidden="true"><i /><i /><i /></span>
            <span className="thinking-label">CortexAI is thinking</span>
          </div>
        )}

        {message.content && !streaming && (
          <div className="message-actions relative mt-2 flex items-center gap-0.5">
            <button type="button" onClick={copy} className={ICON_BTN} title="Copy" aria-label="Copy">
              {copied ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}
            </button>
            <button
              type="button"
              onClick={() => onFeedback?.(message.id, 'up')}
              className={`${ICON_BTN} ${message.feedback === 'up' ? 'text-emerald-300' : ''}`}
              title="Good response"
              aria-label="Good response"
            >
              <ThumbsUp size={14} />
            </button>
            <button
              type="button"
              onClick={() => onFeedback?.(message.id, 'down')}
              className={`${ICON_BTN} ${message.feedback === 'down' ? 'text-red-300' : ''}`}
              title="Bad response"
              aria-label="Bad response"
            >
              <ThumbsDown size={14} />
            </button>
            <button type="button" onClick={share} className={ICON_BTN} title="Share" aria-label="Share">
              <Share2 size={14} />
            </button>
            <button
              type="button"
              onClick={() => onRegenerate?.(message.id)}
              className={ICON_BTN}
              title="Regenerate"
              aria-label="Regenerate"
            >
              <RotateCw size={14} />
            </button>
            <button
              type="button"
              onClick={toggleSpeak}
              className={`${ICON_BTN} ${speaking ? 'text-cyan-300' : ''}`}
              title={speaking ? 'Stop reading' : 'Read aloud'}
              aria-label="Read aloud"
            >
              {speaking ? (
                <span className="voice-wave flex h-3.5 items-end gap-[2px]" aria-hidden="true"><i /><i /><i /><i /></span>
              ) : (
                <Volume2 size={14} />
              )}
            </button>
            <button
              ref={moreBtnRef}
              type="button"
              onClick={() => setMoreOpen((open) => !open)}
              className={ICON_BTN}
              title="More"
              aria-label="More"
            >
              <MoreHorizontal size={15} />
            </button>
            {moreOpen && (
              <div ref={moreMenuRef} className="absolute left-0 top-8 z-30 w-52 rounded-xl border border-white/10 bg-[#1e1e20] p-1.5 shadow-2xl">
                <button
                  type="button"
                  onClick={() => { onToggleStar?.(message.id); setMoreOpen(false) }}
                  className="icon-btn flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-white/70 hover:bg-white/[0.08] hover:text-white"
                >
                  <Bookmark size={14} fill={message.starred ? 'currentColor' : 'none'} />
                  {message.starred ? 'Remove from library' : 'Save to library'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(message.content)
                      showToast('Markdown copied', 'success')
                    } catch {
                      showToast('Copy failed', 'error')
                    }
                    setMoreOpen(false)
                  }}
                  className="icon-btn flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-white/70 hover:bg-white/[0.08] hover:text-white"
                >
                  <Copy size={14} /> Copy as markdown
                </button>
                <button
                  type="button"
                  onClick={() => { onDeleteMessage?.(message.id); setMoreOpen(false) }}
                  className="icon-btn flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-red-300/80 hover:bg-red-500/10 hover:text-red-300"
                >
                  <Trash2 size={14} /> Delete message
                </button>
              </div>
            )}
          </div>
        )}

        {suggestions.length > 0 && isLast && !streaming && (
          <div className="followups mt-3 flex flex-wrap gap-2">
            {suggestions.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => onPrompt?.(item)}
                className="followup-chip group inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-[12px] transition-colors"
              >
                <ArrowUpRight size={12} strokeWidth={2} className="shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                <span className="truncate">{item}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
