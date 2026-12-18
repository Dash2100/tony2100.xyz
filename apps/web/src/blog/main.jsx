import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { initLightbox } from './lightbox.js';
import { syncThemeColor } from './theme.js';
import './style.css';

// Legacy hash URLs (/#/post/xxx) redirect to the real paths so every link
// shared before the SEO migration keeps working.
if (window.location.hash.startsWith('#/')) {
  window.history.replaceState(null, '', window.location.hash.slice(1));
}

syncThemeColor();
initLightbox();

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
);
