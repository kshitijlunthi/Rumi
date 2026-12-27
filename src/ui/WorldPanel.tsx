import { AnimatePresence, motion } from 'framer-motion';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { SOUL_LETTERS } from '../content/letters';
import { CATEGORIES, type Category, POEMS, type Passage, poemOfTheDay, searchPoems } from '../content/poems';
import { CLUSTERS, DERVISH_THOUGHTS, REFLECTIONS, REFLECTION_THEMES } from '../content/reflections';
import { unfold } from '../lib/api';
import { HOME } from '../lib/host';
import { pickOther } from '../lib/random';
import { useStore } from '../state/store';
import { signals } from '../state/signals';
import { travel } from '../state/travel';
import { ChapterPanel } from './ChapterPanel';
import { Parchment, pageButton } from './Parchment';
import { bookPoems } from './Reader';

const set = (patch: Parameters<ReturnType<typeof useStore.getState>['set']>[0]) => useStore.getState().set(patch);

/** The low strip of controls that each world shares. */
function Dock({ title, hint, children }: { title?: string; hint?: string; children?: ReactNode }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      transition={{ duration: 0.8 }}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-10 px-5 pt-24 pb-20 sm:px-8 sm:pr-24 sm:pb-6"
      style={{ background: 'linear-gradient(transparent, rgb(38 24 58 / .62))' }}
    >
      {title && <h1 className="on-scene font-display text-[clamp(1.700rem,3.600vw,2.700rem)] leading-tight">{title}</h1>}
      {hint && <p className="on-scene mt-1 max-w-[60ch] font-body text-lg leading-snug">{hint}</p>}
      <div className="pointer-events-auto mt-4 flex flex-wrap items-center gap-2">{children}</div>
    </motion.section>
  );
}

function HomePanel() {
  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 2, delay: 1.6 }}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-10 px-6 pt-32 pb-20 sm:px-10 sm:pb-10"
      style={{ background: 'linear-gradient(transparent, rgb(52 32 74 / .66))' }}
    >
      <h1 className="sr-only">Rumi</h1>
      <p className="on-scene font-display text-[clamp(1.600rem,3.700vw,2.900rem)] leading-[1.18]">
        Beyond words.
        <br />
        Beyond time.
        <br />
        Beyond the self.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <p className="on-scene font-body text-xl">A universe of poetry, love and discovery.</p>
        <button className="quiet pointer-events-auto" onClick={() => void travel('garden')}>
          Walk into the garden
        </button>
      </div>
    </motion.section>
  );
}

function openPoem(p: Passage, book: Category | 'daily') {
  const wasOpen = useStore.getState().book === book;
  set({ book });
  // Let the book in the room come forward and open before its pages fill the screen.
  const wait = !useStore.getState().canDraw || wasOpen ? 0 : 1900;
  clearTimeout(opening);
  opening = window.setTimeout(() => {
    if (useStore.getState().book === book && useStore.getState().world === 'poetry') set({ passage: p });
  }, wait);
}
let opening = 0;
signals.openBook = (book) => openPoem(bookPoems(book)[0]!, book);

