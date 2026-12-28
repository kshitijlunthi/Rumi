# Rumi: a little universe of wonder

An interactive 3D world of poetry: a meadow, a library, a constellation, a whirling dervish, a Persian garden, letters and a lake of lotuses. Every flower, book and building is modelled in code and drawn live in the browser. There are no background videos or stock images.

One flower in the garden is quieter than the rest.

## Run it

Needs Node.js 22 or newer.

```
npm install
npm run dev
```

Open http://localhost:5173. No configuration is needed for development.

## Publish it

The site and its small server run together as one Node service. This is the full site.

GitHub Pages can only show files, so it gets a version without the server. Everything works there, including the hidden chapter, with three differences: the code is checked in the visitor's browser, the letter is always the public example, and someone who searches the site's files can find the chapter's text without the code. Use the full site for a private letter. Every push to `main` builds and publishes it through `.github/workflows/static.yml`. To build it yourself, run `npm run build:pages`. Set `PAGES_BASE` if the repository is not called Rumi.

The quickest way to put the full site online is [Render](https://render.com/deploy?repo=https://github.com/kshitijlunthi/Rumi), which reads `render.yaml` and creates the secrets itself. On its free plan the site sleeps after 15 quiet minutes and takes about a minute to wake.

To host the full site anywhere else:

1. Run `npm run secret` twice and set the results as `SESSION_SECRET` and `CODE_PEPPER`. Use your host's environment settings, or copy `.env.example` to `.env`.
2. Build with `npm ci && npm run build`. Start with `npm start`.
3. Serve it over HTTPS. The visit cookie is marked secure, so the hidden chapter cannot open over plain HTTP.
4. If a proxy sits in front of the server, as on Render, Railway or Fly, set `TRUST_PROXY=1`. Without it, all visitors share one limit on wrong codes.

The server will not start in production without both secrets.

## Make it personal

Personal details belong in the environment or in `server/private/`, both ignored by git.

**The letter.** Copy `server/private/letter.example.json` to `server/private/letter.json` and edit the names and the text. `{recipient}` and `{sender}` are replaced by the two names. If your host cannot store private files, put the same JSON on one line in `LETTER_JSON`. Restart the server after a change.

**Only one person.** By default, any visitor can open the hidden chapter with the code made from the name and date they entered. To accept only one person's code:

1. Set `CODE_PEPPER` in `.env`.
2. Run `npm run recipient`. It asks for a name and date, prints a digest and saves nothing.
3. Set the result as `RECIPIENT_DIGEST`, next to the same `CODE_PEPPER`.

Use the name they will type at the entrance. "Sam" and "Samantha" give different codes.

**The code** is the name in lower case without spaces, then the date of birth as YYYYMMDD. For example, `testtraveller19900102`. Capitals and spaces are forgiven. The site gives a gentle hint after two wrong tries and a clearer one after four. After eight wrong tries it asks the visitor to wait fifteen minutes.

## What is private and what is not

These points describe the full site. On GitHub Pages, the name and date never leave the browser. A salted digest of them stays in the tab until it is closed.

- The name and date of birth are sent once, turned into a keyed digest (HMAC-SHA-256) and discarded. They are not stored or logged.
- The browser holds only a signed cookie that its scripts cannot read. It expires after three hours.
- The hidden chapter's text is sent only after a correct code. It is not in the browser files.
- **This source code is public if you publish it.** Anyone reading it can see how a code is formed, and can read the hidden chapter's default text in `server/chapterText.ts` and the example letter. They cannot see your secrets, your own letter or anyone's details, as long as those stay in the ignored files.
- A name and date of birth can be guessed by someone who knows the person. Treat the code as a surprise, not as protection for sensitive information.

Before the first push, run `git status --ignored` and check that `.env` and `server/private/letter.json` are listed as ignored.

## Quality and devices

The site picks a level from the graphics chip and lowers its resolution if frames slow down. Add `?quality=low`, `medium` or `high` to the address to choose one yourself. Phones start on low, which leaves out glow and depth of field. Visitors who ask their system for less motion get a calm version. Without WebGL 2, all the text and navigation still work.

## Words and music

- Lines credited to Rumi are published translations by R. A. Nicholson, E. H. Whinfield and William Hastie, quoted from F. Hadland Davis, *The Persian Mystics: Jalálu'd-dín Rúmí* (1907), [Project Gutenberg 45159](https://www.gutenberg.org/ebooks/45159).
- Persian couplets were checked against [Ganjoor](https://ganjoor.net).
- Everything marked "Original writing, inspired by Rumi" was written for this site and is not by Rumi.
- The background music is `public/music/song.mp3`, played on a loop after a visitor presses play. The song is royalty free. Replace that file to change it.
- The typefaces are open licensed and come from Fontsource.

## Checks

```
npm run typecheck
npm test
```

With the site running and Chrome installed, a script can walk through it as a visitor would and save pictures:

```
npx tsx scripts/journey.ts shots entry worlds
npx tsx scripts/journey.ts shots secret --mobile
npx tsx scripts/look.ts shots home garden --tablet
```

Set `CHROME` if Chrome is not in its usual Windows location, and `SITE` to test another address. The `secret` part clicks the flower from the garden's entrance when it is not on the development site, and needs a wide window for that.

## Where things are

| Folder | Holds |
| --- | --- |
| `src/worlds` | One file for each place |
| `src/three` | Flowers, water, sky, architecture, chest, envelope and camera |
| `src/ui` | Entry form, navigation, reading panels |
| `src/content` | Poems, reflections and letters |
| `server` | Visits, code checking and the hidden chapter |
