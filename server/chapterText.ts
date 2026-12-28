/** The hidden chapter's fixed words. The letter is added by whoever sends it. */
export const chapterText = {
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
};
export const signLetter = (lines: string[], recipient: string, sender: string) =>
  lines.map((l) => l.replaceAll('{recipient}', recipient).replaceAll('{sender}', sender));
