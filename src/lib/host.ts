/** What the place this site is published on can do. Decided when the site is built. */
declare const __HAS_SONG__: boolean;

/** False on static hosts such as GitHub Pages. Codes are only ever checked by the server, so the hidden chapter needs one. */
export const HAS_SERVER = import.meta.env.MODE !== 'pages';

/** True when public/music/song.mp3 existed at build time. */
export const HAS_SONG = __HAS_SONG__;

/** The address the site lives at: "/" or, for example, "/Rumi/". */
export const HOME = import.meta.env.BASE_URL;
