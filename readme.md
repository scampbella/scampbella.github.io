# scottcampbell.me

Static personal site hosted on GitHub Pages. Home, Music, Games and 404 use plain HTML, CSS and JavaScript. The unlisted blog uses Tailwind. Individual games use vanilla TypeScript.

## Structure

```
.                    — Home, 404, music, games, blogs and a redirect from albums
css/                 — site.css, page styles and the blog’s Tailwind build
js/                  — theme switch, homepage eyes, Music archive and legacy blog script
music/blurbs/        — one Markdown file per Music Corner post
games/               — standalone games, each with its own assets/
  yahtzee/           —   Yahtzee with Keiri bot (TypeScript → concatenated game.js)
  casino/            —   Scott’s Casino, video poker and blackjack (TypeScript → ES modules in js/)
  _upcoming/         —   placeholder cover art for not-yet-built games
scripts/             — build helpers (image conversion, casino sprite extraction)
assets/              — images (medium AVIF only, see below), PDFs
  data/              —   albums.json — metadata for Music Corner cards, search and sorting
```

Images are committed as a single `-md.avif` per source image (`scripts/convert-to-avif.mjs` / `npm run convert-images`) — no full-size originals or extra size tiers are checked into git. See `CLAUDE.md` for details.

## Music posts

To edit a review, change only `music/blurbs/<slug>.md`. The browser reads Markdown directly. GitHub Pages publishes the files as committed, with no music build step.

To publish a new post, use the same slug for the Markdown filename, the `slug` in `assets/data/albums.json` and the cover at `assets/images/albums/<slug>-md.avif`. Keep the slug stable for shared links like `/music/#channel-orange`. Old `/albums/` links keep their fragments.

Write the opening sentences once. Put `<!-- more -->` on its own line where the featured excerpt should end. Leave a blank line on each side of the marker for a paragraph break, or use single line breaks to continue the same paragraph. See [Spotify Wrapped 2026](music/blurbs/spotify-wrapped-2026.md). Without a marker, the newest post uses its first paragraph as the excerpt.

The page loads the newest post with the index and fetches older posts when opened. It uses a local copy of [Marked 18.0.4](https://github.com/markedjs/marked/tree/v18.0.4) in `js/vendor/`. Run `npm run check:music` to check the index, Markdown files and cover filenames. This check writes no files.

## Build steps

| Step | Command | When |
|------|---------|------|
| Tailwind CSS | `npm run build:css` | After changing the blog, `js/main.js` or `css/style.css` |
| Yahtzee | `cd games/yahtzee && node build.mjs` | After changing `games/yahtzee/src/*.ts` |
| Casino | `npm run build:casino` | After changing `games/casino/src/**/*.ts` |
| Casino tests | `npm run test:casino` | After changing casino game logic |
| Convert images | `npm run convert-images` | After adding new images |

`npm run check:casino` rebuilds and then fails if the committed
`games/casino/js/` differs from what `src/` produces — the quickest way to catch
the "forgot to commit the build" mistake before pushing.

## Pre-deploy checklist

- [ ] `npm run build:css` — regenerates `css/tailwind.css`
- [ ] `cd games/yahtzee && node build.mjs` — rebuilds `game.js`
- [ ] `npm run check:casino` — rebuilds `games/casino/js/` and verifies it's in sync
- [ ] `npm run test:casino` — casino logic tests pass
- [ ] Load the site and verify:
  - [ ] Home page renders, navigation works
  - [ ] All game pages load and function
  - [ ] Yahtzee: solo mode, versus mode, bot turn
  - [ ] Casino: hub loads, poker deals/draws/pays, balance persists across a reload
- [ ] Check `git status` — no unexpected changes
- [ ] Commit built artifacts (`tailwind.css`, `game.js`, `games/casino/js/`)
- [ ] Push — GitHub Pages deploys `scottcampbell.me`
