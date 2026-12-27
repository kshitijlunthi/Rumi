import 'dotenv/config';
import { randomBytes } from 'node:crypto';

const production = process.env.NODE_ENV === 'production';

function secret(name: string): string {
  const value = process.env[name];
  if (value && value.length >= 24 && !value.startsWith('replace-with')) return value;
  if (production) {
    throw new Error(`${name} is missing or too short. Run "npm run secret" and set it in the environment.`);
  }
  console.warn(`[config] ${name} is not set. Using a temporary one until the server restarts.`);
  return randomBytes(32).toString('base64url');
}

export const config = {
  production,
  port: Number(process.env.PORT) || 8787,
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  sessionSecret: secret('SESSION_SECRET'),
  pepper: secret('CODE_PEPPER'),
  recipientDigest: process.env.RECIPIENT_DIGEST?.trim() || null,
  visitMs: 3 * 60 * 60 * 1000,
};