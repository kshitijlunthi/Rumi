import { motion } from 'framer-motion';
import { type FormEvent, type PointerEvent, useState } from 'react';
import { beginVisit } from '../lib/api';
import { useStore } from '../state/store';
import { DateField, readDate } from './DateField';

export function Entry() {
  const canDraw = useStore((s) => s.canDraw);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [errors, setErrors] = useState<{ name?: string; date?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const iso = readDate(date);
    const found = {
      name: /[\p{L}\p{N}]/u.test(name) ? undefined : 'Enter your name to continue.',
      date: iso ? undefined : date ? 'Enter a real date in the past, as DD/MM/YYYY.' : 'Enter your date of birth.',
    };
    setErrors(found);
    if (found.name || !iso) {
      document.getElementById(found.name ? 'name' : 'dob')?.focus();
      return;
    }
    setBusy(true);
    const failure = await beginVisit(name, iso);
    if (failure === 'invalid') {
      setBusy(false);
      setErrors({ name: 'Check your name and date, then try again.' });
      return;
    }
    // If the server cannot be reached the journey still begins.
    useStore.getState().set({ phase: canDraw ? 'entering' : 'inside' });
  };

  const shine = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--gx', `${((e.clientX - box.left) / box.width) * 100}%`);
    e.currentTarget.style.setProperty('--gy', `${((e.clientY - box.top) / box.height) * 100}%`);
  };

  return (
    <motion.main
      className="scroll-soft fixed inset-0 z-10 grid place-items-center px-4 py-8"
      exit={{ opacity: 0, scale: 1.12, filter: 'blur(22px)', transition: { duration: 1.6, ease: [0.5, 0, 0.7, 1] } }}
    >
      <motion.div
        initial={{ opacity: 0, y: 46, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 1.7, delay: 1.1, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[30rem]"
      >
        <form onSubmit={submit} noValidate onPointerMove={shine} className="glass animate-[bob_9s_ease-in-out_infinite] px-7 py-9 sm:px-12 sm:py-12">
          <h1 className="on-scene text-center font-display text-[clamp(2.2rem,7vw,3.1rem)] leading-tight">Welcome, Soul.</h1>
          <p className="on-scene mx-auto mt-3 max-w-[22rem] text-center font-body text-xl leading-snug text-balance">
            Every beautiful journey begins with knowing who you are.
          </p>

          <label htmlFor="name" className="mt-8 mb-1.5 block font-medium">
            Name
          </label>
          <input
            id="name"
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your name"
            autoComplete="given-name"
            maxLength={80}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'name-error' : undefined}
          />
          {errors.name && (
            <p id="name-error" className="mt-1.5 text-[#ffd9cf]">
              {errors.name}
            </p>
          )}

          <label htmlFor="dob" className="mt-5 mb-1.5 block font-medium">
            Date of birth
          </label>
          <DateField id="dob" value={date} onChange={setDate} invalid={!!errors.date} describedBy={errors.date ? 'dob-error' : undefined} />
          {errors.date && (
            <p id="dob-error" className="mt-1.5 text-[#ffd9cf]">
              {errors.date}
            </p>
          )}

          <button className="invite mt-8 w-full" aria-busy={busy}>
            ENTER THE UNIVERSE
          </button>
          <p className="on-scene mt-4 text-center font-body text-lg italic">A little journey awaits you.</p>
        </form>
      </motion.div>
    </motion.main>
  );
}
