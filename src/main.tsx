import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App.tsx'
import { ToastProvider } from './components/toast.tsx'
import { ConfirmProvider } from './components/confirm.tsx'
import { AuthProvider } from './components/auth.tsx'
import './styles/theme.css'
import './styles/global.css'
import './styles/app.css'
import './styles/motion.css'
import './styles/prism-codenote-theme.css'

// Register the service worker for PWA/offline support (production builds only)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.error('SW registration failed:', err))
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ConfirmProvider>
    </ToastProvider>
  </React.StrictMode>,
)