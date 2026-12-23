import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { BRAND } from './lib/config';
import './index.css';

// 标题与描述统一从 BRAND 读取，换品牌时不用再改 index.html
document.title = `${BRAND.name} — ${BRAND.tagline}`;
const metaDescription = document.querySelector('meta[name="description"]');
if (metaDescription) {
  metaDescription.setAttribute('content', BRAND.description);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
