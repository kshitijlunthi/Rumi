import type { Chapter } from '../state/store';
import { HAS_SERVER } from './host';

export type Failure = 'invalid' | 'wrong' | 'no_visit' | 'too_many' | 'offline';

// Without a server, this tab remembers only that someone has come in. No name, no date.
const INSIDE = 'rumi.inside';
function inside(set?: boolean): boolean {
  try {
    if (set === true) sessionStorage.setItem(INSIDE, '1');
    if (set === false) sessionStorage.removeItem(INSIDE);
    return sessionStorage.getItem(INSIDE) === '1';
  } catch {
    return false;
  }
}

async function call(path: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<Response | null> {
  try {
    return await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return null;
  }
}

export async function hasVisit(): Promise<boolean> {
  if (!HAS_SERVER) return inside();
  try {
    const res = await call('/visit');
    return !!res?.ok && ((await res.json()) as { active: boolean }).active;
  } catch {
    return false;
  }
}

/** `dob` is YYYY-MM-DD. Neither value is kept in the browser. */
export async function beginVisit(name: string, dob: string): Promise<Failure | null> {
  if (!HAS_SERVER) {
    inside(true);
    return null;
  }
  const res = await call('/visit', { name, dob });
  if (res?.status === 204) return null;
  if (res?.status === 400) return 'invalid';
  if (res?.status === 429) return 'too_many';
  return 'offline';
}

/** Forgets the visitor. False when the server could not be reached. */
export async function endVisit(): Promise<boolean> {
  if (!HAS_SERVER) {
    inside(false);
    return true;
  }
  return (await call('/visit', undefined, 'DELETE'))?.status === 204;
}

export async function unfold(code: string): Promise<{ chapter: Chapter } | { failure: Failure }> {
  const res = await call('/unfold', { code });
  try {
    if (res?.ok) return { chapter: (await res.json()) as Chapter };
  } catch {
    return { failure: 'offline' };
  }
  if (res?.status === 401) return { failure: 'no_visit' };
  if (res?.status === 403) return { failure: 'wrong' };
  if (res?.status === 429) return { failure: 'too_many' };
  return { failure: 'offline' };
}
