/** Composition root: the only module that may wire adapters into ports (ADR 0006). */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/app/App';
import { I18nProvider } from './ui/i18n/I18nProvider';
import './ui/app/app.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root element missing');

createRoot(root).render(
  <StrictMode>
    <I18nProvider locale="he">
      <App />
    </I18nProvider>
  </StrictMode>,
);
