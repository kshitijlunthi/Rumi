/** Checks every quoted line against a local copy of Project Gutenberg eBook 45159: tsx scripts/verify-poems.ts <file> */
import { readFileSync } from 'node:fs';
import { POEMS } from '../src/content/poems';

const flat = (s: string) =>
  s
    .toLowerCase()
    .replace(/\[\d+\]/g, '')
    .replace(/[^\p{L}]+/gu, ' ')
    .trim();
const book = flat(readFileSync(process.argv[2]!, 'utf8'));
let bad = 0;
for (const poem of POEMS) {
  for (const line of poem.lines) {
    if (line === '…' || book.includes(flat(line))) continue;
    bad++;
    console.log(`${poem.id}: ${line}`);
  }
}
console.log(`${POEMS.length} poems checked, ${bad} lines differ`);
process.exitCode = bad ? 1 : 0;
