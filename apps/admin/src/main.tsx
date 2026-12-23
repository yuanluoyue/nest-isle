import { createRoot } from 'react-dom/client';
import { StrictMode } from 'react';
import './styles/global.css';
import './styles/console.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
