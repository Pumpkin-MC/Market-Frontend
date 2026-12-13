import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/bricolage-grotesque/opsz.css'
import './styles/system.css'
import App from './app/App.tsx'
import { i18nReady } from './lib/i18n'

document.body.classList.add('market')

const rootEl = document.getElementById('root')!

void i18nReady.finally(() => {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
