import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AppErrorBoundary } from '../../shared/ui/AppErrorBoundary';
import '../../shared/tokens/theme.css';
import './styles.css';

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <AppErrorBoundary appName="Bhojora Delivery Partner">
        <App />
      </AppErrorBoundary>
    </React.StrictMode>,
  );
}
