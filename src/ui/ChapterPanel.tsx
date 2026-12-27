import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useStore } from '../state/store';
import { travel } from '../state/travel';
import { Parchment, pageButton } from './Parchment';

/** The words of the last chapter. All of them arrive from the server. */
export function ChapterPanel() {
  const chapter = useStore((s) => s.chapter);
  const stage = useStore((s) => s.stage);
  const canDraw = useStore((s) => s.canDraw);
  const set = useStore((s) => s.set);
  const [read, setRead] = useState(false);

  useEffect(() => {
    // Without 3D there is no lid to wait for.
    if (stage === 'opening' && !canDraw) set({ stage: 'reveal' });
    setRead(false);
    if (stage !== 'letter') return;
    const id = setTimeout(() => setRead(true), canDraw ? 2700 : 0);
    return () => clearTimeout(id);
  }, [stage, canDraw, set]);

  if (!chapter) return null;
  const leave = () => {
    void travel('garden').then(() => set({ chapter: null }));
  };
  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0, transition: { duration: 0.8 } } };

  return (
    <AnimatePresence>
      {stage === 'chest' && (
        <motion.div key="chest" {...fade} transition={{ duration: 1.6, delay: 0.8 }} className="pointer-events-none fixed inset-x-0 bottom-0 z-10 grid justify-items-center gap-6 px-6 pt-28 pb-20 text-center sm:pb-14" style={{ background: 'linear-gradient(transparent, rgb(18 10 32 / .8))' }}>
          <p className="on-scene max-w-[32ch] font-display text-[clamp(1.600rem,3.800vw,2.700rem)] leading-tight text-balance">{chapter.chest.line}</p>
          <button className="invite pointer-events-auto" onClick={() => set({ stage: 'opening' })}>
            {chapter.chest.button}
          </button>
        </motion.div>
      )}

      {stage === 'reveal' && (
        <motion.div key="reveal" {...fade} transition={{ duration: 0.8 }} className="scroll-soft fixed inset-0 z-10 grid place-items-center px-6 py-12 text-center" style={{ background: 'radial-gradient(60rem 34rem at 50% 50%, rgb(22 12 38 / .72), rgb(22 12 38 / .3) 70%, transparent)' }}>
          <div className="max-w-[46rem]">
            <h1 className="font-display text-[clamp(2.600rem,9vw,6.200rem)] leading-[1.02] text-[#ffe9bd] [text-shadow:0_0_36px_rgb(255_190_90/.75),0_2px_10px_rgb(60_25_10/.8)]">
              {chapter.reveal.title.split(' ').map((word, w) => (
                <span key={w} className="inline-block whitespace-nowrap">
                  {[...word].map((ch, i) => (
                    <motion.span key={i} className="inline-block" initial={{ opacity: 0, y: 34, scale: 1.5, filter: 'blur(14px)' }} animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }} transition={{ duration: 1, delay: 0.3 + (w * 5 + i) * 0.075, ease: [0.16, 1, 0.3, 1] }}>
                      {ch}
                    </motion.span>
                  ))}
                  {w === 0 && '\u00a0'}
                </span>
              ))}
            </h1>
            <motion.p {...fade} transition={{ duration: 1.4, delay: 2 }} className="on-scene mt-4 font-body text-[clamp(1.250rem,2.600vw,1.700rem)] text-[#ffe9cf] italic">
              {chapter.reveal.subtitle}
            </motion.p>
            <div className="on-scene mt-7 grid gap-3.5 font-body text-[clamp(1.120rem,1.900vw,1.350rem)] leading-snug">
              {chapter.reveal.paragraphs.map((p, i) => (
                <motion.p key={i} initial={{ opacity: 0, filter: 'blur(8px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }} transition={{ duration: 1.6, delay: 3.2 + i * 1.7 }} className="text-balance">
                  {p}
                </motion.p>
              ))}
            </div>
            <motion.button {...fade} transition={{ duration: 1.2, delay: 10 }} className="invite mt-9" onClick={() => set({ stage: 'envelope' })}>
              Turn the page
            </motion.button>
          </div>
        </motion.div>
      )}

      {stage === 'envelope' && (
        <motion.div key="envelope" {...fade} transition={{ duration: 1.4, delay: 1 }} className="pointer-events-none fixed inset-x-0 bottom-0 z-10 grid justify-items-center gap-5 px-6 pt-28 pb-20 text-center sm:pb-14" style={{ background: 'linear-gradient(transparent, rgb(18 10 32 / .8))' }}>
          <p className="on-scene font-display text-[clamp(1.500rem,3.600vw,2.500rem)] leading-tight text-balance">{chapter.envelope}</p>
          <button className="invite pointer-events-auto" onClick={() => set({ stage: 'letter' })}>
            Break the seal
          </button>
        </motion.div>
      )}

      {stage === 'letter' && read && (
        <Parchment
          key="letter"
          label="A letter for you"
          paragraphs={chapter.letter}
          onClose={() => set({ stage: 'envelope' })}
          footer={
            <>
              <button className={pageButton} onClick={() => set({ stage: 'envelope' })}>
                Fold the letter
              </button>
              <button className={pageButton} onClick={leave}>
                Return to the garden
              </button>
            </>
          }
        />
      )}
    </AnimatePresence>
  );
}
