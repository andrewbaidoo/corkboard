# Corkboard

A small website of original word puzzles:

- **Hoodwink**: sort sixteen words into four hidden groups of four, while decoy words that seem to fit two groups try to lead you astray.
- **Knot**: twelve cards hide four groups of four joined in a loop, so four cards belong to two groups.
- **Thread the Needle**: nine cards make one thread, and each pair of neighbours makes one word. Any card that makes a word goes on, so a wrong turn can strand you, and taking a card back off counts as a mistake. It has 10 practice threads and a new thread every day.
- **Running Stitch**: sixteen cards in four groups of four, and each group has to be picked in its order, either way round. One group in every puzzle is ordered by wordplay. It has 10 practice puzzles and a new puzzle every day.

It is a static site: plain HTML, CSS and JavaScript with no build step, so any static host can serve it.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The site: header, home page, footer and the page switching (`#hoodwink`, `#hoodwink-7`, `#knot`, `#knot-3`, `#hoodwink-daily`, `#knot-daily-2026-12-20`, `#thread-the-needle-daily`, `#running-stitch-daily`, `#daily`, `#leaderboard`, `#account`). The Play button opens a list of every game. |
| `games/red-herring.js` | The Hoodwink game and its 40 puzzles. The file name and the ID `red-herring` date from when it was called Red Herring. |
| `games/knot.js` | The Knot game and its 20 puzzles. |
| `games/kit.js` | What the newer games share: the title and puzzle picker, the rules, mistakes, buttons, the result card, the puzzle list, the win, saving and moving between puzzles. Each game brings only its board. |
| `games/thread-the-needle.js` | Thread the Needle and its 10 threads, each with every other pair of its cards that makes a word, and its daily mode. |
| `games/running-stitch.js` | Running Stitch and its 10 puzzles, and its daily mode. |
| `games/games.css` | Styles for every board. |
| `site/base.css` | The look, explained at the top of the file: each game's colour, light and dark, type, the header and footer, buttons, dialogs, the drawn names and the move from the home page into a game. |
| `site/home.css` | The home page: today's four blocks and the older sets under them. |
| `site/names.js` | Makes the drawn names move: the eye that follows you, the knot that turns, the thread and the stitches. |
| `site/pages.js`, `site/pages.css` | The Daily, Leaderboard and Account pages, and how today's puzzles went on the home page. |
| `site/cloud.js` | Sign-in, daily puzzles, leaderboards and progress sync through Supabase. Holds the project address, its publishable key, the launch date, and the day each newer game's dailies began. |
| `site/count.js` | Counts visits, without cookies: it sends each page view, and each older puzzle started, solved or lost, to the database. See Traffic below. |
| `traffic.html`, `site/traffic.js`, `site/traffic.css` | The owner's page with the site's traffic. The page itself is public, but the database only gives the numbers to an owner who is signed in. |
| `multiplayer.html` | Seven games to play with other people, at `corkboard.games/multiplayer`. It's being tried out, so nothing links to it and search engines are asked to skip it. `#trap` is a game's front page and `#trap-happy-pickle` would be one match. |
| `mp/wire.js`, `mp/online.js` | A match shared between devices: `wire.js` is what every match has (a head, a seat for each player, claims, matches against the computer kept in the browser), and `online.js` gets it to the others through the database and a live channel. See Playing with friends below. |
| `mp/board.js`, `mp/table.js`, `mp/mp.css` | What the seven share: a board of sixteen words, clocks, the lobby, the list, front pages, joining, invitations (`mp/qr.js` draws the square to scan), your own games and shouting across the table. |
| `mp/trap.js`, `mp/hood.js`, `mp/tied.js`, `mp/hanging.js`, `mp/race.js`, `mp/beat.js`, `mp/tourist.js` | Set the Trap, The Hoodwinker, Tongue-Tied, Hanging by a Thread, Stitch-Up, Beat My Daily and Tourist Trap. |
| `mp/kits.js`, `mp/boards.js`, `mp/hood-brain.js`, `mp/ties.js`, `mp/links.js`, `mp/stitches.js`, `mp/desk.js` | Their words and puzzles, how computer players think in The Hoodwinker, and the practice puzzles for Beat My Daily on your own. Traps are saved as positions in `kits.js`, so add new kits at the end and leave the words of the old ones alone. Where the words in `links.js` come from is in `mp/WORDS.txt`. |
| `site/feel.js` | The springy movements the games share: tiles gliding, solved groups landing, a mistake falling away, paper at the end. Built on Motion; does nothing with reduced motion. |
| `site/press.js` | How pressing feels: whatever you hold shrinks a little and springs back, a light buzz on Android phones, a tick on iPhones, and sounds made with Web Audio. The footer switches for sound and vibration live here. Both are on until a player turns them off. |
| `site/icons.js` | The four arrows and crosses the games use. |
| `.github/workflows/keep-awake.yml` | A daily read of both leaderboards, so the free Supabase database never pauses for lack of activity. A failed read means the database is down, and GitHub emails the owner. Each run also switches the job back on, so GitHub never turns it off after 60 quiet days. |
| `site/vendor/` | The Supabase client library (MIT licence), loaded only when a page needs it, and a small build of Motion (MIT licence) with only its animate, spring and stagger. |
| `fonts/` | Special Gothic and Special Gothic Condensed One, served from the site itself so visitors never contact Google Fonts. `fonts.css` declares them; the licence sits beside the files. |
| `mp/bell.js`, `sw.js`, `badge.png` | Telling a player that it's their turn when they aren't on the page. See "Telling people it's their turn" below. |
| `privacy.html` | What the site keeps about players, who handles it, and how to download or delete it. |
| `supabase/` | The database: `schema.sql`, tests that run it on a local Postgres, the sign-in email templates in `emails/`, and the program that sends messages in `functions/notify/`. |
| `tools/` | Puzzle checks: `python3 tools/knot_check.py games/knot.js` confirms every Knot has exactly one solution; `python3 tools/red_herring_check.py games/red-herring.js` checks Hoodwink's wordplay groups; `python3 tools/thread_check.py games/thread-the-needle.js` confirms every thread runs only one way and no wrong turn runs too deep; `python3 tools/running_stitch_check.py games/running-stitch.js` confirms every Running Stitch puzzle splits only one way. `tools/make_emails.py` writes the email templates. `python3 tools/make_names.py index.html` draws the games' names into the home page (it needs fonttools, brotli and uharfbuzz); every other page copies them from there. |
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

