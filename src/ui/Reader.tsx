import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { type Category, POEMS, type Passage, poemOfTheDay } from '../content/poems';
import { CLUSTERS, DERVISH_THOUGHTS, GARDEN_PASSAGES, REFLECTIONS } from '../content/reflections';
import { pickOther } from '../lib/random';
import { copyPassage, credit, sharePassage } from '../lib/share';
import { useStore } from '../state/store';

/** Lets each world offer "another" from its own collection. */
function pool(p: Passage): Passage[] {
  const { world, cluster } = useStore.getState();
  if (world === 'constellation') return CLUSTERS[cluster ?? 0]!.passages;
  if (world === 'whirling') return DERVISH_THOUGHTS;
  if (world === 'reflections') return REFLECTIONS.filter((r) => r.theme === p.theme);
  if (world === 'garden') return GARDEN_PASSAGES;
  return POEMS;
}

function Actions({ p, onNext, nextLabel, tone }: { p: Passage; onNext?: () => void; nextLabel?: string; tone: 'scene' | 'page' }) {
  const isSaved = useStore((s) => s.saved.includes(p.id));
  const cls =
    tone === 'scene'
      ? 'quiet'
      : 'rounded-full px-4 py-1.5 text-ink ring-1 ring-ink/30 transition hover:bg-ink hover:text-ivory aria-pressed:bg-ink aria-pressed:text-ivory';
  return (
    <div className="flex flex-wrap gap-2">
      <button className={cls} aria-pressed={isSaved} onClick={() => useStore.getState().toggleSaved(p.id)}>
        {isSaved ? 'Saved' : 'Save'}
      </button>
      <button className={cls} onClick={() => void copyPassage(p)}>
        Copy
      </button>
      <button className={cls} onClick={() => void sharePassage(p)}>
        Share
      </button>
      {onNext && (
        <button className={cls} onClick={onNext}>
          {nextLabel}
        </button>
      )}
    </div>
  );
}