function LibraryPanel() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | null>(null);
  const [open, setOpen] = useState(false);
  const book = useStore((s) => s.book);
  const results = searchPoems(query, category);
  if (book) return null;
  return (
    <>
      <Dock title="The poetry library" hint="Seven books, one for each door into Rumi. Choose a book, or look for a line you half remember.">
        <button className="quiet" onClick={() => setOpen(!open)} aria-expanded={open}>
          Search poems
        </button>
        <button className="quiet" onClick={() => openPoem(poemOfTheDay(), 'daily')}>
          Today’s poem
        </button>
        <button
          className="quiet"
          onClick={() => {
            const p = pickOther(POEMS);
            openPoem(p, p.theme as Category);
          }}
        >
          Surprise me
        </button>
      </Dock>
      <AnimatePresence>
        {open && (
          <motion.aside
            role="dialog"
            aria-label="Search poems"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.45, ease: [0.2, 0.9, 0.3, 1] }}
            onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
            className="fixed inset-y-0 left-0 z-30 flex w-full max-w-md flex-col gap-4 bg-[#2a1d30]/93 p-6 backdrop-blur-xl"
          >
            <div className="flex items-center gap-3">
              <input type="search" autoFocus className="field" placeholder="Rose, sea, silence..." aria-label="Search poems" value={query} onChange={(e) => setQuery(e.target.value)} />
              <button className="quiet" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button className="quiet !px-3 !py-1" aria-pressed={!category} onClick={() => setCategory(null)}>
                All
              </button>
              {CATEGORIES.map((c) => (
                <button key={c} className="quiet !px-3 !py-1" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>
                  {c}
                </button>
              ))}
            </div>
            <p aria-live="polite" className="text-ivory/80">
              {results.length ? `${results.length} ${results.length === 1 ? 'poem' : 'poems'}` : 'No poem has those words. Try one word, such as “heart” or “garden”.'}
            </p>
            <ul className="scroll-soft -mr-3 flex-1 pr-3">
              {results.map((p) => (
                <li key={p.id} className="border-b border-ivory/12">
                  <button
                    className="group w-full py-3 text-left"
                    onClick={() => {
                      setOpen(false);
                      openPoem(p, p.theme as Category);
                    }}
                  >
                    <span className="font-body text-xl group-hover:text-gold">{p.title}</span>
                    <span className="block truncate font-body text-ivory/75">{p.lines[0]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}

function ConstellationPanel() {
  const cluster = useStore((s) => s.cluster);
  return (
    <Dock title="Constellation of thoughts" hint="Drag to turn the sky. Each bright star holds a poem or a thought.">
      {CLUSTERS.map((c, i) => (
        <button key={c.theme} className="quiet" aria-pressed={cluster === i} onClick={() => set({ cluster: cluster === i ? null : i })}>
          {c.theme}
        </button>
      ))}
      <button
        className="quiet"
        onClick={() => {
          const i = cluster ?? Math.floor(Math.random() * CLUSTERS.length);
          set({ cluster: i, passage: pickOther(CLUSTERS[i]!.passages) });
        }}
      >
        Open a star
      </button>
    </Dock>
  );
}

function DervishPanel() {
  return (
    <Dock title="Whirling universe" hint="Drag to walk around him. Touch the dervish to hear what the turning says.">
      <button className="quiet" onClick={() => set({ passage: pickOther(DERVISH_THOUGHTS) })}>
        Listen
      </button>
    </Dock>
  );
}

function GardenPanel() {
  const [hint, setHint] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setHint(false), 14_000);
    return () => clearTimeout(id);
  }, []);
  const touch = matchMedia('(pointer: coarse)').matches;
  return (
    <Dock
      title={hint ? 'The garden of Rumi' : undefined}
      hint={hint ? `Drag to look around. ${touch ? 'Tap the ground' : 'Click the ground, or use the arrow keys,'} to walk. Every flower has something to say.` : undefined}
    >
      <button className="quiet" onClick={() => signals.wander?.()}>
        Lead me to a flower
      </button>
    </Dock>
  );
}

function LettersPanel() {
  const open = useStore((s) => s.letter);
  const letter = SOUL_LETTERS.find((l) => l.id === open);
  const [read, setRead] = useState(false);
  const canDraw = useStore((s) => s.canDraw);
  useEffect(() => {
    setRead(false);
    if (!open) return;
    // The envelope opens in the scene first.
    const id = setTimeout(() => setRead(true), canDraw ? 2300 : 0);
    return () => clearTimeout(id);
  }, [open, canDraw]);
  const close = () => set({ letter: null });
  return (
    <>
      <AnimatePresence>
        {!open && (
          <Dock title="Letters to the soul" hint="Six letters, waiting for the day they are needed.">
            {SOUL_LETTERS.map((l) => (
              <button key={l.id} className="quiet" onClick={() => set({ letter: l.id })}>
                {l.title}
              </button>
            ))}
          </Dock>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {letter && read && (
          <Parchment
            label={letter.title}
            paragraphs={letter.paragraphs}
            onClose={close}
            footer={
              <>
                <span className="text-ink/80">Written for this site, inspired by Rumi</span>
                <button className={pageButton} onClick={close}>
                  Fold the letter
                </button>
              </>
            }
          />
        )}
      </AnimatePresence>
    </>
  );
}

function ReflectionsPanel() {
  const passage = useStore((s) => s.passage);
  const show = (theme?: string) => set({ passage: pickOther(theme ? REFLECTIONS.filter((r) => r.theme === theme) : REFLECTIONS, passage?.id) });
  return (
    <Dock title="Reflections of life" hint="Seven lotuses on still water. Touch one, or choose what you need to hear about.">
      {REFLECTION_THEMES.map((t) => (
        <button key={t} className="quiet" aria-pressed={passage?.theme === t} onClick={() => show(t)}>
          {t}
        </button>
      ))}
      <button className="quiet" onClick={() => show()}>
        Any reflection
      </button>
    </Dock>
  );
}

const FAILURES = {
  wrong: 'The petals stay closed. That is not the code.',
  invalid: 'The petals stay closed. That is not the code.',
  no_visit: 'This flower no longer remembers you. Return to the entrance and introduce yourself again.',
  too_many: 'The flower needs to rest. Try again in fifteen minutes.',
  offline: 'The flower could not be reached. Check your connection and try again.',
};

/** Shown when the quiet flower is touched. */
function Gate() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<keyof typeof FAILURES | null>(null);
  const [tries, setTries] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const close = () => set({ gate: false });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!code.trim()) {
      input.current?.focus();
      return;
    }
    setBusy(true);
    const result = await unfold(code);
    setBusy(false);
    if ('chapter' in result) {
      set({ chapter: result.chapter });
      void travel('chapter');
      return;
    }
    setFailure(result.failure);
    if (result.failure === 'wrong') setTries(tries + 1);
    input.current?.select();
  };
  const hint =
    tries >= 4
      ? 'Write it as one word: your name, then the year, month and day.'
      : tries >= 2
        ? 'It begins with the name you came in with, and ends with the day you began.'
        : null;
  return (
    <motion.div
      className="scroll-soft fixed inset-0 z-30 grid place-items-center bg-[#1d1230]/55 px-4 py-8 backdrop-blur-[3px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.7 }}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <motion.form
        onSubmit={submit}
        noValidate
        role="dialog"
        aria-modal
        aria-label="A quiet flower"
        onKeyDown={(e) => e.key === 'Escape' && close()}
        initial={{ scale: 0.86 }}
        animate={{ scale: 1 }}
        transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
        className="glass w-full max-w-[33rem] px-7 py-10 text-center sm:px-12"
        style={{ '--gx': '50%', '--gy': '0%' } as React.CSSProperties}
      >
        <p className="on-scene font-display text-[clamp(1.500rem,4vw,2rem)] leading-snug text-balance">Not every flower blooms for the world to see.</p>
        <p className="on-scene mt-3 font-body text-xl leading-snug text-balance">Some carry stories that are waiting for the right moment to unfold.</p>
        <p className="on-scene mt-6 font-body text-lg text-[#f6dfb0] italic">Perhaps you have discovered something special.</p>
        <label htmlFor="code" className="mt-6 mb-2 block font-medium">
          ENTER THE SECRET CODE
        </label>
        <input
          ref={input}
          id="code"
          className="field text-center"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={120}
          aria-invalid={!!failure}
          aria-describedby="code-note"
        />
        <div id="code-note" aria-live="polite">
          {failure && <p className="mt-2 text-[#ffd9cf]">{FAILURES[failure]}</p>}
          {hint && failure === 'wrong' && <p className="mt-2 font-body text-lg italic">{hint}</p>}
        </div>
        {failure === 'no_visit' ? (
          <button type="button" className="invite mt-6 w-full" onClick={() => location.assign(HOME)}>
            Return to the entrance
          </button>
        ) : (
          <button className="invite mt-6 w-full" aria-busy={busy}>
            UNLOCK THE CHAPTER
          </button>
        )}
        <button type="button" className="mt-4 underline-offset-4 hover:underline" onClick={close}>
          Leave the flower in peace
        </button>
      </motion.form>
    </motion.div>
  );
}

export function WorldPanel() {
  const world = useStore((s) => s.world);
  const travelling = useStore((s) => s.travelling);
  const reading = useStore((s) => !!s.passage);
  const gate = useStore((s) => s.gate);
  const panels: Record<string, ReactNode> = {
    home: <HomePanel key="home" />,
    poetry: <LibraryPanel key="poetry" />,
    constellation: <ConstellationPanel key="constellation" />,
    whirling: <DervishPanel key="whirling" />,
    garden: <GardenPanel key="garden" />,
    letters: <LettersPanel key="letters" />,
    reflections: <ReflectionsPanel key="reflections" />,
    chapter: <ChapterPanel key="chapter" />,
  };
  return (
    <>
      <AnimatePresence>{!travelling && !reading && panels[world]}</AnimatePresence>
      <AnimatePresence>{gate && !travelling && <Gate key="gate" />}</AnimatePresence>
    </>
  );
}
