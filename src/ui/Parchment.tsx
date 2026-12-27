import { motion } from 'framer-motion';
import { type ReactNode, useEffect, useRef } from 'react';

/** A folded sheet that opens and is written on as you watch. */
export function Parchment({ label, paragraphs, onClose, footer }: { label: string; paragraphs: string[]; onClose: () => void; footer: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  let i = 0;
  return (
    <motion.div className="scroll-soft fixed inset-0 z-30 grid place-items-center px-3 py-10 [perspective:1600px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.5 } }}>
      <motion.article
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-label={label}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        initial={{ y: 90, scale: 0.72, rotateX: 58, clipPath: 'inset(36% 0% 36% 0%)' }}
        animate={{ y: 0, scale: 1, rotateX: 0, clipPath: 'inset(-12% -12% -12% -12%)' }}
        transition={{ duration: 1.7, ease: [0.2, 0.85, 0.25, 1] }}
        className="parchment relative w-full max-w-[44rem] rounded-[3px] px-7 py-10 outline-none sm:px-16 sm:py-14"
      >
        {/* Creases where the sheet was folded in three. */}
        {[33.3, 66.6].map((top) => (
          <span key={top} aria-hidden className="pointer-events-none absolute inset-x-0 h-9 -translate-y-1/2 bg-gradient-to-b from-transparent via-[#7a5028]/22 to-transparent" style={{ top: `${top}%` }} />
        ))}
        <div className="relative font-hand text-[clamp(1.450rem,3vw,1.750rem)] leading-[1.45] text-[#3b2440]" style={{ '--pace': '70ms', '--wait': '1200ms' } as React.CSSProperties}>
          {paragraphs.map((p, n) => (
            <p key={n} className="mt-[0.85em] first:mt-0">
              {p.split('\n').map((line, l) => (
                <span key={l} className="block">
                  {line.split(' ').map((w, k) => (
                    <span key={k}>
                      <span className="written" style={{ '--i': i++ } as React.CSSProperties}>
                        {w}
                      </span>{' '}
                    </span>
                  ))}
                </span>
              ))}
            </p>
          ))}
        </div>
        <div className="relative mt-10 flex flex-wrap items-center justify-between gap-3">{footer}</div>
      </motion.article>
    </motion.div>
  );
}

export const pageButton = 'rounded-full px-4 py-2 text-ink ring-1 ring-ink/30 transition hover:bg-ink hover:text-ivory';
