/** Lowercase, strip accents, spaces and punctuation: "Zoë O'Hara" -> "zoeohara". */
export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/** Accepts YYYY-MM-DD, returns YYYYMMDD, or null when it is not a real past date. */
export function compactDate(iso: string, now = new Date()): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  const real = date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
  // One day of slack so nobody is refused because of their time zone.
  if (!real || y < 1900 || date.getTime() > now.getTime() + 86_400_000) return null;
  return `${m[1]}${m[2]}${m[3]}`;
}