## Playing with friends

A match is named by two words, such as `happy-pickle`, and lives in `private.matches` and `private.match_parts`. Pages
never touch those tables. They call `start_match` and `play_match` (see "Playing with friends" in `supabase/schema.sql`),
which let a player write only in their own seat and settle who was first when two people reach for the same thing.
Every change gives the match a new version number, and `play_match` answers with whatever changed since the version a
page last saw. The page passes that on over a Supabase Realtime channel named after the match, so the others have it
within a moment. If a message gets lost, or the channel can't be reached at all, pages ask the database instead.
The channel also says who has the page open. A page that can't use it writes the time in its own seat every nine seconds,
and a seat that changed in the last 25 seconds counts as somebody being here.

Two players can press the same button at the same moment. Anything only one of them should do, such as dealing the next
board, goes through `once()` in `mp/wire.js`, which lets the first one do it.

### Telling people it's their turn

A player can ask to be told when a friend has moved and they aren't on the page (`mp/bell.js`): by a notification on that device,
by email, or both. The database writes such messages down as part of the move itself (`private.tell` in `supabase/schema.sql`), only
for people who asked, and drops them again if they look at the game first. It then calls `supabase/functions/notify` through pg_net,
at once or from a pg_cron job that runs every minute, and that program asks the database what's due and sends it. `sw.js` shows a
notification and opens the game when it's pressed.

To set it up: run `supabase/schema.sql`, add `supabase/functions/notify/index.ts` as an Edge Function called `notify` with "Verify JWT"
turned off, and call it once so that it makes its key. For emails it needs a sending key from resend.com in the secret
`RESEND_API_KEY`. Without one, the page doesn't offer emails.

Players get a guest account when they start or join a match, as with the dailies. A match is deleted 30 days after its
last move. Nothing here counts towards the leaderboards, apart from the dailies played in Beat My Daily. Those are the
real ones and go through `submit_guess` like any other. `match_dailies` tells the players of a match how the others did
on each daily since it began, and the recordings they race come from `runs` in `site/cloud.js`.

Tourist Trap isn't a match. A trap is a row in `private.traps` that holds numbers and nothing anybody typed, apart from
the owner's name. `see_trap` shows it to anybody, with or without an account, and `try_trap` works out from the guesses
how a try went and keeps each player's first.

## Adding a game

1. Add `games/<name>.js` that registers itself:
   `window.Corkboard.games['<name>'] = { title, mount(root, opts) }`.
   `mount` draws the game into `root` and returns `{ go(n), state(), destroy() }`.
   The easiest way is `Corkboard.kit.make(def)` from `games/kit.js`, which supplies all of that and asks the game
   only for its board (see the comment at the top of the kit, Thread the Needle and Running Stitch).
2. Give it a colour at the top of `site/base.css`, and add the styles for its board to `games/games.css`, with
   classes prefixed for that game.
3. In `index.html`, link the script, add `'<name>'` to `GAMES` (with its link name in `SLUG`, its saved progress
   key in `KEYS`, and its words in `UNIT` and `NAME`), and give it a block, a line under Archives and a row in
   the Play menu.
4. Draw its name in `tools/make_names.py`, and say how the drawing moves in `site/names.js`.
5. To keep signed-in players' progress for it, add its ID to `GAMES` in `site/cloud.js` and to the check on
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

### Traffic

`site/count.js` calls `public.hit` for every page view on corkboard.games. The database notes the page, the site the
visitor came from, the country (from Cloudflare, which sits in front of Supabase) and the kind of device. To count
people as well as views it hashes the visitor's address and browser with a random key that changes every day, and
keeps neither. A day runs from midnight to midnight in Amsterdam. When it is over it is boiled down to totals in
`private.traffic`, and its views and its key are deleted. Browsers that send Do Not Track or Global Privacy Control
aren't counted, and neither are programs that say they are robots. One visitor counts for at most 500 views a day and
the whole site for 100,000, so nobody can fill the database; these numbers live in `private.settings`. How the dailies
go is not sent by the page, because it is already in `public.plays`. The privacy page explains all this to visitors,
so change it along with the counting.

The numbers are on `traffic.html`, which the owner can also reach from the Account page. To make a player an owner, run
`select private.add_owner('Player Name')` in the SQL editor. An owner's browser stops being counted the first time it
opens that page, and a link at the bottom of the page changes that. To see how a post or a newsletter does, share a
link such as `https://corkboard.games/?from=newsletter`; it shows up in the list under that name.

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
