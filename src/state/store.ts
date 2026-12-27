import { create } from 'zustand';
import type { Category, Passage } from '../content/poems';

export const WORLDS = [
  { id: 'home', label: 'Home' },
  { id: 'poetry', label: 'Poetry' },
  { id: 'constellation', label: 'Constellation' },
  { id: 'whirling', label: 'Whirling Universe' },
  { id: 'garden', label: 'Garden' },
  { id: 'letters', label: 'Letters' },
  { id: 'reflections', label: 'Reflections' },
] as const;
export type PublicWorld = (typeof WORLDS)[number]['id'];
export type World = PublicWorld | 'chapter';
export type Tier = 'low' | 'medium' | 'high';

/** Text that only exists in the browser once the server has sent it. */
export interface Chapter {
  chest: { line: string; button: string };
  reveal: { title: string; subtitle: string; paragraphs: string[] };
  envelope: string;
  letter: string[];
}
export type ChapterStage = 'chest' | 'opening' | 'reveal' | 'envelope' | 'letter';

interface State {
  phase: 'checking' | 'entry' | 'entering' | 'inside';
  world: World;
  /** True while the veil covers the screen and the next world is being built. */
  travelling: boolean;
  /** False when the browser cannot draw WebGL. The words still work. */
  canDraw: boolean;
  tier: Tier;
  reducedMotion: boolean;
  passage: Passage | null;
  saved: string[];
  toast: string | null;
  /** Library: which book is open. */
  book: Category | 'daily' | null;
  /** Letters: which envelope is open. */
  letter: string | null;
  /** Constellation: the cluster the camera is facing. */
  cluster: number | null;
  /** Garden: the quiet flower has been touched. */
  gate: boolean;
  chapter: Chapter | null;
  stage: ChapterStage;
  set: (patch: Partial<State>) => void;
  toggleSaved: (id: string) => void;
}

const SAVED_KEY = 'rumi.saved';
function readSaved(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export const useStore = create<State>((set, get) => ({
  phase: 'checking',
  world: 'home',
  travelling: false,
  canDraw: true,
  tier: 'medium',
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  passage: null,
  saved: readSaved(),
  toast: null,
  book: null,
  letter: null,
  cluster: null,
  gate: false,
  chapter: null,
  stage: 'chest',
  set: (patch) => set(patch),
  toggleSaved: (id) => {
    const has = get().saved.includes(id);
    const saved = has ? get().saved.filter((s) => s !== id) : [...get().saved, id];
    set({ saved, toast: has ? 'Removed from saved' : 'Saved' });
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
    } catch {
      /* Private browsing: the list simply lasts for this visit. */
    }
  },
}));

export const isWorld = (id: string): id is PublicWorld => WORLDS.some((w) => w.id === id);
