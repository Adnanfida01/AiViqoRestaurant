import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Recover once if a user's browser cached an older index.html referencing a replaced chunk hash after a deploy
window.addEventListener('vite:preloadError', (event) => {
  const key = 'aiviqo_chunk_reloaded';
  try {
    if (window.sessionStorage.getItem(key) !== '1') {
      window.sessionStorage.setItem(key, '1');
      event.preventDefault();
      window.location.reload();
    }
  } catch {
    // ignore storage errors
  }
});

createRoot(document.getElementById('root')!).render(<App />);
