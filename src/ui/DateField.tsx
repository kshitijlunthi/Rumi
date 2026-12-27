import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useId, useRef, useState } from 'react';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Reads DD/MM/YYYY and returns YYYY-MM-DD, or null when it is not a real past date. */
export function readDate(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  const real = date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d;
  return real && y >= 1900 && date.getTime() <= Date.now() ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

interface Props {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  describedBy?: string;
}

/** A typed date with slashes added for you, plus a calendar for choosing one. */
export function DateField({ id, value, onChange, invalid, describedBy }: Props) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ year: 1998, month: 0 });
  const box = useRef<HTMLDivElement>(null);
  const calendar = useId();
  const thisYear = new Date().getFullYear();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    addEventListener('pointerdown', away);
    return () => removeEventListener('pointerdown', away);
  }, [open]);

  const type = (raw: string) => {
    // Allow a slash typed after a single digit: "4/" means "04/".
    const eased = raw.replace(/(^|\/)(\d)\//g, '$10$2/');
    const digits = eased.replace(/\D/g, '').slice(0, 8);
    let out = digits.slice(0, 2);
    if (digits.length > 2) out += `/${digits.slice(2, 4)}`;
    if (digits.length > 4) out += `/${digits.slice(4)}`;
    if (raw.length > value.length && (digits.length === 2 || digits.length === 4)) out += '/';
    onChange(out);
  };
  const toggle = () => {
    const iso = readDate(value);
    if (iso) setView({ year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) - 1 });
    setOpen(!open);
  };
  const step = (by: number) => {
    const next = new Date(view.year, view.month + by, 1);
    if (next.getFullYear() >= 1900 && next.getTime() <= Date.now()) setView({ year: next.getFullYear(), month: next.getMonth() });
  };

  const blanks = (new Date(view.year, view.month, 1).getDay() + 6) % 7;
  const days = new Date(view.year, view.month + 1, 0).getDate();

  return (
    <div
      ref={box}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <input
        id={id}
        className="field pr-14"
        value={value}
        onChange={(e) => type(e.target.value)}
        placeholder="DD/MM/YYYY"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        aria-invalid={invalid}
        aria-describedby={describedBy}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label="Choose from a calendar"
        aria-expanded={open}
        aria-controls={calendar}
        className="absolute inset-y-0 right-2 my-auto grid size-10 place-items-center rounded-xl text-ivory/80 transition hover:text-white"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </svg>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            id={calendar}
            role="group"
            aria-label="Calendar"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="absolute bottom-full left-0 z-20 mb-2 w-full rounded-2xl bg-[#3b2a55] p-3 shadow-2xl ring-1 ring-white/20"
          >
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => step(-1)} aria-label="Previous month" className="grid size-9 place-items-center rounded-lg text-xl hover:bg-white/10">
                ‹
              </button>
              <select
                aria-label="Month"
                value={view.month}
                onChange={(e) => setView({ ...view, month: Number(e.target.value) })}
                className="min-w-0 flex-1 rounded-lg bg-[#523e72] px-2 py-1.5"
              >
                {MONTHS.map((m, i) => (
                  <option key={m} value={i}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                aria-label="Year"
                value={view.year}
                onChange={(e) => setView({ ...view, year: Number(e.target.value) })}
                className="rounded-lg bg-[#523e72] px-2 py-1.5"
              >
                {Array.from({ length: thisYear - 1899 }, (_, i) => thisYear - i).map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
              <button type="button" onClick={() => step(1)} aria-label="Next month" className="grid size-9 place-items-center rounded-lg text-xl hover:bg-white/10">
                ›
              </button>
            </div>
            <div className="mt-2 grid grid-cols-7 text-center">
              {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => (
                <span key={d} className="py-1 text-sm text-ivory/70">
                  {d}
                </span>
              ))}
              {Array.from({ length: blanks }, (_, i) => (
                <span key={`b${i}`} />
              ))}
              {Array.from({ length: days }, (_, i) => {
                const text = `${pad(i + 1)}/${pad(view.month + 1)}/${view.year}`;
                const chosen = text === value;
                return (
                  <button
                    key={text}
                    type="button"
                    disabled={!readDate(text)}
                    aria-label={`${i + 1} ${MONTHS[view.month]} ${view.year}`}
                    aria-pressed={chosen}
                    onClick={() => {
                      onChange(text);
                      setOpen(false);
                    }}
                    className={`mx-auto grid size-9 place-items-center rounded-full tabular-nums transition disabled:opacity-30 ${chosen ? 'bg-gold font-bold text-[#3d2b1c]' : 'enabled:hover:bg-white/15'}`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
