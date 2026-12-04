import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fonte embarcada: funciona sem internet (Wi-Fi do robô) e no app desktop.
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/archivo/wdth-italic.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/map.css';
import './styles/inspector.css';
import './styles/views.css';
import './styles/auth.css';
import './styles/admin.css';
import './styles/report.css';
import './styles/ports.css';
import './styles/map-theme.css';
import './styles/security.css';
import './styles/team.css';
import App from './App';
import AuthGate from './auth/AuthGate';
import { FeedbackProvider } from './components/ui/feedback';
import { applyTheme, loadPreferences } from './app/usePreferences';

// Aplica o tema antes do primeiro render, evitando piscar.
applyTheme(loadPreferences().theme);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FeedbackProvider>
      <AuthGate>
        <App />
      </AuthGate>
    </FeedbackProvider>
  </StrictMode>
);
