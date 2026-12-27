import '@fontsource/aref-ruqaa/latin-400.css';
import '@fontsource/aref-ruqaa/latin-700.css';
import '@fontsource/alegreya/latin-400.css';
import '@fontsource/alegreya/latin-400-italic.css';
import '@fontsource/alegreya/latin-500.css';
import '@fontsource/alegreya/latin-ext-400.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/noto-nastaliq-urdu/arabic-400.css';
import '@fontsource/la-belle-aurore/latin-400.css';
import './index.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { detectTier } from './lib/quality';
import { WORLDS, useStore } from './state/store';
import { worldFromHash } from './state/travel';
import { preload } from './worlds';

const tier = detectTier();
useStore.setState(tier ? { tier } : { canDraw: false });

if (tier) {
  // Fetch the 3D engine and the first scene while the server is being asked about the visit.
  void import('./three/Stage').catch(() => {});
  preload('home');
  preload(worldFromHash());
  // Once things are quiet, fetch the other worlds, which are small. The song is never fetched early.
  setTimeout(() => WORLDS.forEach((w) => preload(w.id)), 6000);
}

createRoot(document.getElementById('root')!).render(<App />);
