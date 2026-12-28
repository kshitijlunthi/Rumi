import { readFileSync } from 'node:fs';
import { chapterText, signLetter } from './chapterText';

/**
 * Everything the hidden chapter says. It lives on the server and is only sent
 * after a correct code, so the words never appear in the browser bundle.
 */
interface LetterFile {
  recipientName?: string;
  senderName?: string;
  letter?: string[];
}

function readJson(name: string): LetterFile | null {
  try {
    return JSON.parse(readFileSync(new URL(`./private/${name}`, import.meta.url), 'utf8')) as LetterFile;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new Error(`server/private/${name} is not valid JSON.`);
  }
}

function loadLetter(): string[] {
  const env = process.env.LETTER_JSON?.trim();
  const own = env ? (JSON.parse(env) as LetterFile) : readJson('letter.json');
  const fallback = readJson('letter.example.json');
  const recipient = own?.recipientName || process.env.RECIPIENT_NAME || 'friend';
  const sender = own?.senderName || process.env.SENDER_NAME || 'Someone who is glad you exist';
  const lines = own?.letter ?? fallback?.letter ?? [];
  return signLetter(lines, recipient, sender);
}

const letter = loadLetter();

export const chapter = { ...chapterText, letter };
