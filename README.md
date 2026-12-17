# Corkboard

A small website of original word puzzles:

- **Red Herring**: sort sixteen words into four hidden groups of four.
- **Knot**: twelve cards hide four groups of four joined in a loop, so four cards belong to two groups.

It is a static site: plain HTML, CSS and JavaScript with no build step, so any static host can serve it.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The site: header, home page, footer and the page switching (`#red-herring`, `#red-herring-7`, `#knot`, `#knot-3`). |
| `games/red-herring.js` | The Red Herring game and its 40 puzzles. |
| `games/red-herring.css` | Styles for Red Herring. |
| `games/knot.js` | The Knot game and its 20 puzzles. |
| `games/knot.css` | Styles for Knot. |
| `tools/` | Puzzle checks: `python3 tools/knot_check.py games/knot.js` confirms every Knot has exactly one solution; `python3 tools/red_herring_check.py games/red-herring.js` checks Red Herring's wordplay groups. |
| `favicon.svg`, `apple-touch-icon.png` | Browser tab and home-screen icons. |
| `social.png` | Preview image shown when the link is shared. |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are. |

Progress is saved in each visitor's browser (`localStorage`), so there are no accounts and no server.

Red Herring was called Common Thread until December 2026. Old `#common-thread` links still open it, and progress saved under the old name (`common-thread-v1`) carries over.

## Try it locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Adding a game

1. Add `games/<name>.js` that registers itself:
   `window.Corkboard.games['<name>'] = { title, mount(root, opts) }`.
   `mount` draws the game into `root` and returns `{ go(n), state(), destroy() }`.
2. Add `games/<name>.css` with classes prefixed for that game.
3. In `index.html`, link the CSS and script, add `'<name>'` to `GAMES`, and pin a poster for it on the home page.

## Publishing

Upload the contents of this folder to any static host, for example GitHub Pages (a public repository with Pages turned on for the main branch), Netlify or Cloudflare Pages.

## Accounts, daily puzzles and leaderboards (in progress)

The database lives in a Supabase project. `supabase/schema.sql` creates it and is safe to run again
in the Supabase SQL editor. Daily puzzles are checked on the server: their answers sit in a private
schema the site can't read, and are loaded separately, never committed to this public repository.
`python3 supabase/test/test_db.py supabase/schema.sql` plays the whole thing through on a local
Postgres with stand-ins for Supabase's sign-in (see `supabase/test/stub.sql`).
