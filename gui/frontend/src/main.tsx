import './styles/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppShell } from './shell/AppShell'
import { detectMode } from './core/mode'
import { ModeProvider } from './core/ModeProvider'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ModeProvider mode={detectMode()}>
      <AppShell />
    </ModeProvider>
  </StrictMode>
)
