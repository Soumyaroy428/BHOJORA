import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AppErrorBoundary } from '../../shared/ui/AppErrorBoundary';
import '../../shared/tokens/theme.css';
import './styles.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root is missing in restaurant-web.');
}

createRoot(rootEl).render(
  <StrictMode>
    <AppErrorBoundary appName="BHOJORA Partner Portal">
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);
