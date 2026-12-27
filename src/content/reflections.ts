import { CATEGORIES, POEMS, type Passage } from './poems';

/* The short texts in this file were written for this site. None of them is a quotation. */

export const REFLECTION_THEMES = [
  'Self-discovery',
  'Love',
  'Patience',
  'Healing',
  'Gratitude',
  'Inner peace',
  'Transformation',
] as const;
export type ReflectionTheme = (typeof REFLECTION_THEMES)[number];

const make = (prefix: string, source: Record<string, string[]>): Passage[] =>
  Object.entries(source).flatMap(([theme, texts]) =>
    texts.map((text, i) => ({
      id: `${prefix}-${theme.toLowerCase().replace(/\W+/g, '-')}-${i}`,
      kind: 'original' as const,
      theme,
      lines: text.split('\n'),
    })),
  );

export const REFLECTIONS = make('r', {
  'Self-discovery': [
    'You have been knocking on doors in every city.\nTonight, try the one behind your own ribs.',
    'The person you were looking for\nhas been carrying your lamp the whole way.',
    'A seed does not ask what it will become.\nIt only keeps faith with the dark.',
    'Ask your question again, more quietly.\nThe answer has been shy of the noise.',
    'You are not lost.\nYou are further along the path than your map is.',
  ],
  Love: [
    'Love did not arrive.\nIt was the ground, and one day you noticed you were standing.',
    'Hold what you love the way water holds the moon:\ncompletely, and without closing your hand.',
    'Two candles lean together\nand no one can say whose light is on the wall.',
    'Say the kind thing while the tea is still warm.',
    'To love someone is to learn the name\nof a flower that grows nowhere else.',
  ],
  Patience: [
    'The rose is not late.\nIt is busy with something you cannot see.',
    'Rivers do not argue with the mountain.\nThey have all the time in the world, and they win.',
    'Wait the way a field waits:\nwith its whole body open to the rain.',
    'Nothing is happening, you say.\nSo said the snow, above the crocus.',
    'Let the knot rest a while.\nSome threads loosen when nobody is pulling.',
  ],
  Healing: [
    'The crack in the jar is where the garden got its water\nall the way home.',
    'You do not have to be finished to be whole.\nThe moon has never apologised for a crescent.',
    'Put the heavy thing down for one breath.\nIt will tell you whether it still needs carrying.',
    'The wound is learning a new word.\nBe patient with its pronunciation.',
    'Even the reed was cut before it could sing.',
  ],
  Gratitude: [
    'Someone planted the tree you are resting under\nand never learned your name.',
    'Count slowly:\none breath, one window, one sky, and already you are rich.',
    'Bread, light, a voice in the next room.\nThe feast began without an announcement.',
    'Thank the road for its stones as well.\nThey taught your feet to listen.',
    'Morning comes to the door again with both hands full.',
  ],
  'Inner peace': [
    'Under the waves, the sea is not in a hurry.\nYou go down that far too.',
    'Let the thought pass like a bird over a lake.\nThe lake keeps nothing, and misses nothing.',
    'Silence is not empty.\nIt is a room where everything has finally sat down.',
    'You cannot smooth water with your palm.\nTake the hand away.',
    'Be the garden, and let the weather be the weather.',
  ],
  Transformation: [
    'The caterpillar called it an ending.\nThe air had been saving it a place.',
    'Burn a little.\nEven gold had to be told what it was by the fire.',
    'What you call falling apart,\nthe seed calls spring.',
    'Turn, and turn again.\nThe centre is the only thing that does not have to move.',
    'You will not come back from this the same.\nThat is the good news.',
  ],
});

export const THOUGHTS = make('t', {
  Love: [
    'Every star is a letter\nthe night could not keep to itself.',
    'Love is the only fire\nthat leaves the house larger than it found it.',
    'I searched for a word for you\nand came back with my hands full of light.',
  ],
  Life: [
    'A day is a small boat.\nSet something lovely in it before you push it out.',
    'You were not given a road.\nYou were given feet, and a horizon that keeps its promises.',
    'The leaf lets go, and for a moment it flies.',
  ],
  Soul: [
    'There is a room in you\nthat has never once been dark.',
    'The soul is a bird that remembers the sky\neven while it is learning the cage.',
    'What looks out through your eyes\nis older than your name.',
  ],
  Healing: [
    'Let the night hold what you cannot.\nIt has carried heavier things, and still made stars.',
    'The scar is a door that closed gently.',
    'Rain falls on the broken roof and on the garden.\nOnly one of them calls it ruin.',
  ],
  Longing: [
    'Longing is a homesickness\nfor a place that is also looking for you.',
    'The flute is hollow,\nand that is how the breath gets through.',
    'Leave the lamp in the window.\nSome guests travel by starlight.',
  ],
  Friendship: [
    'A friend is someone in whose silence\nyou can hear yourself think kindly.',
    'We walked together a little way,\nand the way has been longer and lighter ever since.',
    'Sit beside me. We need not say anything.\nTwo trees make a shade that one cannot.',
  ],
  Wisdom: [
    'The cup that boasts of the ocean is still thirsty.',
    'Clever people collected the answers.\nThe wise one kept the question, and it bloomed.',
    'Look at the moon, not at the finger.\nThen look at who is looking.',
  ],
});

export const DERVISH_THOUGHTS = make('d', {
  Love: [
    'He turns around the heart\nthe way planets turn around the sun:\nnot because he must, but because he has seen it.',
    'One hand is open to the sky, and one is open to the earth.\nLove passes through, and keeps nothing for itself.',
  ],
  'The soul': [
    'Let the robe fly.\nWhat you are does not blow away.',
    'The body draws the circle.\nThe soul is the point it never leaves.',
  ],
  Unity: [
    'Turn quickly enough and the many candles\nbecome a single ring of light.\nThey always were.',
    'The dancer, the floor, the flute, the breath:\nask which one is dancing.',
  ],
  'Self-discovery': [
    'He lost his name somewhere in the third turn.\nBy the fourth, he had stopped looking for it.',
    'Do not follow the hem of the robe. It is everywhere.\nFollow the stillness it is written around.',
  ],
});

/** What the garden flowers say. */
export const GARDEN_PASSAGES: Passage[] = [...REFLECTIONS, ...THOUGHTS, ...POEMS];

/** One star cluster per theme, mixing translations with original thoughts. */
export const CLUSTERS = CATEGORIES.map((theme) => ({
  theme,
  passages: [...POEMS, ...THOUGHTS].filter((p) => p.theme === theme),
}));

export const EVERY_PASSAGE = new Map<string, Passage>(
  [...POEMS, ...REFLECTIONS, ...THOUGHTS, ...DERVISH_THOUGHTS].map((p) => [p.id, p]),
);
