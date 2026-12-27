# Corkboard

A small website of original word puzzles:

- **Hoodwink**: sort sixteen words into four hidden groups of four, while decoy words that seem to fit two groups try to lead you astray.
- **Knot**: twelve cards hide four groups of four joined in a loop, so four cards belong to two groups.
- **Thread the Needle**: nine cards make one thread, and each pair of neighbours makes one word. Any card that makes a word goes on, so a wrong turn can strand you, and taking cards back off costs pins. It has 10 practice threads and a new thread every day.
- **Running Stitch**: sixteen cards in four groups of four, and each group has to be picked in its order, either way round. One group in every puzzle is ordered by wordplay. It has 10 practice puzzles and a new puzzle every day.

It is a static site: plain HTML, CSS and JavaScript with no build step, so any static host can serve it.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The site: header, home page, footer and the page switching (`#hoodwink`, `#hoodwink-7`, `#knot`, `#knot-3`, `#hoodwink-daily`, `#knot-daily-2026-12-20`, `#thread-the-needle-daily`, `#running-stitch-daily`, `#daily`, `#leaderboard`, `#account`). The Play button opens a list of every game. |
| `games/red-herring.js` | The Hoodwink game and its 40 puzzles. The file names and the ID `red-herring` date from when it was called Red Herring. |
| `games/red-herring.css` | Styles for Hoodwink. |
| `games/knot.js` | The Knot game and its 20 puzzles. |
| `games/knot.css` | Styles for Knot. |
| `games/kit.js`, `games/kit.css` | What the newer games share: the title and puzzle picker, How to play, mistakes, buttons, the result card, the puzzle list, the win stamp, saving and moving between puzzles. Each game brings only its board. |
| `games/thread-the-needle.js`, `.css` | Thread the Needle and its 10 threads, each with every other pair of its cards that makes a word, and its daily mode. |
| `games/running-stitch.js`, `.css` | Running Stitch and its 10 puzzles, and its daily mode. |
| `site/cloud.js` | Sign-in, daily puzzles, leaderboards and progress sync through Supabase. Holds the project address, its publishable key, the launch date, and the day each newer game's dailies began. |
| `site/base.css` | The shared look: colours, the cork texture, type, the header and footer, buttons and pins. |
| `site/home.css` | The home page: the archive posters, the workshop notes and the call to play. |
| `site/pages.js`, `site/pages.css` | The Daily, Leaderboard and Account pages, and today's tickets on the home page. |
| `site/feel.js` | The springy movements both games share: cards gliding, solved groups landing, spent pins falling. Built on Motion; does nothing with reduced motion. |
| `site/icons.js` | The interface icons, shapes from Lucide (ISC licence). |
| `site/press.js` | How pressing feels: buttons sink into their edge and spring back, a light buzz on Android phones, and optional sounds made with Web Audio. The footer switches for sound (off until turned on) and vibration live here. |
| `.github/workflows/keep-awake.yml` | A daily read of both leaderboards, so the free Supabase database never pauses for lack of activity. A failed read means the database is down, and GitHub emails the owner. Each run also switches the job back on, so GitHub never turns it off after 60 quiet days. |
| `site/vendor/` | The Supabase client library (MIT licence), loaded only when a page needs it, and a small build of Motion (MIT licence) with only its animate, spring and stagger. |
| `fonts/` | Archivo, one variable font file used in three widths, served from the site itself so visitors never contact Google Fonts. `fonts.css` declares it; the licence sits beside the files. |
| `privacy.html` | What the site keeps about players, who handles it, and how to download or delete it. |
| `supabase/` | The database: `schema.sql`, tests that run it on a local Postgres, and the sign-in email templates in `emails/`. |
| `tools/` | Puzzle checks: `python3 tools/knot_check.py games/knot.js` confirms every Knot has exactly one solution; `python3 tools/red_herring_check.py games/red-herring.js` checks Hoodwink's wordplay groups; `python3 tools/thread_check.py games/thread-the-needle.js` confirms every thread runs only one way and no wrong turn runs too deep; `python3 tools/running_stitch_check.py games/running-stitch.js` confirms every Running Stitch puzzle splits only one way. `tools/make_emails.py` writes the email templates. |
| `favicon.svg`, `apple-touch-icon.png`, `icon-*.png`, `manifest.webmanifest` | Browser tab and home-screen icons, and the details that let visitors add Corkboard to their home screen as an app. |
| `social.png` | Preview image shown when the link is shared. |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are. |
| `CNAME` | The custom domain, `corkboard.games`, for GitHub Pages. |

Practice progress is saved in each visitor's browser (`localStorage`), and also to their account once they sign in.

