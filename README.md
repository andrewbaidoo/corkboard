# Corkboard

A small website of original word puzzles. The first game is **Common Thread**: sort sixteen words into four hidden groups of four.

It is a static site: plain HTML, CSS and JavaScript with no build step, so any static host can serve it.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The site: header, home page, about section, footer and the page switching (`#about`, `#common-thread`, `#common-thread-7`). |
| `games/common-thread.js` | The Common Thread game and its 20 puzzles. |
| `games/common-thread.css` | Styles for Common Thread. |
| `favicon.svg`, `apple-touch-icon.png` | Browser tab and home-screen icons. |
| `social.png` | Preview image shown when the link is shared. |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are. |

Progress is saved in each visitor's browser (`localStorage`), so there are no accounts and no server.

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
