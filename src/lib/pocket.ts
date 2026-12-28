import { chapterText, signLetter } from '../../server/chapterText';
import { letter } from '../../server/private/letter.example.json';
import type { Chapter } from '../state/store';

/** Only in the serverless build, as a file of its own. Uses the public example letter, never a private one. */
export const chapter: Chapter = { ...chapterText, letter: signLetter(letter, 'friend', 'Someone who is glad you exist') };