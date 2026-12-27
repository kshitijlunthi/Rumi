import gsap from 'gsap';
import { endVisit } from '../lib/api';
import { HOME } from '../lib/host';
import { preload } from '../worlds';
import { isWorld, useStore, type World } from './store';

/** Read every frame. `push` is extra forward travel in metres, `veil` is 0 clear to 1 covered. */
export const stage = { push: 0, veil: 1 };

let arrive: (() => void) | null = null;

/** Called by a world once it has mounted and drawn its first frames. */
export function worldReady() {
  arrive?.();
  arrive = null;
}

function nextWorld(limit: number) {
  return new Promise<void>((resolve) => {
    arrive = resolve;
    // Never leave anyone behind the veil if a world fails to report.
    setTimeout(resolve, limit);
  });
}

/** The first veil, which lifts when the opening scene has been drawn. */
export const boot = {
  release: worldReady,
  async lift() {
    await nextWorld(useStore.getState().canDraw ? 15_000 : 50);
    gsap.to(stage, { veil: 0, duration: 1.1, ease: 'power2.inOut' });
  },
};

function setAddress(world: World) {
  if (world === 'chapter') return;
  const hash = world === 'home' ? '#/' : `#/${world}`;
  if (location.hash !== hash) history.pushState(null, '', hash);
}

export async function travel(to: World) {
  const s = useStore.getState();
  if (s.travelling || s.world === to) return;
  s.set({ travelling: true, passage: null, book: null, letter: null, gate: false, cluster: null });
  if (s.canDraw) preload(to);
  const quick = s.reducedMotion;
  await gsap
    .timeline()
    .to(stage, { push: quick ? 0 : 7, duration: quick ? 0.3 : 0.85, ease: 'power2.in' }, 0)
    .to(stage, { veil: 1, duration: quick ? 0.3 : 0.65, ease: 'power2.inOut' }, quick ? 0 : 0.2);

  const ready = nextWorld(s.canDraw ? 12_000 : 50);
  useStore.getState().set({ world: to, stage: 'chest' });
  setAddress(to);
  await ready;

  stage.push = quick ? 0 : -7;
  gsap.to(stage, { push: 0, duration: quick ? 0.3 : 1.9, ease: 'power3.out' });
  gsap.to(stage, { veil: 0, duration: quick ? 0.3 : 0.9, ease: 'power2.inOut' });
  useStore.getState().set({ travelling: false });
  // The back button may have been pressed on the way.
  if (to !== 'chapter' && worldFromHash() !== to) void travel(worldFromHash());
}

/** Ends the visit and returns to the entrance. A fresh page leaves nothing of the visit in memory. */
export async function logOut() {
  if (!(await endVisit())) {
    useStore.getState().set({ toast: 'Could not log out. Check your connection and try again.' });
    return;
  }
  await gsap.to(stage, { veil: 1, duration: 0.5, ease: 'power2.inOut' });
  location.replace(HOME);
}

export function worldFromHash(): World {
  const id = location.hash.replace(/^#\/?/, '');
  return isWorld(id) ? id : 'home';
}
