export const CATEGORIES = ['Love', 'Life', 'Soul', 'Healing', 'Longing', 'Friendship', 'Wisdom'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Passage {
  id: string;
  /** `rumi`: a published translation. `original`: written for this site, inspired by Rumi. */
  kind: 'rumi' | 'original';
  theme: string;
  title?: string;
  lines: string[];
  source?: string;
  /** Opening couplet in Persian, as given on ganjoor.net. */
  persian?: string[];
}

/*
 * Verbatim excerpts from F. Hadland Davis, "The Persian Mystics: Jalalu'd-din Rumi"
 * (John Murray, 1907), Project Gutenberg eBook 45159. Its preface credits each translator.
 * An ellipsis line marks lines left out, here or in the book.
 * scripts/verify-poems.ts checks every line against the source text.
 */
const N = 'Divan-i Shams, translated by R. A. Nicholson';
const W = 'Masnavi, translated by E. H. Whinfield';
const H = 'Divan, after the version by William Hastie';

type Row = [id: string, theme: Category, title: string, source: string, text: string, persian?: string];

const rows: Row[] = [
  ['silence-of-love', 'Love', 'The silence of love', W, `Love is the astrolabe of God's mysteries.
A lover may hanker after this love or that love,
But at the last he is drawn to the King of Love.
However much we describe and explain Love,
When we fall in love we are ashamed of our words.
Explanation by the tongue makes most things clear,
But Love unexplained is better.`, `علت عاشق ز علت‌ها جداست
عشق اصطرلاب اسرار خداست`],
  ['this-is-love', 'Love', 'This is love', N, `This is Love: to fly heavenward,
To rend, every instant, a hundred veils.
The first moment, to renounce Life:
The last step, to feel without feet.
To regard this world as invisible,
Not to see what appears to one's self.`, `عشق است بر آسمان پریدن
صد پرده به هر نفس دریدن`],
  ['music-of-love', 'Love', 'The music of love', W, `Hail to thee, then, O Love, sweet madness!
Thou who healest all our infirmities!
Who art the Physician of our pride and self conceit!
Who art our Plato and our Galen!
Love exalts our earthly bodies to heaven,
And makes the very hills to dance with joy!
…
Did my Beloved only touch me with His lips,
I too, like a flute, would burst out into melody.`, `شاد باش ای عشق خوش سودای ما
ای طبیب جمله علت‌های ما`],
  ['own-light', 'Love', 'Love casts its own light', W, `When love of God kindles a flame in the inward man,
He burns, and is freed from effects.
He has no need of signs to assure him of Love,
For Love casts its own Light up to heaven.`],
  ['voice-of-love', 'Love', 'The voice of love', N, `Every moment the voice of Love is coming from left and right.
We are bound for heaven: who has a mind to sight-seeing?
We have been in heaven, we have been friends of the angels;
Thither, Sire, let us return, for that is our country.`, `هر نفس آواز عشق می‌رسد از چپ و راست
ما به فلک می‌رویم عزم تماشا که راست`],
  ['religion-of-love', 'Love', 'The religion of love', W, `The sect of lovers is distinct from all others,
Lovers have a religion and a faith of their own.
Though the ruby has no stamp, what matters it?
Love is fearless in the midst of the sea of fear.`],

  ['world-everlasting', 'Life', 'The day of resurrection', N, `On every side is clamour and tumult, in every street are candles and torches,
For to-night the teeming world gives birth to the World Everlasting.
Thou wert dust and art spirit, thou wert ignorant and art wise.
He who has led thee thus far will lead thee further also.`],
  ['water-of-life', 'Life', 'The water of eternal life', N, `Conceive the Soul as a fountain, and these created things as rivers:
While the Fountain flows, the rivers run from it.
Put grief out of your head and keep quaffing this River-water;
Do not think of the Water failing, for this Water is without end.`],
  ['the-journey', 'Life', 'The journey to the beloved', N, `O lovers, O lovers, it is time to abandon the world:
The drum of departure reaches my spiritual ear from heaven.
Behold, the driver has risen and made ready his files of camels,
And begged us to acquit him of blame: why, O travellers, are you asleep?`, `ای عاشقان ای عاشقان هنگام کوچ است از جهان
در گوش جانم می‌رسد طبل رحیل از آسمان`],
  ['winter-weaving', 'Life', 'I saw the winter weaving', H, `I saw the winter weaving from flakes a robe of Death;
And the spring found earth in mourning, all naked, lone, and bare.
I heard Time's loom a-whirring that wove the Sun's dim Veil;
I saw a worm a-weaving in Life-threads its own lair.
I saw the Great was Smallest, and saw the Smallest Great;
For God had set His likeness on all the things that were.`],
  ['life-in-death', 'Life', 'Life in death', N, `After beholding descent, consider resurrection;
Why should setting be injurious to the sun and moon?
To thee it seems a setting, but 'tis a rising;
Tho' the vault seems a prison, 'tis the release of the soul.`, `به روز مرگ چو تابوت من روان باشد
گمان مبر که مرا درد این جهان باشد`],

  ['own-heart', 'Soul', 'The finding of the beloved', N, `I went to the mountains of Herāt and Candahār;
I looked; He was not in that hill-and-dale.
…
I gazed into my own heart;
There I saw Him; He was nowhere else.`],
  ['sea-of-soul', 'Soul', 'The sea of love', N, `Mankind, like waterfowl, are sprung from the sea, the Sea of Soul;
Risen from that Sea, why should the bird make here his home?
Nay, we are pearls in that Sea, therein we all abide;
Else, why does wave follow wave from the Sea of Soul?`],
  ['moon-soul', 'Soul', 'The moon-soul and the sea', N, `At morning-tide a moon appeared in the sky,
And descended from the sky and gazed on me.
Like a falcon which snatches a bird at the time of hunting,
That moon snatched me up and coursed over the sky.
When I looked at myself, I saw myself no more,
Because in that moon my body became by grace even as soul.`],
  ['white-nights', 'Soul', 'White nights', W, `Every night Thou freest our spirits from the body
And its snare, making them pure as rased tablets.
Every night spirits are released from this cage,
And set free, neither lording it nor lorded over.`],
  ['believers-heart', 'Soul', 'The believer’s heart', W, `"I am not contained in aught above or below,
I am not contained in earth or sky, or even
In highest heaven. Know this for a surety, O beloved!
Yet am I contained in the believer's heart!
If ye seek Me, search in such hearts!"`],

  ['pain-is-a-treasure', 'Healing', 'Pain is a treasure', W, `Pain is a treasure, for it contains mercies;
The kernel is soft when the rind is scraped off.
O brother, the place of darkness and cold
Is the fountain of Life and the cup of ecstasy.
…
The spring seasons are hidden in the autumns,
And the autumns are charged with springs.`],
  ['sorrow-to-joy', 'Healing', 'Sorrow turned to joy', W, `"He who extracts the rose from the thorn
Can also turn this winter into spring.
He who exalts the heads of the cypresses
Is able also out of sadness to bring joy."`],
  ['optimistic-rose', 'Healing', 'The optimistic rose', W, `Let others grow pale from fear of ill fortune,
Do thou smile like the rose at loss and gain;
For the rose, though its petals be torn asunder,
Still smiles on, and it is never cast down.`],
  ['kingly-soul', 'Healing', 'The kingly soul', W, `Has destroyed its house to find the Hidden Treasure,
And with that Treasure has rebuilt it in fairer sort;
Has dammed up the stream and cleansed the channel,
And then turned a fresh stream into the channel.`],
  ['face-of-thy-soul', 'Healing', 'The face of thy soul', W, `Knowest thou not the beauty of thine own face?
Quit this temper that leads thee to war with thyself!
It is the claws of thine own foolish thoughts
That in spite wound the face of thy quiet soul.`],

  ['cry-to-beloved', 'Longing', 'A cry to the beloved', N, `Yestereve I delivered to a star tidings for thee:
"Present," I said, "my service to that moon-like form."
I bowed, I said: "Bear that service to the sun
Who maketh hard rocks gold by his burning."
…
The heart's home, first to last, is Thy City of Union:
How long wilt Thou keep in exile this heart forlorn?`],
  ['lovers-cry', 'Longing', 'The lover’s cry', W, `"My back is broken by the conflict of my thoughts;
O Beloved One, come and stroke my head in mercy!
The palm of Thy hand on my head gives me rest,
Thy hand is a sign of Thy bounteous providence."`],
  ['cherish-the-soul', 'Longing', 'I will cherish the soul', N, `Lo! I will cherish the soul, because it has a perfume of Thee.
Every drop of blood which proceeds from me is saying to Thy dust:
"I am one colour with Thy love, I am a partner of Thy affection."
In the house of water and clay this heart is desolate without Thee;
O Beloved, enter the house, or I will leave it.`],
  ['loves-desire', 'Longing', 'Love’s desire', N, `Show Thy face, for I desire the orchard and the rose-garden;
Ope Thy lips, for I desire sugar in plenty.
O sun, show forth Thy face from the veil of cloud,
For I desire that radiant glowing countenance.`],
  ['souls-love-moved', 'Longing', 'The souls love-moved', H, `The souls love-moved are circling on,
Like streams to their great Ocean King.
Thou art the Sun of all men's thoughts;
Thy kisses are the flowers of spring.
The dawn is pale from yearning Love;
The moon in tears is sorrowing.`],

  ['thou-and-i', 'Friendship', 'Thou and I', N, `Happy the moment when we are seated in the Palace, thou and I,
With two forms and with two figures but with one soul, thou and I.
The colours of the grove and the voice of the birds will bestow immortality
At the time when we come into the garden, thou and I.
The stars of heaven will come to gaze upon us;
We shall show them the moon itself, thou and I.`, `خنک آن دم که نشینیم در ایوان من و تو
به دو نقش و به دو صورت به یکی جان من و تو`],
  ['divine-friend', 'Friendship', 'The divine friend', N, `I am as reason and intellect within thy bosom
At the time of joy and gladness, at the time of sorrow and distress.`],
  ['seeks-another', 'Friendship', 'Whoso seeks another', W, `The sum is this: that whoso seeks another,
The soul of that other who is sought inclines to him.`],
  ['also-seeking', 'Friendship', 'The love of the beloved', W, `No lover ever seeks union with his beloved,
But his beloved is also seeking union with him.
…
When in this heart the lightning spark of love arises,
Be sure this Love is reciprocated in that heart.`, `هیچ عاشق خود نباشد وصل‌جو
که نه معشوقش بود جویای او`],
  ['where-love-is', 'Friendship', 'Where love is', W, `He made answer, "The city wherein my love dwells,
In whatever nook my queen alights;
Though it be as the eye of a needle, 'tis a wide plain;"`],

  ['water-of-waters', 'Wisdom', 'Behold the water of waters', W, `The sea itself is one thing, the foam another;
Neglect the foam, and regard the sea with your eyes.
Waves of foam rise from the sea night and day.
You look at the foam ripples and not at the mighty sea.
We, like boats, are tossed hither and thither,
We are blind though we are on the bright ocean.`],
  ['hidden-from-us', 'Wisdom', 'Thou art hidden from us', W, `Thou art like the wind, and we like the dust;
The wind is unseen, but the dust is seen by all.
Thou art the Spring, and we the sweet green garden;
Spring is not seen, though its gifts are seen.`],
  ['be-silent', 'Wisdom', 'Be silent', N, `Be silent that the Lord who gave thee language may speak,
For as He fashioned a door and lock, He has also made a key.`],
  ['flame-of-love', 'Wisdom', 'The flame of love', W, `How long wilt thou dwell on words and superficialities?
A burning heart is what I want; consort with burning!
Kindle in thy heart the flame of Love,
And burn up utterly thoughts and fine expressions.`],
  ['own-defects', 'Wisdom', 'The way to perfection', W, `Whoso recognises and confesses his own defects
Is hastening in the way that leads to Perfection!`],
  ['camels-leg', 'Wisdom', 'Exert yourselves', W, `"'Trust in God, yet tie the camel's leg.'
Hear the adage, 'The worker is the friend of God;'
Through trust in Providence neglect not to use means."`],
];

export const POEMS: Passage[] = rows.map(([id, theme, title, source, text, persian]) => ({
  id,
  kind: 'rumi',
  theme,
  title,
  source,
  lines: text.split('\n'),
  persian: persian?.split('\n'),
}));

export function searchPoems(query: string, category: Category | null): Passage[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return POEMS.filter((p) => {
    if (category && p.theme !== category) return false;
    const text = [p.title, p.theme, p.source, ...p.lines, ...(p.persian ?? [])].join(' ').toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** The same poem for everyone on a given local day. */
export function poemOfTheDay(date = new Date()): Passage {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  return POEMS[(day * 17) % POEMS.length]!;
}
