import { useState } from 'react'
import { Database, Download, FileText, Moon, Palette, SlidersHorizontal, Sparkles, Sun, X } from 'lucide-react'
import { MODELS } from '../lib/storage.js'
import { showToast } from '../lib/toast.js'

const ACCENTS = [
  { id: 'indigo', color: '#818cf8' },
  { id: 'cyan', color: '#22d3ee' },
  { id: 'emerald', color: '#34d399' },
  { id: 'rose', color: '#fb7185' },
  { id: 'amber', color: '#fbbf24' },
  { id: 'violet', color: '#a78bfa' },
]

function Section({ icon: Icon, title, description, children }) {
  return (
    <section className="settings-section">
      <div className="settings-section-title"><Icon size={14} strokeWidth={1.8} /> {title}</div>
      {description && <p className="settings-section-desc">{description}</p>}
      {children}
    </section>
  )
}

export default function SettingsModal({ settings, onSave, onClose, onClear, onExport }) {
  return (
    <div className="fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="modal-in settings-panel w-full max-w-lg overflow-hidden rounded-2xl" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true">
        <div className="settings-head">
          <div>
            <p className="settings-eyebrow">Preferences</p>
            <h2 className="text-[16px] font-semibold tracking-tight">Settings</h2>
            <p className="mt-0.5 text-[11.5px] text-white/40">Tune how CortexAI looks and responds.</p>
          </div>
          <button type="button" onClick={onClose} className="icon-btn grid h-7 w-7 place-items-center rounded-lg text-white/40 hover:bg-white/[0.07] hover:text-white" aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <SettingsForm settings={settings} onSave={onSave} onClear={onClear} onExport={onExport} />
      </div>
    </div>
  )
}

function SettingsForm({ settings, onSave, onClear, onExport }) {
  const [model, setModel] = useState(settings.model)
  const [theme, setTheme] = useState(settings.theme || 'dark')
  const [accent, setAccent] = useState(settings.accent || 'indigo')
  const [systemPrompt, setSystemPrompt] = useState(settings.systemPrompt)

  const save = () => {
    onSave({ model, theme, accent, systemPrompt })
    if (model !== settings.model) showToast(`Model changed to ${model}`, 'info')
    showToast('Settings saved', 'success')
  }

  const clear = () => {
    onClear()
    showToast('All chats cleared', 'info')
  }

  return (
    <>
      <div className="settings-body">
        <Section icon={Sparkles} title="Model" description="Choose the AI model used for new replies.">
          <select value={model} onChange={(event) => setModel(event.target.value)} className="settings-field">
            {MODELS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </Section>

        <Section icon={SlidersHorizontal} title="Appearance" description="Theme and accent color apply instantly.">
          <div className="settings-segment mb-3">
            {[{ id: 'dark', label: 'Dark', icon: Moon }, { id: 'light', label: 'Light', icon: Sun }].map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" onClick={() => setTheme(id)} data-on={theme === id} aria-pressed={theme === id}>
                <Icon size={14} strokeWidth={1.8} /> {label}
              </button>
            ))}
          </div>
          <div className="settings-accent-row">
            {ACCENTS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setAccent(item.id)}
                data-on={accent === item.id}
                className="settings-accent"
                title={item.id}
                aria-label={`${item.id} accent`}
                aria-pressed={accent === item.id}
              >
                <span style={{ background: item.color }} />
              </button>
            ))}
            <span className="settings-accent-name ml-1 flex items-center gap-1"><Palette size={11} /> {accent}</span>
          </div>
        </Section>

        <Section icon={SlidersHorizontal} title="Instructions" description="Optional guidance added to every reply.">
          <textarea value={systemPrompt} onChange={(event) => setSystemPrompt(event.target.value)} rows={5} className="settings-field resize-y leading-relaxed" />
        </Section>

        <Section icon={Database} title="Data" description="Export this chat or remove everything stored locally.">
          <div className="settings-export">
            <button type="button" onClick={() => onExport?.('md')}><FileText size={13} /> Markdown</button>
            <button type="button" onClick={() => onExport?.('pdf')}><Download size={13} /> PDF</button>
          </div>
        </Section>
      </div>
      <div className="settings-footer">
        <button type="button" onClick={clear} className="rounded-lg px-2 py-1.5 text-[12px] text-red-400 transition-colors hover:bg-red-500/10">Clear all chats</button>
        <button type="button" onClick={save} className="settings-save">Save changes</button>
      </div>
    </>
  )
}
