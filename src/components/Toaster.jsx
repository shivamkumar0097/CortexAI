import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { subscribeToToasts } from '../lib/toast.js'

const LABELS = { success: 'DONE', error: 'ERROR', info: 'NOTE' }

export default function Toaster() {
  const [toasts, setToasts] = useState([])

  useEffect(() => subscribeToToasts((toast) => {
    const id = `${Date.now()}-${Math.random()}`
    setToasts((prev) => [...prev, { ...toast, id }])
    setTimeout(() => setToasts((prev) => prev.filter((item) => item.id !== id)), 3200)
  }), [])

  const dismiss = (id) => setToasts((prev) => prev.filter((item) => item.id !== id))

  return (
    <div className="pointer-events-none fixed bottom-20 right-4 z-[100] flex w-[min(340px,calc(100vw-2rem))] flex-col gap-2 sm:bottom-5">
      {toasts.map((toast) => (
        <div key={toast.id} data-kind={toast.type || 'info'} className="toast-in toast-pop pointer-events-auto flex items-start gap-3 text-[12.5px]">
          <span className="toast-kind shrink-0">{LABELS[toast.type] || 'NOTE'}</span>
          <span className="min-w-0 flex-1 break-words">{toast.message}</span>
          <button type="button" onClick={() => dismiss(toast.id)} className="text-white/30 transition-colors hover:text-white/70" aria-label="Dismiss">
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  )
}
