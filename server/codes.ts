import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export { compactDate, normalize } from './normalize';

export function digest(key: string, salt: string, code: string): string {
  return createHmac('sha256', key).update(`${salt}\n${code}`).digest('base64url');
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export interface Visit {
  /** Per-visit salt, so the same person never produces the same digest twice. */
  salt: string;
  digest: string;
  expires: number;
}

export function createVisit(pepper: string, code: string, ttlMs: number): Visit {
  const salt = randomBytes(16).toString('base64url');
  return { salt, digest: digest(pepper, salt, code), expires: Date.now() + ttlMs };
}

export function sealVisit(secret: string, visit: Visit): string {
  const body = Buffer.from(JSON.stringify(visit)).toString('base64url');
  return `${body}.${digest(secret, 'visit', body)}`;
}

export function openVisit(secret: string, token: unknown): Visit | null {
  if (typeof token !== 'string') return null;
  const [body, signature] = token.split('.');
  if (!body || !signature || !safeEqual(signature, digest(secret, 'visit', body))) return null;
  try {
    const visit = JSON.parse(Buffer.from(body, 'base64url').toString()) as Visit;
    return visit.expires > Date.now() ? visit : null;
  } catch {
    return null;
  }
}