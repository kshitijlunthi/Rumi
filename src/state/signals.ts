import type { Category } from '../content/poems';

/** One-off messages between the page and the 3D worlds. */
export const signals: {
  openBook?: (book: Category | 'daily') => void;
  wander?: () => void;
} = {};