function Words({ lines, className }: { lines: string[]; className: string }) {
  let i = 0;
  return (
    <div className={className}>
      {lines.map((line, n) => (
        <p key={n} className="mt-[0.35em] first:mt-0">
          {line.split(' ').map((w, k) => (
            <span key={k}>
              <span className="written" style={{ '--i': i++ } as React.CSSProperties}>
                {w}
              </span>{' '}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}

/** Text laid straight onto the scenery, for every world except the library. */
function ScenePassage({ p }: { p: Passage }) {
  const close = () => useStore.getState().set({ passage: null });
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => panel.current?.focus({ preventScroll: true }), [p.id]);
  const long = p.lines.length > 4;
  return (
    <motion.div
      ref={panel}
      tabIndex={-1}
      role="dialog"
      aria-label={p.title ?? p.theme}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6 }}
      onKeyDown={(e) => e.key === 'Escape' && close()}
      className="scroll-soft on-scene fixed inset-x-0 bottom-0 z-[15] flex max-h-[74dvh] flex-col px-6 pt-20 pb-20 outline-none md:inset-y-0 md:left-auto md:max-h-none md:w-[min(54rem,64vw)] md:py-20 md:pr-16 md:pl-[min(14rem,16vw)]"
      style={{ background: 'var(--scrim)' }}
    >
      <div className="my-auto">
        <p className="font-body text-lg text-[#f0d6a5] italic">{p.title ?? p.theme}</p>
        {p.persian && (
          <div lang="fa" dir="rtl" className="mt-3 text-left font-persian text-xl leading-[2.3] text-ivory/95 md:text-2xl md:leading-[2.3]">
            {p.persian.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
        )}
        <Words
          key={p.id}
          lines={p.lines}
          className={`mt-3 font-body leading-snug text-balance ${long ? 'text-[clamp(1.2rem,2vw,1.6rem)]' : 'text-[clamp(1.5rem,2.9vw,2.4rem)]'}`}
        />
        <p className="mt-5 text-ivory/85">{credit(p)}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Actions p={p} tone="scene" nextLabel="Another" onNext={() => useStore.getState().set({ passage: pickOther(pool(p), p.id) })} />
          <button className="quiet" onClick={close}>
            Close
          </button>
        </div>
      </div>
    </motion.div>
  );
}

/** Which poems a library book holds. */
export function bookPoems(book: Category | 'daily'): Passage[] {
  return book === 'daily' ? [poemOfTheDay()] : POEMS.filter((p) => p.theme === book);
}

/** The open manuscript. */
function BookPages({ p, book }: { p: Passage; book: Category | 'daily' }) {
  const set = useStore.getState().set;
  const close = () => set({ book: null, passage: null });
  const all = bookPoems(book);
  const at = all.findIndex((x) => x.id === p.id);
  const go = (by: number) => set({ passage: all[(at + by + all.length) % all.length]! });
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => panel.current?.focus({ preventScroll: true }), []);
  const page = 'parchment relative p-6 sm:p-9 md:min-h-[27rem]';
  return (
    <motion.div className="scroll-soft fixed inset-0 z-30 grid place-items-center px-3 py-16 [perspective:1800px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.4 } }} onClick={(e) => e.target === e.currentTarget && close()}>
      <motion.div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-label={p.title}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close();
          if (at >= 0 && all.length > 1 && e.key === 'ArrowRight') go(1);
          if (at >= 0 && all.length > 1 && e.key === 'ArrowLeft') go(-1);
        }}
        className="grid w-full max-w-5xl outline-none [transform-style:preserve-3d] md:grid-cols-2"
        initial={{ scale: 0.7, rotateX: 28 }}
        animate={{ scale: 1, rotateX: 0 }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      >
        <motion.div className={`${page} flex flex-col justify-between gap-6 rounded-t-xl md:origin-right md:rounded-l-xl md:rounded-tr-none`} initial={{ rotateY: 84 }} animate={{ rotateY: 0 }} transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}>
          <div>
            <p className="font-body text-lg text-[#8a5a2b] italic">{book === 'daily' ? 'Today’s poem' : p.theme}</p>
            <h2 className="mt-1 font-display text-[clamp(1.900rem,4vw,2.900rem)] leading-tight text-balance text-plum">{p.title}</h2>
          </div>
          {p.persian ? (
            <div lang="fa" dir="rtl" className="text-center font-persian text-[clamp(1.200rem,2.300vw,1.650rem)] leading-[2.4] text-[#6b3f22]">
              {p.persian.map((l) => (
                <p key={l}>{l}</p>
              ))}
            </div>
          ) : (
            <Shamsa />
          )}
          <p className="text-ink/85">{credit(p)}</p>
          <span aria-hidden className="absolute inset-y-0 right-0 hidden w-16 bg-gradient-to-l from-[#7a5028]/45 to-transparent md:block" />
        </motion.div>
        <motion.div className={`${page} flex flex-col justify-between gap-6 rounded-b-xl md:origin-left md:rounded-r-xl md:rounded-bl-none`} initial={{ rotateY: -84 }} animate={{ rotateY: 0 }} transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}>
          <span aria-hidden className="absolute inset-y-0 left-0 hidden w-16 bg-gradient-to-r from-[#7a5028]/45 to-transparent md:block" />
          <Words key={p.id} lines={p.lines} className="relative font-body text-[1.250rem] leading-normal" />
          <div className="relative grid gap-3">
            <Actions p={p} tone="page" />
            <div className="flex items-center justify-between">
              {at >= 0 && all.length > 1 ? (
                <div className="flex items-center gap-1">
                  <button className="rounded-full px-3 py-1.5 hover:bg-ink/10" onClick={() => go(-1)}>
                    Previous
                  </button>
                  <span className="tabular-nums" aria-live="polite">
                    {at + 1} of {all.length}
                  </span>
                  <button className="rounded-full px-3 py-1.5 hover:bg-ink/10" onClick={() => go(1)}>
                    Next
                  </button>
                </div>
              ) : (
                <span />
              )}
              <button className="rounded-full px-3 py-1.5 hover:bg-ink/10" onClick={close}>
                Close book
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

/** Illuminated sun rosette, as painted on Persian title pages. */
function Shamsa() {
  return (
    <svg viewBox="-100 -100 200 200" className="mx-auto w-40 text-[#a97c3a]" aria-hidden>
      {Array.from({ length: 16 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 22.5})`} fill="none" stroke="currentColor" strokeWidth="1.300">
          <path d="M0-30C16-46 14-70 0-88C-14-70-16-46 0-30Z" fill={i % 2 ? '#49385f' : '#d6b477'} fillOpacity=".28" />
          <path d="M0-88V-97" />
          <circle cy="-60" r="3" fill="currentColor" />
        </g>
      ))}
      <circle r="29" fill="#49385f" fillOpacity=".85" stroke="currentColor" strokeWidth="2" />
      {Array.from({ length: 8 }, (_, i) => (
        <path key={i} transform={`rotate(${i * 45})`} d="M0-24C7-15 6-7 0 0C-6-7-7-15 0-24Z" fill="#d6b477" />
      ))}
    </svg>
  );
}

export function Reader() {
  const passage = useStore((s) => s.passage);
  const book = useStore((s) => s.book);
  const world = useStore((s) => s.world);
  const inBook = world === 'poetry' && passage?.kind === 'rumi';
  return (
    <AnimatePresence mode="wait">
      {passage &&
        world !== 'chapter' &&
        (inBook ? <BookPages key="book" p={passage} book={book ?? (passage.theme as Category)} /> : <ScenePassage key={`${world}-scene`} p={passage} />)}
    </AnimatePresence>
  );
}
