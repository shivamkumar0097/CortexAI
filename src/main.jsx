import React from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import './index.css'

if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) {
  const blockPinch = (event) => {
    if (event.touches && event.touches.length > 1) event.preventDefault()
  }
  const blockGesture = (event) => event.preventDefault()
  document.addEventListener('touchmove', blockPinch, { passive: false })
  document.addEventListener('gesturestart', blockGesture)
  document.addEventListener('gesturechange', blockGesture)
}

if ('serviceWorker' in navigator) {
  registerSW({ immediate: true })
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
)
