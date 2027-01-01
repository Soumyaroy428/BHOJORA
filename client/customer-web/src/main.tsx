import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AppErrorBoundary } from '../../shared/ui/AppErrorBoundary';
import '../../shared/tokens/theme.css';
import '../../shared/ui/primitives.css';
import './styles/app.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

createRoot(rootEl).render(
  <StrictMode>
    <AppErrorBoundary appName="BHOJORA Customer">
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);
