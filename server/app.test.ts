import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';

// Made-up people only.
process.env.SESSION_SECRET = 'test-session-secret-test-session-secret';
process.env.CODE_PEPPER = 'test-pepper-test-pepper-test-pepper-test';
process.env.RECIPIENT_DIGEST = '';
const { app } = await import('./app');
const { compactDate, normalize } = await import('./codes');

let base = '';
const server = app.listen(0);
before(() => {
  base = `http://localhost:${(server.address() as AddressInfo).port}/api`;
});
after(() => server.close());

const post = (path: string, body: unknown, cookie = '') =>
  fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify(body),
  });
const enter = async (name: string, dob: string) =>
  (await post('/visit', { name, dob })).headers.get('set-cookie')!.split(';')[0]!;

test('names are normalised', () => {
  assert.equal(normalize(" Zoë O'Hara-Li "), 'zoeoharali');
});

test('dates must be real and in the past', () => {
  assert.equal(compactDate('1998-05-14'), '19980514');
  for (const bad of ['1998-02-30', '2999-01-01', '14/05/1998', '1700-01-01']) assert.equal(compactDate(bad), null);
});

test('entry rejects empty and invalid input', async () => {
  assert.equal((await post('/visit', { name: '', dob: '1998-05-14' })).status, 400);
  assert.equal((await post('/visit', { name: 'Alex', dob: '1998-02-31' })).status, 400);
  assert.equal((await post('/visit', { name: { a: 1 }, dob: 5 })).status, 400);
});

test('the cookie is http-only and holds no personal details', async () => {
  const res = await post('/visit', { name: 'Alex', dob: '1998-05-14' });
  const cookie = res.headers.get('set-cookie')!;
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  const body = Buffer.from(cookie.split('=')[1]!.split('.')[0]!, 'base64url').toString();
  assert.doesNotMatch(body, /alex|1998/i);
});

test('the right code opens the chapter, in any case or spacing', async () => {
  const cookie = await enter('Alex', '1998-05-14');
  for (const code of ['alex19980514', ' Alex 1998-05-14 ']) {
    const res = await post('/unfold', { code }, cookie);
    assert.equal(res.status, 200);
    assert.ok(((await res.json()) as { letter: string[] }).letter.length > 3);
  }
});

test('logging out clears the visit', async () => {
  const res = await fetch(`${base}/visit`, { method: 'DELETE' });
  assert.equal(res.status, 204);
  assert.match(res.headers.get('set-cookie')!, /^visit=;.*Path=\/api;.*1970/);
});

test('a missing or altered visit is refused, and wrong codes are rate limited', async () => {
  assert.equal((await post('/unfold', { code: 'alex19980514' })).status, 401);
  const cookie = await enter('Alex', '1998-05-14');
  assert.equal((await post('/unfold', { code: 'alex19980514' }, `${cookie}x`)).status, 401);
  const statuses: number[] = [];
  for (let i = 0; i < 8; i++) statuses.push((await post('/unfold', { code: `alex1998051${i % 4}` }, cookie)).status);
  assert.equal(statuses[0], 403);
  assert.equal(statuses.at(-1), 429);
});