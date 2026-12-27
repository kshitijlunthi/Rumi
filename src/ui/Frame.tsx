import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { EVERY_PASSAGE } from '../content/reflections';
import { music } from '../lib/audio';
import { HAS_SONG } from '../lib/host';
import { preload } from '../worlds';
import { WORLDS, useStore } from '../state/store';
import { logOut, travel } from '../state/travel';

function Sound() {
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.5);
  const icon = 'grid size-10 shrink-0 place-items-center rounded-full transition hover:bg-white/15';
  return (
    <div className="fixed right-4 bottom-4 z-20 flex items-center rounded-full bg-[#2c1e42]/45 ring-1 ring-ivory/20 backdrop-blur-md" role="group" aria-label="Music">
      <button
        className={icon}
        aria-label={playing ? 'Pause music' : 'Play music'}
        title={playing ? 'Pause music' : 'Play music'}
        onClick={() => {
          setPlaying(!playing);
          if (playing) music.pause();
          else
            music.play().catch((error: Error) => {
              // Pausing before the song has loaded is not a failure.
              if (error.name === 'AbortError') return;
              setPlaying(false);
              useStore.getState().set({ toast: 'The music could not be played. Try again.' });
            });
        }}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
          {playing ? <path d="M4 3h3.5v12H4zM10.500 3H14v12h-3.500z" /> : <path d="M5 2.800v12.400L15.200 9z" />}
        </svg>
      </button>
      {playing && (
        <>
          <button
            className={icon}
            aria-label={muted ? 'Unmute' : 'Mute'}
            title={muted ? 'Unmute' : 'Mute'}
            onClick={() => {
              music.setMuted(!muted);
              setMuted(!muted);
            }}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 8v4h3l4 3.500v-11L6 8z" fill="currentColor" />
              {muted ? <path d="M13.500 8l4 4m0-4l-4 4" /> : <path d="M13 7.500a3.500 3.500 0 010 5M15.300 5.200a6.800 6.800 0 010 9.600" />}
            </svg>
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            aria-label="Volume"
            onChange={(e) => {
              const v = Number(e.target.value);
              setVolume(v);
              music.setVolume(v);
            }}
            className="mr-4 w-24 accent-gold"
          />
        </>
      )}
    </div>
  );
}

function Saved({ onClose }: { onClose: () => void }) {
  const saved = useStore((s) => s.saved);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
  const items = saved.flatMap((id) => EVERY_PASSAGE.get(id) ?? []).reverse();
  return (
    <motion.aside
      role="dialog"
      aria-label="Saved"
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ duration: 0.45, ease: [0.2, 0.9, 0.3, 1] }}
      className="scroll-soft fixed inset-y-0 right-0 z-30 w-full max-w-md bg-[#2a1d40]/92 p-6 pt-5 backdrop-blur-xl"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-display text-3xl">Saved</h2>
        <button className="quiet" onClick={onClose} autoFocus>
          Close
        </button>
      </div>
      {!items.length && <p className="mt-8 font-body text-lg">Nothing saved yet. When a poem or reflection stays with you, choose Save and it will wait here.</p>}
      <ul className="mt-5 grid gap-6">
        {items.map((p) => (
          <li key={p.id} className="border-b border-ivory/15 pb-5">
            <button
              className="block w-full text-left font-body text-lg leading-relaxed hover:text-gold"
              onClick={() => {
                useStore.getState().set({ passage: p });
                onClose();
              }}
            >
              {p.lines.slice(0, 3).map((l) => (
                <span key={l} className="block">
                  {l}
                </span>
              ))}
            </button>
            <div className="mt-2 flex items-center justify-between text-ivory/75">
              <span>{p.kind === 'rumi' ? 'Rumi' : 'Original, after Rumi'}</span>
              <button className="underline underline-offset-4 hover:text-white" onClick={() => useStore.getState().toggleSaved(p.id)}>
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
    </motion.aside>
  );
}

/** Navigation, saved list and sound: everything that stays put while the worlds change. */
export function Frame() {
  const world = useStore((s) => s.world);
  const count = useStore((s) => s.saved.length);
  const [menu, setMenu] = useState(false);
  const [saved, setSaved] = useState(false);
  const hidden = world === 'chapter';
  useEffect(() => {
    setMenu(false);
    setSaved(false);
  }, [world]);

  return (
    <>
      {!hidden && (
        <motion.header initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.4, delay: 0.8 }} className="pointer-events-none fixed inset-x-0 top-0 z-20">
          <div aria-hidden className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#2c1e42]/45 to-transparent" />
          <div className="relative flex items-center justify-between gap-4 px-4 py-3 sm:px-7">
            <nav aria-label="Worlds" className="pointer-events-auto">
              <ul className="hidden gap-1 lg:flex">
                {WORLDS.map((w) => (
                  <li key={w.id}>
                    <a
                      onPointerEnter={() => preload(w.id)}
                      href={w.id === 'home' ? '#/' : `#/${w.id}`}
                      aria-current={world === w.id ? 'page' : undefined}
                      onClick={(e) => {
                        e.preventDefault();
                        void travel(w.id);
                      }}
                      className={`on-scene relative block px-3 py-2 transition ${world === w.id ? 'text-white' : 'text-ivory/90 hover:text-white'}`}
                    >
                      {w.label}
                      {world === w.id && <motion.span layoutId="here" className="absolute inset-x-3 bottom-1 h-0.5 rounded-full bg-gold" />}
                    </a>
                  </li>
                ))}
              </ul>
              <button className="quiet lg:hidden" aria-expanded={menu} onClick={() => setMenu(!menu)}>
                {menu ? 'Close' : 'Worlds'}
              </button>
            </nav>
            <div className="pointer-events-auto flex gap-2">
              <button className="quiet" onClick={() => setSaved(true)}>
                Saved{count ? ` (${count})` : ''}
              </button>
              <button className="quiet" onClick={() => void logOut()}>
                Log out
              </button>
            </div>
          </div>
        </motion.header>
      )}
      <AnimatePresence>
        {menu && !hidden && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}
            className="fixed inset-0 z-[19] grid content-center bg-[#33234e]/88 px-8 backdrop-blur-lg lg:hidden"
          >
            <ul className="grid gap-1">
              {WORLDS.map((w) => (
                <li key={w.id}>
                  <button
                    onClick={() => {
                      setMenu(false);
                      void travel(w.id);
                    }}
                    aria-current={world === w.id ? 'page' : undefined}
                    className={`py-1.5 font-display text-[2rem] leading-tight ${world === w.id ? 'text-gold' : ''}`}
                  >
                    {w.label}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{saved && !hidden && <Saved onClose={() => setSaved(false)} />}</AnimatePresence>
      {HAS_SONG && <Sound />}
    </>
  );
}
