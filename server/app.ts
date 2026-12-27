import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { chapter } from './chapter';
import { compactDate, createVisit, digest, normalize, openVisit, safeEqual, sealVisit } from './codes';
import { config } from './config';

const COOKIE = 'visit';
const dist = fileURLToPath(new URL('../dist', import.meta.url));

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", 'data:', 'blob:'],
        upgradeInsecureRequests: null,
      },
    },
  }),
);

const api = express.Router();
api.use(express.json({ limit: '2kb' }));
api.use(cookieParser());
api.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const enterLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'too_many' },
});

/** Only wrong answers count towards this limit. */
const attemptLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 8,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'too_many' },
});

api.get('/visit', (req, res) => {
  res.json({ active: openVisit(config.sessionSecret, req.cookies?.[COOKIE]) !== null });
});

api.post('/visit', enterLimit, (req, res) => {
  const { name, dob } = (req.body ?? {}) as Record<string, unknown>;
  const cleanName = typeof name === 'string' && name.length <= 80 ? normalize(name) : '';
  const cleanDate = typeof dob === 'string' ? compactDate(dob) : null;
  if (!cleanName || !cleanDate) {
    res.status(400).json({ error: 'invalid' });
    return;
  }
  // Only the keyed digest leaves this function. The name and date are never stored or logged.
  const visit = createVisit(config.pepper, cleanName + cleanDate, config.visitMs);
  res.cookie(COOKIE, sealVisit(config.sessionSecret, visit), {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.production,
    maxAge: config.visitMs,
    path: '/api',
  });
  res.status(204).end();
});

api.delete('/visit', (_req, res) => {
  res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'strict', secure: config.production, path: '/api' });
  res.status(204).end();
});

api.post('/unfold', attemptLimit, (req, res) => {
  const visit = openVisit(config.sessionSecret, req.cookies?.[COOKIE]);
  if (!visit) {
    res.status(401).json({ error: 'no_visit' });
    return;
  }
  const raw = (req.body as Record<string, unknown> | undefined)?.code;
  const code = typeof raw === 'string' && raw.length <= 120 ? normalize(raw) : '';
  const matchesVisit = safeEqual(digest(config.pepper, visit.salt, code), visit.digest);
  const matchesRecipient =
    !config.recipientDigest || safeEqual(digest(config.pepper, 'recipient', code), config.recipientDigest);
  if (!code || !matchesVisit || !matchesRecipient) {
    res.status(403).json({ error: 'wrong' });
    return;
  }
  res.json(chapter);
});

api.use((_req, res) => {
  res.status(404).json({ error: 'not_found' });
});
app.use('/api', api);

if (existsSync(dist)) {
  app.use(compression());
  app.use('/assets', express.static(`${dist}/assets`, { immutable: true, maxAge: '1y', fallthrough: false }));
  app.use(express.static(dist, { maxAge: 0 }));
  app.use((_req, res) => {
    res.sendFile('index.html', { root: dist });
  });
}

// Log only the type of failure: a parse error message can quote the request body.
app.use((error: { status?: number; name?: string }, _req: Request, res: Response, _next: NextFunction) => {
  const status = error.status && error.status < 500 ? error.status : 500;
  if (status === 500) console.error('[server]', error.name ?? 'Error');
  res.status(status).json({ error: status === 500 ? 'server' : 'bad_request' });
});