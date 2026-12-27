import { readFileSync } from 'node:fs';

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
  return lines.map((l) => l.replaceAll('{recipient}', recipient).replaceAll('{sender}', sender));
}

const letter = loadLetter();

export const chapter = {
  chest: { line: 'Some treasures are not found. They are discovered.', button: 'OPEN YOUR DISCOVERY' },
  reveal: {
    title: 'HAPPY BIRTHDAY!',
    subtitle: 'To a beautiful soul in this endless universe...',
    paragraphs: [
      'May your journey always be filled with wonder, your heart with peace, and your soul with the courage to keep discovering the beauty of this universe.',
      'May you always find poetry in ordinary moments and magic in unexpected places.',
      'May life surprise you with beautiful chapters, meaningful connections, and countless reasons to smile.',
      'Some souls make this world a little more beautiful simply by being in it. Yours is one of them.',
    ],
  },
  envelope: 'One last thing... a letter for you.',
  letter,
};