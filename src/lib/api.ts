import type { Chapter } from '../state/store';
import { HAS_SERVER } from './host';
import { dropPass, givePass, hasPass, unfoldHere } from './serverless';

export type Failure = 'invalid' | 'wrong' | 'no_visit' | 'too_many' | 'offline';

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
  if (!HAS_SERVER) return hasPass();
  try {
    const res = await call('/visit');
    return !!res?.ok && ((await res.json()) as { active: boolean }).active;
  } catch {
    return false;
  }
}

/** `dob` is YYYY-MM-DD. Neither value is kept in the browser. */
export async function beginVisit(name: string, dob: string): Promise<Failure | null> {
  if (!HAS_SERVER) return givePass(name, dob);
  const res = await call('/visit', { name, dob });
  if (res?.status === 204) return null;
  if (res?.status === 400) return 'invalid';
  if (res?.status === 429) return 'too_many';
  return 'offline';
}

/** Forgets the visitor. False when the server could not be reached. */
export async function endVisit(): Promise<boolean> {
  if (!HAS_SERVER) {
    dropPass();
    return true;
  }
  return (await call('/visit', undefined, 'DELETE'))?.status === 204;
}

export async function unfold(code: string): Promise<{ chapter: Chapter } | { failure: Failure }> {
  if (!HAS_SERVER) return unfoldHere(code);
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