Hoodwink was called Common Thread at first, then Red Herring until December 2026. It kept the ID `red-herring`, which saved progress, accounts and the database all use, so the renames lost nothing. Old `#red-herring` and `#common-thread` links still open it, and progress saved under its first name (`common-thread-v1`) carries over.

## Try it locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Adding a game

1. Add `games/<name>.js` that registers itself:
   `window.Corkboard.games['<name>'] = { title, mount(root, opts) }`.
   `mount` draws the game into `root` and returns `{ go(n), state(), destroy() }`.
   The easiest way is `Corkboard.kit.make(def)` from `games/kit.js`, which supplies all of that and asks the game
   only for its board (see the comment at the top of the kit, Thread the Needle and Running Stitch).
2. Add `games/<name>.css` with classes prefixed for that game.
3. In `index.html`, link the CSS and script, add `'<name>'` to `GAMES` (with its link name in `SLUG`, its saved
   progress key in `KEYS` and its puzzle word in `UNIT`), and give it a place on the home page.
4. To keep signed-in players' progress for it, add its ID to `GAMES` in `site/cloud.js` and to the check on
   `public.saves` in `supabase/schema.sql`, and run that change in the database. Until then its progress stays in
   the browser.

## Publishing

The site is live at https://corkboard.games/, served by GitHub Pages from the main branch of this
repository. The domain is registered at Namecheap, whose DNS points it at GitHub Pages (four A and four
AAAA records for the bare domain, and `www` as a CNAME to `andrewbaidoo.github.io`).

Any other static host works too, for example Netlify or Cloudflare Pages: upload the contents of this folder.

## Accounts, daily puzzles and leaderboards

A new puzzle for each game comes out every day at midnight (the player's own time), the same for
everyone. Anyone can play them as a guest; signing in with an emailed link puts a name on the leaderboard,
keeps results on every device, and syncs practice progress. Each day's leaderboard ranks players who
finished on the day by fewest mistakes, and equal mistakes share a place. The weekly board (Monday to
Sunday) ranks the most dailies solved, then the fewest mistakes in them. Signed-in players also get stats
on the account page: dailies played and solved, perfect solves, mistakes, and their current and best streak.

Fair play. A day's puzzle opens when its date begins in the first time zone (UTC+14) and counts until the
date ends in the last one (UTC-12), so nobody gets it early or plays it ranked long after. One account can
send 30 guesses a minute. A win quicker than 15 seconds from opening the puzzle is kept off the
leaderboards. Both numbers live in `private.settings`. To look after the boards, run these in the SQL editor
(Hoodwink's ID is `red-herring`): `select private.hide_player('Name')` and `private.show_player`, and
`select private.remove_result('Name', 'red-herring', '2027-01-05')` and `private.restore_result`. The
comment above them in `schema.sql` also has a query that lists flagged results.
Display names are checked against `private.blocked_words`. That word list lives only in the database, not in
this repository; the comment above it in `schema.sql` explains how words are matched.

The database is a Supabase project. `supabase/schema.sql` creates it and is safe to run again in the
Supabase SQL editor. Daily puzzles are checked on the server: their answers sit in a private schema the
site can't read, reached only through functions that check one guess at a time. The puzzles themselves
are loaded separately and are never committed to this public repository.

Tests: `python3 supabase/test/test_db.py supabase/schema.sql` plays the database through on a local
Postgres with stand-ins for Supabase's sign-in (see `supabase/test/stub.sql`).

### Email

Sign-in emails come from `no-reply@corkboard.games` through Resend, sending from Ireland. Resend's
Supabase integration put the SMTP settings into Supabase (Authentication, Emails, SMTP Settings); the
domain's DKIM, return-path and DMARC records are in Namecheap's DNS. The branded templates live in
`supabase/emails/`: `python3 tools/make_emails.py supabase/emails` writes them, and each one is pasted
into Supabase under Authentication, Emails, Templates (`subjects.json` maps them to Supabase's names
and subjects). Players who add an email as a guest get "Change email address"; first sign-ins get
"Confirm sign up"; returning players get "Magic link". Resend's free plan sends up to 100 emails a day.

Mail to `hello@corkboard.games` is forwarded by Namecheap.

### Google sign-in

"Continue with Google" uses the OAuth client "Corkboard website" in the Google Cloud project Corkboard
(`corkboard-518015`), published for any Google account and asking only for the basic scopes (email,
profile, openid). Google sends players back to Supabase at
`https://jeyvkqwwvushwuhtwcqo.supabase.co/auth/v1/callback`; Supabase's Google provider holds the client
ID and secret. A guest who picks Google adds it to their guest account, so their results come along
(this needs "Allow manual linking", which is on). If that Google account already has a Corkboard account,
the site signs in to it instead, as the email form does for an email that is taken. To hide the button,
set `google: false` in `site/cloud.js`.
