---
name: album-of-the-week
description: "Add an album post to Scott’s Music Corner using a Spotify album URL and Scott’s blurb. Fetch metadata, convert the cover, proofread spelling and update assets/data/albums.json."
---

# Scott’s Music Corner

Use the existing `/album-of-the-week` command whenever Scott has a post to share. There is no weekly schedule. The Music page reads the data file directly. Leave the homepage and page templates alone.

## Usage

```
/album-of-the-week https://open.spotify.com/album/ALBUM_ID

The blurb will be requested interactively.

Or provide everything inline:
/album-of-the-week https://open.spotify.com/album/ALBUM_ID --date 2026-07-07 --blurb "My blurb here"
```

## What It Does

1. Fetches album metadata (artist, name, release date, cover art) from the Spotify public page
2. Gets the duration (via web search when available, or asks user)
3. Downloads the full-size cover art (kept locally, not committed)
4. Converts it to a single AVIF (`-md.avif` at 1280w) — the only file committed to git
5. Proofs the blurb: fixes spelling mistakes, leaves grammar alone but flags major errors
6. Copies the opening sentences to `blurbPreview` and saves the complete post in `blurb`
7. Adds the entry to `assets/data/albums.json`

## Step-by-Step

### Step 0 — Gather Inputs

If the user didn't provide a blurb, ask for it. The date defaults to today (`YYYY-MM-DD`) unless `--date` was given.

Extract the album ID from the URL — it's the path segment after `/album/`. The URL must match:
`https://open.spotify.com/album/ALBUM_ID`

The `ALBUM_ID` is a 22-character base62 string.

### Step 1 — Fetch Metadata

Use `read` on the Spotify album URL. The reader mode for Spotify returns structured metadata:

```
Title: <Album Name> - Album by <Artist> | Spotify
Description: <Artist> · album · <Year> · <N> songs
Release Date: YYYY-MM-DD
Thumbnail: <cover-url>
```

Parse from this output:
- **name**: the part before ` - Album by ` in the title
- **artist**: the part after `Album by ` and before ` | Spotify`
- **releaseDate**: the `Release Date` field directly (already `YYYY-MM-DD`)
- **coverUrl**: take the thumbnail URL and replace the size segment `ab67616d00001e02` with `ab67616d0000b273` to get the 640px version. The URL format is `https://image-cdn-fa.spotifycdn.com/image/ab67616d00001e02<rest-of-hash>` — only the `00001e02` part differs from 640px (`0000b273`). The full 640px URL is used for download; sharp will resize for the AVIF variants.

For **durationMs**, search the web:
```
"<Album Name>" <Artist> album duration tracklist
```
Or use `web_search` with the query `"<Album Name>" <Artist> album duration`.

If duration can't be found, ask the user to provide it in `H:MM:SS` or `MM:SS` format.

### Step 2 — Download Cover Art

The cover art is saved to `assets/images/albums/` in the project root at `~/projects/scampbella.github.io`. This original is a local conversion input only — it's gitignored (see `.gitignore`) and must not be committed; only the `-md.avif` output from Step 3 is.

First, compute the safe filename slug:
```py
slug = name.lower()
slug = re.sub(r'[^a-z0-9]+', '-', slug)
slug = slug.strip('-')
```

Download the cover image:

```bash
curl -L -o "assets/images/albums/<slug>.jpg" "<cover-url>"
```

Run from the project root.

### Step 3 — Convert to AVIF

The project has `sharp` installed as a devDependency. Use it to generate AVIF variants.

From the project root:

```bash
node -e "
const sharp = require('sharp');
const path = require('path');

const slug = '<slug>';
const jpgPath = path.join('assets', 'images', 'albums', slug + '.jpg');
const dir = path.dirname(jpgPath);

async function convert() {
  const outPath = path.join(dir, slug + '-md.avif');
  await sharp(jpgPath)
    .resize({ width: 1280, withoutEnlargement: true, fit: 'inside' })
    .avif({ quality: 65, effort: 4 })
    .toFile(outPath);
  console.log('Created ' + outPath);
}
convert().catch(e => { console.error(e); process.exit(1); });
"
```

Replace `<slug>` with the actual slug.

### Step 4 — Proof the Blurb

Scan the blurb for **spelling mistakes** and correct them before selecting the excerpt.

- Fix only clear misspellings/typos: doubled or dropped letters, transposed characters, wrong character substitutions (e.g. `recieve` → `receive`, `genious` → `genius`), accidental missing spaces at sentence boundaries.
- **Do not fix grammar, style, or punctuation** — Scott's voice is deliberate and casual (e.g. "the kinda guy", run-ons, `!!!`). Leave it exactly as written.
- Don't "correct" lowercase song/album titles or artist names, slang, or intentional emphasis. Watch out for proper nouns that spell-checkers flag but should stay as-is.
- After fixing, **report the changes** to the user (list each fix) in the final reply.
- **Warn about major grammar errors** without fixing them: a genuinely broken or ambiguous sentence, wrong word usage that changes meaning (e.g. "their" for "there"), or a subject-verb error that would read as a mistake to a visitor. Minor stylistic awkwardness is not a warning. Phrase it as a heads-up the user may choose to act on.

### Step 5 — Update `assets/data/albums.json`

Insert the new entry at the beginning of `assets/data/albums.json`. The Music page at `/music/` uses `js/music.js` to feature the newest post by date and put the others in the archive. Use a unique slug so old links and covers keep working.

The album object structure:

```json
{
    "slug": "<slug>",
    "name": "<Album Name>",
    "artist": "<Artist>",
    "date": "<YYYY-MM-DD>",
    "releaseDate": "<YYYY-MM-DD>",
    "durationMs": 0,
    "spotify": "<original spotify URL>",
    "blurbPreview": "<opening sentences copied from the blurb>",
    "blurb": "<blurb text>"
}
```

`<slug>` is the filename slug from Step 2 (the cover image is derived from it — there is no `coverAvif` field anymore). Follow the existing formatting (4-space indent).

For the **blurb**: plain JSON string escaping (`"` → `\"`, no backslash-escaping of `&`). Any `<i>` or `</i>` HTML tags must be left as-is (the blurb renders as innerHTML). Unicode characters (em dashes, smart quotes) are kept as literal Unicode.

**Scott's Music Corner — featured post excerpt.** After proofreading, copy the first few complete sentences (usually two or three) verbatim into `blurbPreview`. Choose a natural stopping point and preserve Scott's punctuation and formatting. Keep the entire post, including those sentences, in `blurb`. Never write a separate summary.

Only the latest post shows this excerpt. **Read post** reveals the remaining text without repeating the opening. Archive entries show no excerpt and open the full post from the beginning. Apply this split on both desktop and mobile. If the excerpt covers the whole post, there is nothing to expand.

For **durationMs**: convert the `H:MM:SS` or `MM:SS` string to total milliseconds:
- `MM:SS` → `(M * 60 + S) * 1000`
- `H:MM:SS` → `(H * 3600 + M * 60 + S) * 1000`

Check syntax with `node -e "JSON.parse(require('fs').readFileSync('assets/data/albums.json','utf8'))"`.

### Step 6 — Verify

- Check the cover exists at `assets/images/albums/<slug>-md.avif`.
- Open `/music/#<slug>` and verify the artwork, date, artist, Spotify link and complete text.
- Check the featured post on desktop and mobile. The opening should appear exactly once across the excerpt and the expanded text.
- Check that the preceding post opens from the beginning in the archive.
- Check `git status` for the data file and the converted cover. Keep the downloaded original out of git.
