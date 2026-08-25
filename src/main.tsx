import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App.tsx'
import { ToastProvider } from './components/toast.tsx'
import { ConfirmProvider } from './components/confirm.tsx'
import './styles/theme.css'
import './styles/global.css'
import './styles/app.css'
import './styles/motion.css'
import './styles/prism-codenote-theme.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ToastProvider>
      <ConfirmProvider>
        <App />
      </ConfirmProvider>
    </ToastProvider>
  </React.StrictMode>,
)