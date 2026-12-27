import { AnimatePresence, MotionConfig } from 'framer-motion';
import gsap from 'gsap';
import { Component, type ReactNode, Suspense, lazy, useEffect, useRef } from 'react';
import { hasVisit } from './lib/api';
import { useStore } from './state/store';
import { boot, stage, travel, worldFromHash } from './state/travel';
import { Entry } from './ui/Entry';
import { Frame } from './ui/Frame';
import { Reader } from './ui/Reader';
import { WorldPanel } from './ui/WorldPanel';

const Stage = lazy(() => import('./three/Stage').then((m) => ({ default: m.Stage })));

/** If the 3D scene cannot run, the words, letters and navigation still do. */
class Quietly extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.error('The 3D scene stopped:', error);
    useStore.setState({ canDraw: false });
    boot.release();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The mist that covers the change from one world to the next. */
function Veil() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const draw = () => {
      const el = ref.current;
      if (!el) return;
      const v = stage.veil;
      el.style.visibility = v < 0.004 ? 'hidden' : 'visible';
      el.style.opacity = String(Math.min(1, v * 1.15));
      const edge = 150 * v;
      const mask = `radial-gradient(circle at 50% 52%, transparent ${Math.max(0, 62 - edge)}%, #000 ${Math.max(0.1, 118 - edge)}%)`;
      el.style.maskImage = v > 0.985 ? 'none' : mask;
    };
    gsap.ticker.add(draw);
    return () => gsap.ticker.remove(draw);
  }, []);
  return (
    <div
      ref={ref}
      aria-hidden
      className="fixed inset-0 z-40"
      style={{ background: 'radial-gradient(circle at 50% 60%, #f7dcd2, #e3b3cc 38%, #a98bcb 72%, #6a5596)' }}
    />
  );
}

function Toast() {
  const toast = useStore((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => useStore.getState().set({ toast: null }), 2600);
    return () => clearTimeout(id);
  }, [toast]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-20 z-50 sm:top-auto sm:bottom-24 flex justify-center px-6">
      {toast && <p className="rounded-full bg-ivory px-5 py-2 text-plum shadow-xl">{toast}</p>}
    </div>
  );
}

export function App() {
  const phase = useStore((s) => s.phase);
  const canDraw = useStore((s) => s.canDraw);

  useEffect(() => {
    let alive = true;
    void hasVisit().then((known) => {
      if (!alive) return;
      useStore.getState().set(known ? { phase: 'inside', world: worldFromHash() } : { phase: 'entry', world: 'home' });
      void boot.lift();
    });
    const back = () => {
      const s = useStore.getState();
      if (s.phase === 'inside') void travel(worldFromHash());
    };
    // A browser may bring back a page from before logging out, exactly as it was.
    const restored = (e: PageTransitionEvent) => e.persisted && location.reload();
    addEventListener('pageshow', restored);
    addEventListener('popstate', back);
    return () => {
      alive = false;
      removeEventListener('pageshow', restored);
      removeEventListener('popstate', back);
    };
  }, []);

  // Someone who followed a link to one world still goes there after introducing themselves.
  useEffect(() => {
    if (phase === 'inside' && useStore.getState().world !== 'chapter') void travel(worldFromHash());
  }, [phase]);

  return (
    <MotionConfig reducedMotion="user">
      {phase !== 'checking' && canDraw && (
        <Quietly>
          <Suspense fallback={null}>
            <Stage />
          </Suspense>
        </Quietly>
      )}
      <AnimatePresence>{phase === 'entry' && <Entry key="entry" />}</AnimatePresence>
      {phase === 'inside' && (
        <>
          <Frame />
          <WorldPanel />
          <Reader />
        </>
      )}
      <Veil />
      <Toast />
    </MotionConfig>
  );
}
