/** Prints RECIPIENT_DIGEST for .env. Asks in the terminal so nothing lands in shell history or on disk. */
import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import { compactDate, digest, normalize } from '../server/codes';

const pepper = process.env.CODE_PEPPER;
if (!pepper || pepper.startsWith('replace-with')) {
  console.error('Set CODE_PEPPER in .env first. Create one with: npm run secret');
  process.exit(1);
}
const rl = createInterface({ input: process.stdin, output: process.stdout });
const name = normalize(await rl.question('Name, as they will type it: '));
const [d, m, y] = (await rl.question('Date of birth (DD/MM/YYYY): ')).trim().split('/');
rl.close();
const date = compactDate(`${y}-${m?.padStart(2, '0')}-${d?.padStart(2, '0')}`);
if (!name || !date) {
  console.error('That name or date could not be read.');
  process.exit(1);
}
console.log(`\nRECIPIENT_DIGEST=${digest(pepper, 'recipient', name + date)}`);