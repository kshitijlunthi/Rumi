/* Letters written for this site. */
export interface SoulLetter {
  id: string;
  title: string;
  paragraphs: string[];
}

export const SOUL_LETTERS: SoulLetter[] = [
  {
    id: 'lost',
    title: 'When you feel lost',
    paragraphs: [
      'Dear traveller,',
      'Being lost is what it feels like when the old map ends and the land does not. Nothing has gone wrong. You have simply walked past the part that someone else drew for you.',
      'So stop for a moment. Notice what is still here: your breath, the ground, whatever small light you can see from where you stand. You do not need the whole road tonight. A lantern only ever shows the next few steps, and people have crossed deserts that way.',
      'Take one step that feels honest. Then rest. Then take another. One day you will tell someone about this stretch of the road, and you will be surprised by how fondly you speak of it.',
      'Yours, from a little further on',
    ],
  },
  {
    id: 'courage',
    title: 'When you need courage',
    paragraphs: [
      'Dear brave one,',
      'You think courage belongs to people who are not afraid. It never has. It belongs to people whose hands shake while they open the door.',
      'Look back for a minute. Every version of you that made it here was frightened of something you no longer remember. They went anyway, and they carried you with them.',
      'Do not wait to feel ready. The seed is not ready for the light, and it breaks the soil all the same. Begin badly if you must. Begin quietly. But begin, because something on the other side has already started walking towards you.',
      'With both hands at your back',
    ],
  },
  {
    id: 'love',
    title: 'When you need love',
    paragraphs: [
      'Dear heart,',
      'Tonight you are the one who needs what you are usually so quick to give. That is allowed. Even the well has to be filled by rain.',
      'You are not difficult to love. You may have stood in some cold rooms and decided that the cold was yours. It was only the room.',
      'Somebody still smiles when they think of a thing you once said. Somebody was made braver by you, and never found the moment to tell you. Until they do, let this page say it for them: the world is warmer where you are standing.',
      'Yours, always',
    ],
  },
  {
    id: 'difficult',
    title: 'When life becomes difficult',
    paragraphs: [
      'Dear tired friend,',
      'I will not tell you that everything happens for a reason. Some things are just heavy, and you have been carrying them for a long time.',
      'But you do not have to carry the whole of it at once. Today has only asked for today. Drink some water. Open a window. Let one thing be left undone, and let one person know how you are.',
      'Winter has never yet been the end of the garden. Under all that quiet, something with your name on it is gathering its strength. You need not hurry it. You only need to stay.',
      'Sitting beside you',
    ],
  },
  {
    id: 'peace',
    title: 'When you need peace',
    paragraphs: [
      'Dear restless one,',
      'Put the day down. It will still be there tomorrow, and it will look smaller in the morning.',
      'Listen to the furthest sound you can hear. Now the nearest. Now the breath underneath them both. That is the place. You have never been more than one breath away from it.',
      'Peace is not a life with nothing in it. It is the deep water below the waves, and it has been holding you up this whole time. For the next few minutes nobody needs you to be anything. Float.',
      'Softly',
    ],
  },
  {
    id: 'let-go',
    title: 'When you need to let go',
    paragraphs: [
      'Dear open hand,',
      'You held it well. I want to say that first. Letting go does not mean that it did not matter, or that you did not love it enough.',
      'But look at the tree in autumn. It does not chase its leaves. It trusts that what was real has already gone into the wood, one more ring, quietly, around the heart.',
      'What was yours has changed you, and you may keep that part. The rest was always partly the wind’s. Open your fingers slowly. See how much room there is in an empty hand, and how the light gets into it.',
      'With love, and without hurry',
    ],
  },
];
