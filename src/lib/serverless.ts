import { compactDate, normalize } from '../../server/normalize';
import type { Chapter } from '../state/store';
import type { Failure } from './api';

/*
 * Stands in for the server on hosts that can only show files, such as GitHub Pages.
 * The visitor's name and date become a salted digest that lives in this tab. The hidden
 * chapter is downloaded only after a matching code, but it is a public file: anyone who
 * goes looking for it can find it. Use the real server when that matters.
 */
const KEY = 'rumi.inside';

interface Pass {
  salt: string;
  digest: string;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

async function digest(salt: string, code: string): Promise<string> {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', text.encode(code), 'PBKDF2', false, ['deriveBits']);
  // Deliberately slow, so the digest is hard to turn back into a name and date.
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: 210_000 }, key, 256)));
}

let memory: Pass | null = null;
function read(): Pass | null {
  if (memory) return memory;
  try {
    const p = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Pass | null;
    return p?.salt && p.digest ? (memory = p) : null;
  } catch {
    return null;
  }
}

export const hasPass = () => read() !== null;

export async function givePass(name: string, dob: string): Promise<Failure | null> {
  const [who, when] = [normalize(name), compactDate(dob)];
  if (!who || !when) return 'invalid';
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  memory = { salt, digest: await digest(salt, who + when) };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    /* Private browsing: the visit lasts until the page is closed. */
  }
  return null;
}

export function dropPass() {
  memory = null;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* Nothing was stored. */
  }
}

export async function unfoldHere(code: string): Promise<{ chapter: Chapter } | { failure: Failure }> {
  const pass = read();
  if (!pass) return { failure: 'no_visit' };
  if ((await digest(pass.salt, normalize(code))) !== pass.digest) return { failure: 'wrong' };
  try {
    return { chapter: (await import('./pocket')).chapter };
  } catch {
    return { failure: 'offline' };
  }
}