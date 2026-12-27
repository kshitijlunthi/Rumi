/** Small seeded generator (mulberry32), so every visit finds the same landscape. */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, {
    range: (lo: number, hi: number) => lo + (hi - lo) * next(),
    pick: <T,>(list: readonly T[]) => list[Math.floor(next() * list.length)]!,
  });
}

/** Random choice that avoids repeating the current item. */
export function pickOther<T extends { id: string }>(list: readonly T[], currentId?: string): T {
  const rest = list.filter((x) => x.id !== currentId);
  const from = rest.length ? rest : list;
  return from[Math.floor(Math.random() * from.length)]!;
}
