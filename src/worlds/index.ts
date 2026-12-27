import type { World } from '../state/store';

/** Where each world's code lives. Calling one twice downloads it once. */
export const loadWorld = {
  home: () => import('./Meadow'),
  poetry: () => import('./Library'),
  constellation: () => import('./Constellation'),
  whirling: () => import('./Whirling'),
  garden: () => import('./Garden'),
  letters: () => import('./Letters'),
  reflections: () => import('./Lake'),
  chapter: () => import('./Chapter'),
} satisfies Record<World, unknown>;

/** Starts a download early. A failure here is harmless: the world asks again when it is opened. */
export const preload = (world: World) => void loadWorld[world]().catch(() => {});
