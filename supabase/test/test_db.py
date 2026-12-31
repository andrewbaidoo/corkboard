"""Plays the Corkboard database through the same calls the site will make, on a local Postgres
with stand-ins for Supabase's sign-in. Usage: python3 test_db.py SCHEMA_SQL"""
import json
import subprocess
import sys
import uuid

import psycopg

SCHEMA = sys.argv[1]
DSN = 'host=/tmp/pgtest port=5433 user=postgres'
STUB = __import__('os').path.join(__import__('os').path.dirname(__file__), 'stub.sql')

subprocess.run(['psql', '-h', '/tmp/pgtest', '-p', '5433', '-U', 'postgres', '-q', '-c', 'drop database if exists cork_test', '-c', 'create database cork_test'], check=True)
for f in (STUB, SCHEMA):
    subprocess.run(['psql', '-h', '/tmp/pgtest', '-p', '5433', '-U', 'postgres', '-d', 'cork_test', '-q', '-v', 'ON_ERROR_STOP=1', '-f', f],
                   check=True, capture_output=True)
db = psycopg.connect(DSN + ' dbname=cork_test', autocommit=True)

fails = []
def check(ok, label):
    print(('PASS ' if ok else 'FAIL ') + label)
    if not ok:
        fails.append(label)

def owner(sql, *args):
    with db.cursor() as c:
        c.execute(sql, args)
        return c.fetchall() if c.description else None

def call(who, sql, *args):
    """Run one request as a player (who = user id, 'anon' for a signed-out visitor). Returns (value, error)."""
    try:
        with db.transaction():
            with db.cursor() as c:
                if who == 'anon':
                    c.execute("set local role anon")
                    c.execute("""select set_config('request.jwt.claims', '{"role": "anon"}', true)""")
                else:
                    c.execute("set local role authenticated")
                    c.execute("select set_config('request.jwt.claims', %s, true)",
                              (json.dumps({'sub': who, 'role': 'authenticated', 'is_anonymous': who in GUESTS}),))
                c.execute(sql, args)
                row = c.fetchone() if c.description else None
                return (row[0] if row else None), None
    except psycopg.Error as e:
        return None, str(e).splitlines()[0]

def raises(who, sql, needle, label, *args):
    val, err = call(who, sql, *args)
    check(err is not None and needle.lower() in err.lower(), f'{label} ({err})')

A, B, C, D, E = (str(uuid.uuid4()) for _ in range(5))
GUESTS = {D}
for u in (A, B, C, D, E):
    owner('insert into auth.users (id, is_anonymous) values (%s, %s)', u, u in GUESTS)

RH = [['Weather', ['RAIN', 'SNOW', 'SLEET', 'FOG']], ['Citrus fruits', ['ORANGE', 'LIME', 'LEMON', 'KUMQUAT']],
      ['___ bean', ['BROAD', 'RUNNER', 'BAKED', 'JELLY']], ['___stone', ['HAIL', 'KIDNEY', 'CORNER', 'MILE']]]
KN = [['Birds', ['EAGLE', 'CANARY', 'WREN', 'HERON']], ['Golf terms', ['EAGLE', 'IRON', 'PUTT', 'BOGEY']],
      ['Metals', ['IRON', 'COPPER', 'ZINC', 'TIN']], ['Colours', ['COPPER', 'CANARY', 'MAUVE', 'CRIMSON']]]
def groups_json(gs):
    return json.dumps([{'name': n, 'words': ws} for n, ws in gs])
def board_of(gs):
    seen = []
    for _, ws in gs:
        seen += [w for w in ws if w not in seen]
    return seen[::-1]
def add(game, offset, gs, board=None):
    owner(f"insert into private.daily_puzzles (game, day, groups, board) values (%s, private.today() + {offset}, %s, %s)",
          game, groups_json(gs), board or board_of(gs))

# --- puzzles must be well formed ---------------------------------------------------------
def bad_insert(game, gs, board, needle, label):
    try:
        add(game, 50, gs, board)
        check(False, label + ' (accepted)')
    except psycopg.Error as e:
        check(needle.lower() in str(e).lower(), f'{label} ({str(e).splitlines()[0]})')
bad_insert('red-herring', RH[:3], None, 'needs 4 groups', 'rejects a puzzle with 3 groups')
bad_insert('red-herring', [RH[0], RH[1], RH[2], ['Dup', ['RAIN', 'A', 'B', 'C']]], None, '16 different', 'rejects a repeated word')
bad_insert('red-herring', [RH[0], RH[1], RH[2], ['Low', ['hail', 'KIDNEY', 'CORNER', 'MILE']]], None, 'capitals', 'rejects lower-case words')
bad_insert('knot', [KN[0], KN[1], KN[3], KN[2]], None, 'share exactly one', 'rejects a Knot whose loop is broken')
bad_insert('red-herring', RH, board_of(RH)[:-1] + ['XYZ'], 'board must hold', 'rejects a board that does not match the words')

# The tests run on a clock of their own, set to 06:00 UTC today: yesterday's puzzle still counts and tomorrow's
# isn't out anywhere yet. Solves here take no time at all, so the too-fast rule waits for its own test below.
def at(hhmmss, days=0):
    owner(f"update private.settings set test_clock = (date_trunc('day', now() at time zone 'utc') at time zone 'utc') + interval '{days} days' + interval '{hhmmss}'")
at('06:00:00')
owner('update private.settings set min_solve_seconds = 0')
owner("update private.settings set launch_day = private.today() - 6")
add('red-herring', 0, RH)
add('red-herring', -1, RH)
add('red-herring', -5, RH)
add('red-herring', 2, RH)
add('knot', 0, KN)
today = owner('select private.today()')[0][0]
T, Y, OLD = str(today), str(owner('select private.today() - 1')[0][0]), str(owner('select private.today() - 5')[0][0])
FUT = str(owner('select private.today() + 2')[0][0])

# --- who can reach what --------------------------------------------------------------------
raises('anon', "select public.get_daily('red-herring', %s)", 'permission denied', 'signed-out visitors cannot open a daily puzzle', T)
val, err = call('anon', "select public.leaderboard('red-herring', %s)", T)
check(err is None and val['players'] == 0, f'anyone can read a leaderboard ({err})')
raises(A, 'select count(*) from private.daily_puzzles', 'permission denied', 'players cannot read the answers table')
raises(A, "insert into public.plays (user_id, game, day, ranked, status) values (%s, 'red-herring', %s, true, 'won')", 'permission denied',
       'players cannot write results directly', A, T)
raises(A, "select public.get_daily('red-herring', %s)", "isn't out yet", 'puzzles two days ahead stay locked', FUT)

st, err = call(A, "select public.get_daily('red-herring', %s)", T)
check(err is None and len(st['board']) == 16 and 'groups' not in st and st['status'] == 'play' and st['number'] == 7,
      f"a fresh puzzle shows 16 cards, no answers, No. 7 ({err or (len(st['board']), st['number'], sorted(st))})")

def guess(who, words, day=T, game='red-herring'):
    return call(who, 'select public.submit_guess(%s, %s, %s)', game, day, words)

# --- a perfect solve -----------------------------------------------------------------------
for _, ws in RH:
    st, err = guess(A, ws)
check(err is None and st['status'] == 'won' and st['mistakes'] == 0 and st['result'] == 'correct' and st['board'] == [],
      f"A solves today's case without mistakes ({err or st['status']})")
check(st.get('groups') == [{'name': n, 'words': ws} for n, ws in RH] and st['grid'] == [[k] * 4 for k in range(4)],
      'a finished puzzle reveals all groups and the share grid')
raises(A, 'select public.submit_guess(%s, %s, %s)', 'already finished', 'no guesses after the end', 'red-herring', T, RH[0][1])

# --- mistakes, one away, repeats -----------------------------------------------------------
st, err = guess(B, ['RAIN', 'SNOW', 'SLEET', 'HAIL'])
check(err is None and st['result'] == 'one_away' and st['mistakes'] == 1 and 'grid' not in st, f'three right and one wrong is "one away" ({err})')
st, err = guess(B, ['hail', 'RAIN', 'snow ', 'SLEET'])
check(err is None and st['result'] == 'already' and st['mistakes'] == 1, 'the same wrong guess again costs nothing, in any order or case')
st, err = guess(B, ['RAIN', 'SNOW', 'ORANGE', 'BROAD'])
check(err is None and st['result'] == 'wrong' and st['mistakes'] == 2, 'a scattered guess is just wrong')
st, err = guess(B, RH[0][1])
check(err is None and st['result'] == 'correct' and len(st['board']) == 12 and st['solved'][0]['name'] == 'Weather',
      'a correct guess clears that group and names it')
raises(B, 'select public.submit_guess(%s, %s, %s)', "aren't on the board", 'cards already solved cannot be guessed again', 'red-herring', T, RH[0][1])
raises(B, 'select public.submit_guess(%s, %s, %s)', 'four different', 'a guess needs four different cards', 'red-herring', T, ['LIME', 'LIME', 'LEMON', 'ORANGE'])
for _, ws in RH[1:]:
    st, err = guess(B, ws)
check(st['status'] == 'won' and st['mistakes'] == 2 and len(st['grid']) == 6, f"B wins with 2 mistakes ({st['status']}, {st['mistakes']})")

for _, ws in RH:
    guess(C, ws)
for _, ws in RH:
    guess(D, ws)

# --- names and the leaderboard -------------------------------------------------------------
for u in (A, B, C):
    call(u, 'select public.my_profile()')
val, err = call(D, 'select public.my_profile()')
check(val == {'guest': True}, 'guests have no display name')
raises(D, 'select public.set_display_name(%s)', 'sign in', 'guests cannot pick a name', 'Ghost')
val, err = call(A, 'select public.set_display_name(%s)', '  Night   Owl 7 ')
check(err is None and val['name'] == 'Night Owl 7', f'A picks a name, spaces tidied ({err})')
raises(B, 'select public.set_display_name(%s)', 'taken', 'names are unique, ignoring capitals', 'night owl 7')
raises(B, 'select public.set_display_name(%s)', '3 to 24', 'odd characters are refused', 'B!!')
owner("insert into private.blocked_words (word, whole_word) values ('rude', false), ('badword', false), ('boo', true), ('admin', true)")
raises(B, 'select public.set_display_name(%s)', 'different name', 'blocked words are refused', 'Very Rude 1')
for bad in ('B.A.D word', 'b4dw0rd', 'Boo', 'Big Boo 9', 'BigBoo', 'The_Admin', 'Adm1n'):
    raises(B, 'select public.set_display_name(%s)', 'different name', f'blocked even when split up, spelt with digits or joined in capitals ({bad})', bad)
ok = [n for n in ('Booker', 'Taboo Fan', 'Badminton Bob', 'Bamboo 7') if call(B, 'select public.set_display_name(%s)', n)[1] is None]
check(ok == ['Booker', 'Taboo Fan', 'Badminton Bob', 'Bamboo 7'], f'a whole-word entry leaves longer words alone ({ok})')
call(B, 'select public.set_display_name(%s)', 'Slow Sleuth')
call(C, 'select public.set_display_name(%s)', 'Clue Hound')

lb, err = call(B, "select public.leaderboard('red-herring', %s)", T)
places = [(r['name'], r['place'], r['mistakes']) for r in lb['top']]
check(err is None and lb['players'] == 3 and lb['solved'] == 3 and places == [('Clue Hound', 1, 0), ('Night Owl 7', 1, 0), ('Slow Sleuth', 3, 2)],
      f'equal mistakes share a place; guests are left out ({places})')
check(lb['me'] == {'place': 3, 'mistakes': 2}, f"a player sees their own place ({lb['me']})")

# --- losing, yesterday, and old days ------------------------------------------------------
for ws in (['RAIN', 'ORANGE', 'BROAD', 'HAIL'], ['SNOW', 'LIME', 'RUNNER', 'KIDNEY'], ['SLEET', 'LEMON', 'BAKED', 'CORNER'], ['FOG', 'KUMQUAT', 'JELLY', 'MILE']):
    st, err = guess(E, ws, day=Y)
check(st['status'] == 'lost' and st['mistakes'] == 4 and len(st['groups']) == 4, "four mistakes lose yesterday's case and show the answer")
call(E, 'select public.my_profile()')
lb, _ = call(E, "select public.leaderboard('red-herring', %s)", Y)
check(lb['players'] == 1 and lb['solved'] == 0 and lb['me'] is None, "yesterday's case still counts, and a loss has no place")
for _, ws in RH:
    st, err = guess(A, ws, day=OLD)
lb, _ = call(A, "select public.leaderboard('red-herring', %s)", OLD)
check(st['status'] == 'won' and st['ranked'] is False and lb['players'] == 0, 'older days can be played but are not ranked')
days, _ = call(A, "select public.daily_days('red-herring')")
check([d['day'] for d in days] == [T, Y, OLD] and days[0]['status'] == 'won', f"the archive lists released days, newest first ({[d['day'] for d in days]})")

# --- Knot: knots stay for their second group ----------------------------------------------
st, err = guess(A, KN[0][1], game='knot')
check(err is None and st['result'] == 'correct' and sorted(st['tied']) == ['CANARY', 'EAGLE'] and len(st['board']) == 10,
      f"Knot: solving a group keeps its two knots, tied ({err or (st['tied'], len(st['board']))})")
st, err = guess(A, ['EAGLE', 'IRON', 'PUTT', 'TIN'], game='knot')
check(err is None and st['result'] == 'one_away', 'Knot: one away works with a tied card')
for _, ws in KN[1:]:
    st, err = guess(A, ws, game='knot')
check(st['status'] == 'won' and st['board'] == [] and st['grid'][0] == ['k', 'k', 0, 0], f"Knot: all four groups untie it; knots show as k ({st['grid'][0]})")

# --- all-time board, saves, my data, deleting an account ----------------------------------
lb, _ = call(C, "select public.leaderboard_all('red-herring')")
check([(r['name'], r['place'], r['perfect']) for r in lb['top']] == [('Clue Hound', 1, 1), ('Night Owl 7', 1, 1), ('Slow Sleuth', 3, 0)],
      'all-time board: perfect solves first (unranked days left out)')
val, err = call(A, "insert into public.saves (user_id, game, data) values (%s, 'knot', '{\"current\": 3}') returning data", A)
check(err is None and val == {'current': 3}, f'a player can save practice progress ({err})')
val, err = call(B, 'select count(*) from public.saves')
check(val == 0, 'and nobody else can see it')
raises(B, "insert into public.saves (user_id, game, data) values (%s, 'knot', '{}')", 'row-level security', 'nor write it for them', A)
val, err = call(A, 'select public.my_data()')
check(err is None and val['profile']['display_name'] == 'Night Owl 7' and len(val['daily_results']) == 3 and len(val['practice_progress']) == 1,
      'a player can download everything stored about them')
val, err = call(C, 'select public.delete_my_account()')
lb, _ = call(A, "select public.leaderboard('red-herring', %s)", T)
check(err is None and [r['name'] for r in lb['top']] == ['Night Owl 7', 'Slow Sleuth'] and owner('select count(*) from public.plays where user_id = %s', C)[0][0] == 0,
      f'deleting an account removes the player and their results ({err})')

val, _ = call(A, 'select public.my_data()')
check(any(o['day'] == T and o['game'] == 'red-herring' for o in val['dailies_opened']) if val else False,
      'the download includes when each daily was first opened')

# --- fair play: when a day's puzzle opens, and when it stops counting ---------------------
add('red-herring', 1, RH)
TOM = str(owner('select private.today() + 1')[0][0])
F1, F2, F3, F4, S = (str(uuid.uuid4()) for _ in range(5))
for name, u in (('Fair Player 1', F1), ('Fair Player 2', F2), ('Fair Player 3', F3), ('Fair Player 4', F4), ('Streak Keeper', S)):
    owner('insert into auth.users (id, is_anonymous) values (%s, false)', u)
    owner('insert into public.profiles (id, display_name) values (%s, %s)', u, name)
at('09:00:00')
raises(F1, "select public.get_daily('red-herring', %s)", "isn't out yet", "at 09:00 UTC tomorrow's puzzle isn't out anywhere yet", TOM)
at('10:30:00')
st, err = call(F1, "select public.get_daily('red-herring', %s)", TOM)
check(err is None and len(st['board']) == 16, f"at 10:30 UTC it is tomorrow in the first time zone, so tomorrow's puzzle opens ({err})")
st, err = call(F1, "select public.get_daily('red-herring', %s)", Y)
check(err is None and st['ranked'] is True, "and yesterday's puzzle still counts")
at('12:30:00')
st, err = call(F2, "select public.get_daily('red-herring', %s)", Y)
check(err is None and st['ranked'] is False, "after 12:00 UTC yesterday is over everywhere, so its puzzle no longer counts")

# --- fair play: guesses a minute ----------------------------------------------------------
owner('update private.settings set guesses_per_minute = 3')
at('13:00:00')
for ws in (['RAIN', 'ORANGE', 'BROAD', 'HAIL'], ['SNOW', 'LIME', 'RUNNER', 'KIDNEY'], ['SLEET', 'LEMON', 'BAKED', 'CORNER']):
    st, err = guess(F3, ws)
check(err is None and st['mistakes'] == 3, f'guesses up to the limit go through ({err})')
raises(F3, 'select public.submit_guess(%s, %s, %s)', 'lot of guesses', 'one more within the minute is refused', 'red-herring', T, RH[0][1])
st, _ = call(F3, "select public.get_daily('red-herring', %s)", T)
check(st['mistakes'] == 3 and st['status'] == 'play' and st['solved'] == [], 'and the refused guess costs nothing')
at('13:01:01')
st, err = guess(F3, RH[0][1])
check(err is None and st['result'] == 'correct', f'a minute later guesses go through again ({err})')
owner('update private.settings set guesses_per_minute = 30')

# --- fair play: solves too fast to be real -------------------------------------------------
owner('update private.settings set min_solve_seconds = 15')
at('14:00:00')
call(F1, "select public.get_daily('red-herring', %s)", T)
at('14:00:05')
for _, ws in RH:
    st, err = guess(F1, ws)
check(st['status'] == 'won' and st['flag'] == 'too_fast', f"a solve 5 seconds after opening is too fast to be real ({st['status']}, {st.get('flag')})")
at('14:00:00')
call(F2, "select public.get_daily('red-herring', %s)", T)
at('14:01:30')
for _, ws in RH:
    st, err = guess(F2, ws)
check(st['status'] == 'won' and st['flag'] is None, 'a solve 90 seconds after opening counts')
at('15:00:00')
for _, ws in RH:
    st, err = guess(F4, ws)
check(st['flag'] == 'too_fast', 'skipping the opening still gets timed, from the first guess')
owner('update private.settings set min_solve_seconds = 0')
names = lambda: [r['name'] for r in call('anon', "select public.leaderboard('red-herring', %s)", T)[0]['top']]
check('Fair Player 2' in names() and 'Fair Player 1' not in names() and 'Fair Player 4' not in names(), f'too-fast solves stay off the leaderboard ({names()})')

# --- the owner's tools -----------------------------------------------------------------------
msg = owner("select private.hide_player('fair player 2')")[0][0]
check('Fair Player 2' not in names() and msg.endswith('hidden from the leaderboards'), f'the owner can hide a player ({msg})')
owner("select private.show_player('Fair Player 2')")
check('Fair Player 2' in names(), 'and show them again')
msg = owner("select private.remove_result('Fair Player 2', 'red-herring', %s)", T)[0][0]
check('Fair Player 2' not in names() and msg.startswith('Removed'), f'the owner can take one result off ({msg})')
owner("select private.restore_result('Fair Player 2', 'red-herring', %s)", T)
check('Fair Player 2' in names(), 'and put it back')
check(owner("select private.hide_player('Nobody Here')")[0][0] == 'No player is called Nobody Here', 'an unknown name is reported, not ignored')
raises(A, "select private.hide_player('Fair Player 2')", 'permission denied', "players can't use the owner's tools")

# --- the weekly board ------------------------------------------------------------------------
MON = str(owner("select date_trunc('week', private.today() - 21)::date")[0][0])
for k in range(-1, 8):
    owner("insert into private.daily_puzzles (game, day, groups, board) values ('red-herring', %s::date + %s, %s, %s) on conflict do nothing",
          MON, k, groups_json(RH), board_of(RH))
def played(u, k, status, mistakes, flag=None, game='red-herring'):
    owner("insert into public.plays (user_id, game, day, ranked, status, mistakes, flag, finished_at) values (%s, %s, %s::date + %s, true, %s, %s, %s, now())",
          u, game, MON, k, status, mistakes, flag)
played(F1, 0, 'won', 1); played(F1, 1, 'won', 1); played(F1, 2, 'won', 0); played(F1, 7, 'won', 0)    # 3 solved, 2 mistakes (the 4th is next week)
played(F2, 0, 'won', 0); played(F2, 3, 'won', 1); played(F2, 6, 'won', 0)                            # 3 solved, 1 mistake
played(F3, 1, 'won', 0); played(F3, 2, 'won', 0); played(F3, 4, 'lost', 4); played(F3, -1, 'won', 0)  # 2 solved (Sunday before doesn't count)
played(F4, 0, 'won', 0, 'too_fast'); played(F4, 1, 'lost', 4)                                        # nothing that counts
wk, err = call('anon', "select public.leaderboard_week('red-herring', %s::date + 3)", MON)
rows = [(r['name'], r['place'], r['solved'], r['mistakes']) for r in wk['top']] if wk else None
check(err is None and wk['from'] == MON and rows == [('Fair Player 2', 1, 3, 1), ('Fair Player 1', 2, 3, 2), ('Fair Player 3', 3, 2, 0)],
      f'weekly board: most solved first, then fewest mistakes; Monday to Sunday only; flagged results left out ({err or rows})')
wk, _ = call(F1, "select public.leaderboard_week('red-herring', %s)", MON)
check(wk['me'] == {'place': 2, 'solved': 3, 'mistakes': 2} and wk['players'] == 3, f"a player sees their own week ({wk['me']})")
played(F3, 5, 'won', 1)
wk, _ = call(F3, "select public.leaderboard_week('red-herring', %s)", MON)
check([r['place'] for r in wk['top']] == [1, 1, 3] and wk['me'] == {'place': 1, 'solved': 3, 'mistakes': 1}, f"the board updates as the week goes on, and a tie shares first place ({wk['me']})")
played(F1, 4, 'won', 1); played(F2, 4, 'won', 2)
wk, _ = call(F3, "select public.leaderboard_week('red-herring', %s)", MON)
check([(r['name'], r['place']) for r in wk['top']][:2] == [('Fair Player 1', 1), ('Fair Player 2', 1)], 'equal solves and mistakes share a place')

# --- streaks and stats -------------------------------------------------------------------------
at('06:00:00')
for k in range(1, 11):
    owner("insert into private.daily_puzzles (game, day, groups, board) values ('red-herring', private.today() - %s, %s, %s) on conflict do nothing",
          k, groups_json(RH), board_of(RH))
def streak_play(k, status, mistakes):
    owner("insert into public.plays (user_id, game, day, ranked, status, mistakes) values (%s, 'red-herring', private.today() - %s, true, %s, %s)",
          S, k, status, mistakes)
for k, m in zip(range(10, 3, -1), (0, 1, 0, 2, 0, 0, 3)):
    streak_play(k, 'won', m)         # 7 days in a row
streak_play(3, 'lost', 4)
streak_play(2, 'won', 0)
streak_play(1, 'won', 1)             # 2 days in a row, up to yesterday
st, err = call(S, 'select public.my_stats()')
rh = st['red-herring'] if st else None
check(err is None and rh == {'played': 10, 'solved': 9, 'perfect': 5, 'by_mistakes': [5, 2, 1, 1], 'lost': 1, 'streak': 2, 'best': 7},
      f'stats: played, solved, perfect, mistakes, current and best streak ({err or rh})')
check(st['knot'] == {'played': 0, 'solved': 0, 'perfect': 0, 'by_mistakes': [0, 0, 0, 0], 'lost': 0, 'streak': 0, 'best': 0}, 'a game not played yet shows zeros')
at('23:30:00')
check(call(S, 'select public.my_stats()')[0]['red-herring']['streak'] == 2, "the streak keeps going while today's puzzle can still be played")
at('13:00:00', days=1)
check(call(S, 'select public.my_stats()')[0]['red-herring']['streak'] == 0, 'missing a day ends the streak once that day is over everywhere')
at('06:00:00')
streak_play(0, 'lost', 4)
rh = call(S, 'select public.my_stats()')[0]['red-herring']
check(rh['streak'] == 0 and rh['best'] == 7 and rh['lost'] == 2, 'a loss ends the streak, and the best one stays')
raises('anon', 'select public.my_stats()', 'permission denied', 'signed-out visitors have no stats')

# --- Thread the Needle's dailies -----------------------------------------------------------
owner('delete from private.guess_rate')   # a fresh minute's allowance of guesses
TN = ['FLAG', 'POLE', 'STAR', 'RED', 'HEAD', 'LOCK', 'STEP', 'MOTHER', 'SHIP']
TN_JOINS = [['FLAG', 'SHIP'], ['HEAD', 'SHIP'], ['STAR', 'SHIP']]
TN_BOARD = ['FLAG', 'LOCK', 'SHIP', 'RED', 'POLE', 'MOTHER', 'STAR', 'HEAD', 'STEP']
def add_thread(offset, thread=TN, joins=TN_JOINS, board=TN_BOARD):
    owner(f"insert into private.daily_puzzles (game, day, groups, board) values ('thread-the-needle', private.today() + {offset}, %s, %s)",
          json.dumps({'thread': thread, 'joins': joins}), board)
def bad_thread(thread, joins, board, needle, label):
    try:
        add_thread(40, thread, joins, board)
        check(False, label + ' (accepted)')
    except psycopg.Error as e:
        check(needle.lower() in str(e).lower(), f'{label} ({str(e).splitlines()[0]})')
bad_thread(TN[:8], [], TN_BOARD[:8], 'nine words', 'a thread needs nine words')
bad_thread(TN, [['FLAG', 'POLE']], TN_BOARD, 'own pairs', "a thread's own pair can't be listed as another join")
bad_thread(TN, [['FLAG', 'BOAT']], TN_BOARD, 'two different words of the thread', 'an other join must use the thread’s words')
bad_thread(TN, TN_JOINS, TN_BOARD[1:] + ['FLAG'], 'start with', "the board starts with the thread's first card")
add_thread(-1)
add_thread(0)
def move(who, card, day=T):
    return call(who, "select public.submit_guess('thread-the-needle', %s, %s)", day, [card])
st, err = call(A, "select public.get_daily('thread-the-needle', %s)", T)
check(err is None and st['thread'] == ['FLAG'] and len(st['board']) == 8 and not st['stuck'] and 'groups' not in st and st['number'] == 2,
      f"a fresh thread shows its first card, eight loose cards, no answers, and counts from its own first day ({err or st})")
st, err = move(A, 'STAR')
check(err is None and st['result'] == 'wrong' and st['mistakes'] == 1 and st['wrong'] == ['FLAG>STAR'] and st['thread'] == ['FLAG'],
      f'a card that makes no word costs a pin and stays off ({err or st})')
st, err = move(A, 'star')
check(err is None and st['result'] == 'already' and st['mistakes'] == 1, f'the same card again is free ({err or st})')
st, err = move(A, 'SHIP')
check(err is None and st['result'] == 'threaded' and st['thread'] == ['FLAG', 'SHIP'] and st['stuck'] and st['mistakes'] == 1,
      f'a wrong turn that makes a word goes on, and the board says it is stuck ({err or st})')
raises(A, "select public.submit_guess('thread-the-needle', %s, %s)", 'free to thread', 'a threaded card cannot go on again', T, ['SHIP'])
raises(A, "select public.submit_guess('thread-the-needle', %s, %s)", 'free to thread', 'a card from nowhere is refused', T, ['BOAT'])
raises(A, "select public.submit_guess('thread-the-needle', %s, %s)", 'one card', 'a move is one card', T, ['POLE', 'STAR'])
st, err = move(A, '-')
check(err is None and st['result'] == 'unpicked' and st['thread'] == ['FLAG'] and st['mistakes'] == 2 and not st['stuck'],
      f'unpicking takes the last card off and costs a pin ({err or st})')
raises(A, "select public.submit_guess('thread-the-needle', %s, %s)", 'first card stays', 'the first card cannot be unpicked', T, ['-'])
for w in TN[1:]:
    st, err = move(A, w)
check(err is None and st['status'] == 'won' and st['mistakes'] == 2 and st['groups']['thread'] == TN and 'joins' not in st['groups'],
      f'threading every card wins, and only then shows the thread ({err or st})')
check(st['grid'] == [['STAR', 0], ['SHIP', 2]] + [[w, 1] for w in TN[1:]], f"the grid keeps each pick: no word, unpicked, threaded ({st['grid'] if st else None})")
raises(A, "select public.submit_guess('thread-the-needle', %s, %s)", 'already finished', 'no moves after the end', T, ['POLE'])
lb, err = call(A, "select public.leaderboard('thread-the-needle', %s)", T)
check(err is None and lb['solved'] == 1 and lb['me'] == {'place': 1, 'mistakes': 2} and lb['number'] == 2, f'the thread has its own leaderboard ({err or lb})')
for w in TN[1:5]:
    move(B, w)
st, err = move(B, 'SHIP')
check(err is None and st['stuck'] and len(st['thread']) == 6, 'a wrong turn further on strands the thread')
for _ in range(4):
    st, err = move(B, '-')
check(err is None and st['status'] == 'lost' and st['groups']['thread'] == TN and len(st['thread']) == 2,
      f'unpicking the last pin away loses, and the real thread comes out ({err or st})')
check(st['grid'] == [[w, 1] for w in TN[1:2]] + [[w, 2] for w in TN[2:5]] + [['SHIP', 2]], f"the loss's grid shows the cards that came off ({st['grid']})")
days_, err = call(A, "select public.daily_days('thread-the-needle')")
check(err is None and [d['number'] for d in days_] == [2, 1] and days_[0]['status'] == 'won', f'the thread’s days count from its first ({err or days_})')

# --- Running Stitch's dailies --------------------------------------------------------------
RS = [['Change one letter at a time', ['COLD', 'CORD', 'CARD', 'WARD']], ['Temperatures, coldest first', ['FREEZING', 'COOL', 'HOT', 'BOILING']],
      ['Bridge suits, lowest first', ['CLUBS', 'DIAMONDS', 'HEARTS', 'SPADES']], ['Times of day, from dawn', ['DAWN', 'NOON', 'DUSK', 'MIDNIGHT']]]
add('running-stitch', 0, RS)
owner('delete from private.guess_rate')
def stitch(who, words, day=T):
    return call(who, "select public.submit_guess('running-stitch', %s, %s)", day, words)
st, err = call(A, "select public.get_daily('running-stitch', %s)", T)
check(err is None and len(st['board']) == 16 and st['number'] == 1, f'a fresh Running Stitch shows 16 cards and is No. 1 ({err or st})')
st, err = stitch(A, ['CORD', 'COLD', 'CARD', 'WARD'])
check(err is None and st['result'] == 'order' and st['mistakes'] == 1, f'the right four out of order costs a pin ({err or st})')
st, err = stitch(A, ['WARD', 'CARD', 'COLD', 'CORD'])
check(err is None and st['result'] == 'already' and st['mistakes'] == 1, f'the same order backwards counts as the same guess ({err or st})')
st, err = stitch(A, ['WARD', 'CARD', 'CORD', 'COLD'])
check(err is None and st['result'] == 'correct' and st['solved'][0]['words'] == RS[0][1], f'the group counts from either end ({err or st})')
st, err = stitch(A, ['FREEZING', 'COOL', 'HOT', 'CLUBS'])
check(err is None and st['result'] == 'one_away', f'three of a group is one away ({err or st})')
for _, ws in RS[1:]:
    st, err = stitch(A, ws)
check(err is None and st['status'] == 'won' and st['mistakes'] == 2 and st['grid'][0] == [0, 0, 0, 0, 's'],
      f"winning shows the grid, with the out-of-order guess marked ({err or (st or {}).get('grid')})")
stats, err = call(A, 'select public.my_stats()')
check(err is None and stats['thread-the-needle']['solved'] == 1 and stats['running-stitch']['solved'] == 1, f'stats count the newer games too ({err or stats})')

# --- deleting an account takes the fair-play records too ---------------------------------
call(F1, 'select public.delete_my_account()')
check(owner('select (select count(*) from private.opens where user_id = %s) + (select count(*) from private.guess_rate where user_id = %s)', F1, F1)[0][0] == 0,
      'deleting an account removes its opening times and guess count')

# --- counting visits -------------------------------------------------------------------------
PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
LAPTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
def visit(address, agent, page, did='', source='', device='phone', country='NL', **more):
    """One page view, as the site sends it, with the headers Cloudflare adds."""
    head = {'user-agent': agent, 'cf-connecting-ip': address, 'cf-ipcountry': country, **more}
    try:
        with db.transaction():
            with db.cursor() as c:
                c.execute('set local role anon')
                c.execute("select set_config('request.jwt.claims', '{\"role\": \"anon\"}', true), set_config('request.headers', %s, true)",
                          (json.dumps({k: v for k, v in head.items() if v is not None}),))
                c.execute('select public.hit(%s, %s, %s, %s)', (page, did, source, device))
        return None
    except psycopg.Error as e:
        return str(e).splitlines()[0]
def seen(sql='select count(*) from private.views'):
    return owner(sql)[0][0]

at('09:00:00')
err = visit('81.20.1.7', PHONE, 'home', source='www.reddit.com')
check(err is None and seen() == 1, f'a signed-out visitor’s page view is counted ({err})')
row = owner('select page, did, source, country, device from private.views')[0]
check(row == ('home', '', 'reddit', 'NL', 'phone'), f'it keeps the page, the site they came from, the country and the device ({row})')
kept = owner('select v::text from private.views v')[0][0] + owner('select t::text from private.traffic_days t')[0][0]
check('81.20.1.7' not in kept and 'iPhone' not in kept and b'81.20.1.7'.hex() not in kept, 'the address and the browser are not written down')
visit('81.20.1.7', PHONE, 'hoodwink-daily')
visit('81.20.1.7', LAPTOP, 'home', source='direct', device='computer')
visit('90.1.2.3', LAPTOP, 'home', source='news.ycombinator.com', device='computer', country='US')
check(seen('select count(distinct visitor) from private.views') == 3 and seen() == 4, 'the same browser at the same address is one visitor, anything else is another')
for agent, label in ((None, 'no browser at all'), ('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Googlebot'),
                     ('Mozilla/5.0 HeadlessChrome/143.0', 'a headless browser'), ('curl/8.5.0', 'curl')):
    visit('66.249.66.1', agent, 'home')
    check(seen() == 4, f'{label} is not counted')
visit('90.1.2.4', 'Mozilla/5.0 (Linux; Android 9; CUBOT_X19) AppleWebKit/537.36 Chrome/96.0 Mobile Safari/537.36', 'home', source='')
check(seen() == 5, 'a phone made by Cubot is')
for bad in ('Home', '../etc', 'a' * 41, '<script>', '', None):
    visit('90.1.2.3', LAPTOP, bad)
visit('90.1.2.3', LAPTOP, 'home', did='explode')
check(seen() == 5, 'made-up pages and actions are not counted')
visit('90.1.2.3', LAPTOP, 'knot', did='solve', device='toaster')
check(owner("select page, did, device from private.views where did <> ''") == [('knot', 'solve', '')], 'solving an older puzzle is noted, and an unknown device is left blank')
visit('90.1.2.3', LAPTOP, 'daily', device='computer', country='US', **{'x-forwarded-for': '6.6.6.6, 90.1.2.3'})
check(seen('select count(distinct visitor) from private.views') == 4, 'a made-up forwarded address does not make a new visitor')
for said, want in (('www.google.com', 'google'), ('google.co.uk', 'google'), ('accounts.google.com', ''), ('mail.google.com', 'gmail'), ('old.reddit.com', 'reddit'),
                   ('com.reddit.frontpage', 'reddit'), ('out.reddit.com', 'reddit'), ('t.co', 'x'), ('l.facebook.com', 'facebook'), ('Corkboard.Games', ''),
                   ('jeyvkqwwvushwuhtwcqo.supabase.co', ''), ('www.nrc.nl', 'nrc.nl'), ('direct', 'direct'), ('newsletter', 'newsletter'),
                   ('notgoogle.evil.com', 'notgoogle.evil.com'), ('<b>x</b>', 'other'), ('x' * 80, 'other'), ('', ''), (None, '')):
    got = seen_as = owner('select private.source(%s)', said)[0][0]
    check(got == want, f'{str(said)[:34]!r} counts as {want!r} ({got!r})')
owner('update private.settings set views_per_visitor = 6')
for _ in range(9):
    visit('70.7.7.7', PHONE, 'home')
check(owner("select max(n) from (select count(*) n from private.views group by visitor) x")[0][0] == 6, 'one visitor can only be counted so many times a day')
before = seen()
owner('update private.settings set views_per_visitor = 500, views_per_day = (select sent from private.traffic_days) + 1')
visit('70.7.7.8', PHONE, 'home')
visit('70.7.7.9', PHONE, 'home')
check(seen() == before + 1, 'and one day only so many views')
owner('update private.settings set views_per_day = 100000')

# Who may see the numbers
raises('anon', 'select public.site_stats(7)', 'permission denied', 'a signed-out visitor cannot ask for the stats')
raises(A, 'select public.site_stats(7)', "Only the site's owner", 'nor can a signed-in player who is not the owner')
raises(D, 'select public.site_stats(7)', "Only the site's owner", 'nor can a guest')
for t in ('views', 'traffic', 'traffic_days', 'owners'):
    raises(A, f'select count(*) from private.{t}', 'permission denied', f'players cannot read private.{t}')
raises(A, 'insert into private.owners values (%s)', 'permission denied', 'players cannot make themselves owners', A)
raises(A, "select private.add_owner('Ann')", 'permission denied', 'or ask to be one')
prof, err = call(A, 'select public.my_profile()')
check(err is None and 'owner' not in prof, f'a player’s profile says nothing about owning the site ({err or prof})')
name = prof['name']
check(owner('select private.add_owner(%s)', 'Nobody Here')[0][0] == 'No player is called Nobody Here', 'add_owner says when a name is unknown')
check('can see' in owner('select private.add_owner(%s)', name.upper())[0][0], 'add_owner takes a player name in any capitals')
prof, err = call(A, 'select public.my_profile()')
check(err is None and prof == {'guest': False, 'name': name, 'owner': True}, f'and then their profile says so ({err or prof})')

st, err = call(A, 'select public.site_stats(1)')
check(err is None and len(st['days']) == 1 and st['days'][0]['visitors'] == 6 and st['days'][0]['views'] == 13 and st['now'] == 6,
      f"today's visitors and views ({err or (st['days'], st['now'])})")
check(st['hour'] in (10, 11) and st['zone'] == 'Europe/Amsterdam', f"it is an hour or two later there than in UTC ({st['hour']})")
lists = st['lists'] if st else {}
check({x['name']: x['visitors'] for x in lists['source']} == {'reddit': 1, 'direct': 1, 'news.ycombinator.com': 1}, f"where they came from ({lists.get('source')})")
check(lists['page'][0]['name'] == 'home' and {x['name'] for x in lists['page']} == {'home', 'hoodwink-daily', 'daily'}, f"the pages, most visited first ({lists.get('page')})")
check(lists['did'] == [{'name': 'knot:solve', 'visitors': 1, 'views': 1}], f"what they did ({lists.get('did')})")
check({x['name']: x['visitors'] for x in lists['country']} == {'NL': 5, 'US': 1}, f"the countries ({lists.get('country')})")
check(lists['hour'] == [{'name': '10', 'visitors': 6, 'views': 13}] or lists['hour'][0]['name'] == '11', f"the hour, on the owner's clock ({lists.get('hour')})")
g = st['games']['red-herring']
done_today = owner("select count(*), count(*) filter (where status = 'won') from public.plays where game = 'red-herring' and status <> 'play' and finished_at >= private.clock() - interval '9 hours'")[0]
check(g['finished'] == done_today[0] and g['solved'] == done_today[1] and g['opened'] >= g['finished'], f'how the dailies went ({g}, {done_today})')

# The day turns at midnight in Amsterdam, and only totals are left of the day before
old_who = owner('select distinct visitor from private.views order by 1')
owner("update private.settings set test_clock = ((private.traffic_day() + 1)::timestamp at time zone 'Europe/Amsterdam') - interval '1 minute'")
visit('81.20.1.7', PHONE, 'account')
check(owner('select count(*) from private.traffic_days')[0][0] == 1 and owner('select count(*) from private.traffic')[0][0] == 0, 'a minute before midnight in Amsterdam it is still the same day')
owner("update private.settings set test_clock = test_clock + interval '2 minutes'")
visit('81.20.1.7', PHONE, 'home', source='direct')
check(owner("select visitors, views from private.traffic where what = 'all'") == [(6, 14)], f"the first visit after midnight makes yesterday's totals ({owner('select * from private.traffic')[:3]})")
check(seen() == 1 and owner('select count(*) from private.traffic_days')[0][0] == 1, 'yesterday’s views and its key are gone')
check(owner('select visitor from private.views')[0] not in old_who, 'the same visitor has a new code the next day')
owner("update private.settings set test_clock = test_clock + interval '1 day'")
visit('20.1.1.1', 'curl/8.5.0', 'home')
check(seen() == 0 and owner('select count(*) from private.traffic_days')[0][0] == 0 and owner("select count(*) from private.traffic where what = 'all'")[0][0] == 2,
      'the daily keep-awake job closes a finished day without counting itself')
visit('81.20.1.7', PHONE, 'home')
owner("update private.settings set test_clock = test_clock + interval '2 days'")
st, err = call(A, 'select public.site_stats(7)')
check(err is None and seen() == 0 and [d['visitors'] for d in st['days']] == [0, 0, 6, 1, 1, 0, 0], f"looking at the stats closes finished days too, and quiet days are zero ({err or [d['visitors'] for d in st['days']]})")
check(st['before']['visitors'] is None and st['since'] == st['days'][2]['day'], f"there's nothing to compare with before counting began ({st['before']}, {st['since']})")
st, err = call(A, 'select public.site_stats(2)')
check(err is None and st['before'] == {'visitors': 2, 'views': 2, 'players': 0, 'joined': 0}, f'two days compare with the two before ({err or st["before"]})')
st, err = call(A, 'select public.site_stats(null)')
check(err is None and st['from'] <= st['since'] and st['players'] >= 3 and st['back'] >= 0 and st['accounts'] == owner('select count(*) from public.profiles')[0][0],
      f"since the start: {err or (st['from'], st['players'], st['back'], st['accounts'])}")
check(sum(d['visitors'] for d in st['days']) == 8 and len(st['days']) <= 400, 'and every day is there once')
owner('delete from private.traffic')
owner(f"insert into private.traffic select private.traffic_day() - 1, 'source', 'spam' || i, 1, 1 from generate_series(1, 90) i")
st, err = call(A, 'select public.site_stats(7)')
check(err is None and len(st['lists']['source']) == 60, 'a long list is cut at sixty')
call(A, 'select public.delete_my_account()')
check(owner('select count(*) from private.owners')[0][0] == 0, 'an owner who deletes their account is an owner no more')

# Playing with friends -----------------------------------------------------------------------
owner("update private.settings set test_clock = now()")
F, G, H = (str(uuid.uuid4()) for _ in range(3))
GUESTS |= {F, G, H}
for u in (F, G, H):
    owner('insert into auth.users (id, is_anonymous) values (%s, true)', u)
START, PLAY = 'select public.start_match(%s, %s::jsonb, %s::jsonb)', 'select public.play_match(%s, %s, %s::jsonb)'
def start(who, code, head=None, seat=None):
    return call(who, START, code, json.dumps(head or {'game': 'trap', 'seed': 7}), json.dumps(seat or {'name': 'Bea'}))
def play(who, code, since=0, *do):
    return call(who, PLAY, code, since, json.dumps(list(do)))

m, err = start(F, 'swift-otter')
check(err is None and m['v'] == 1 and m['yours'] == ['a'] and m['head'] == {'game': 'trap', 'seed': 7} and m['seats'] == {'a': {'name': 'Bea'}}, f'a guest starts a match and gets the first seat ({err or m})')
check(start(G, 'swift-otter') == (None, None), 'two words that are taken answer with nothing')
m, err = play(G, 'swift-otter')
check(err is None and m['yours'] == [] and m['seats']['a'] == {'name': 'Bea'}, f'somebody with the code can look ({err or m})')
raises(G, PLAY, 'You aren’t in this game', 'but not change anything before sitting down', 'swift-otter', 1, json.dumps([{'do': 'head', 'data': {'x': 1}}]))
m, err = play(G, 'swift-otter', 1, {'do': 'sit', 'data': {'name': '  Kofi   A '}, 'max': 2})
check(err is None and m['did'] == ['b'] and m['yours'] == ['b'] and m['seats'] == {'b': {'name': 'Kofi A'}} and 'head' not in m and m['v'] == 2, f'the second player gets seat b and hears only what is new ({err or m})')
m, err = play(H, 'swift-otter', 0, {'do': 'sit', 'data': {'name': 'Late'}, 'max': 2})
check(err is None and m['did'] == [None] and m['v'] == 2, f'a full match has no seat for a third ({err or m})')
m, err = play(F, 'swift-otter', 2, {'do': 'seat', 'id': 'a', 'data': {'name': 'Bea', 'rounds': [{'bait': 'TANGO'}]}}, {'do': 'head', 'data': {'round': 1}}, {'do': 'head', 'data': {'seed': 9}})
check(err is None and m['did'] == [True, True, True] and m['v'] == 3 and m['head'] == {'game': 'trap', 'seed': 9, 'round': 1}, f'several changes at once are one step ({err or m})')
m, err = play(G, 'swift-otter', 2)
check(err is None and m['since'] == 2 and m['seats'] == {'a': {'name': 'Bea', 'rounds': [{'bait': 'TANGO'}]}} and m['head']['round'] == 1, f'and the other player gets them ({err or m})')
m, err = play(G, 'swift-otter', 3, {'do': 'seat', 'id': 'a', 'data': {'name': 'Mine now'}})
check(err is None and m['did'] == [False] and m['v'] == 3 and m['seats'] == {}, f"nobody writes in somebody else's seat ({err or m})")
m, err = play(G, 'swift-otter', 3, {'do': 'leave', 'id': 'a'})
check(err is None and m['did'] == [False], f'or takes them out ({err or m})')
m, err = play(F, 'swift-otter', 3, {'do': 'seat', 'id': 'c', 'data': {'name': 'Robo', 'bot': True}}, {'do': 'seat', 'id': 'd', 'data': {'name': 'Ghost'}})
check(err is None and m['did'] == [True, False] and m['seats'] == {'c': {'name': 'Robo', 'bot': True}} and m['yours'] == ['a'], f'a player can add a computer player, but nobody else ({err or m})')
m, err = play(G, 'swift-otter', 4, {'do': 'seat', 'id': 'c', 'data': {'name': 'Robo', 'bot': True, 'p': 1}}, {'do': 'claim', 'id': '0-3', 'data': {'by': 'c'}}, {'do': 'claim', 'id': '0-3', 'data': {'by': 'b'}})
check(err is None and m['did'] == [True, True, False] and m['claims'] == {'0-3': {'by': 'c'}}, f'anybody in the match can move the computer, and only the first claim counts ({err or m})')
m, err = play(F, 'swift-otter', 4, {'do': 'claim', 'id': '0-3', 'data': {'by': 'a'}}, {'do': 'leave', 'id': 'c'})
check(err is None and m['did'] == [False, True] and m['claims'] == {'0-3': {'by': 'c'}} and m['seats'] == {'c': None}, f'a late claim fails, and a seat that empties says so ({err or m})')
m, err = play(H, 'swift-otter', 0, {'do': 'sit', 'data': {'name': 'Late'}, 'max': 4})
check(err is None and m['did'] == ['c'] and m['yours'] == ['c'], f'an empty seat can be taken again ({err or m})')
m, err = play(F, 'swift-otter', 0, {'do': 'sit', 'data': {'name': 'Both'}, 'max': 4})
check(err is None and m['did'] == ['d'] and m['yours'] == ['a', 'd'], f'one player can hold two seats, to try both sides ({err or m})')
m, err = play(H, 'swift-otter', m['v'], {'do': 'leave', 'id': 'c'})
m, err = play(H, 'swift-otter', 0)
check(err is None and m['yours'] == [] and m['seats']['c'] is None, f'a player can leave ({err or m})')
raises(H, PLAY, 'You aren’t in this game', 'and then can’t change anything', 'swift-otter', 1, json.dumps([{'do': 'head', 'data': {'x': 1}}]))

for bad, why in (([{'do': 'head', 'data': [1]}], 'too much'), ([{'do': 'head', 'data': {'x': 'y' * 9000}}], 'too much'), ([{'do': 'seat', 'id': 'a', 'data': {'x': 'y' * 13000}}], 'too much'),
                 ([{'do': 'seat', 'id': 'z', 'data': {}}], 'a move'), ([{'do': 'claim', 'id': 'A b', 'data': {}}], 'a move'), ([{'do': 'dance'}], 'a move'), ({'do': 'head'}, 'a move'), ([{'do': 'leave', 'id': 'c'}] * 41, 'a move')):
    before = owner("select v from private.matches where code = 'swift-otter'")[0][0]
    v, err = call(F, PLAY, 'swift-otter', 0, json.dumps(bad))
    check(err is not None and why in err and owner("select v from private.matches where code = 'swift-otter'")[0][0] == before, f'refused, and nothing changes: {str(bad)[:46]} ({err})')
for code, head, seat in (('Swift-Otter', {}, {}), ('one-two-three', {}, {}), ('swiftotter', {}, {}), ('swift-badger', [], {}), ('swift-badger', {'x': 'y' * 9000}, {}), ('swift-badger', {}, []), ('swift-badger', {}, {'x': 'y' * 13000})):
    v, err = call(F, START, code, json.dumps(head), json.dumps(seat))
    check(err is not None, f'no match from {code} {str(head)[:12]} {str(seat)[:12]} ({err})')
check(owner("select count(*) from private.matches where code = 'swift-badger'")[0][0] == 0, 'and none of those left anything behind')
owner("insert into private.blocked_words values ('rudeword') on conflict do nothing")
m, err = start(G, 'calm-badger', seat={'name': 'RudeWord'})
check(err is None and m['seats']['a']['name'] == 'Player', f'a rude name becomes Player ({err or m})')
m, err = play(G, 'calm-badger', 1, {'do': 'seat', 'id': 'a', 'data': {'name': 'A very long name indeed'}})
check(err is None and m['seats']['a']['name'] == 'A very long na', f'long names are cut ({err or m})')

raises('anon', START, 'permission denied', 'signed-out visitors can’t start a match', 'warm-otter', '{}', '{}')
raises('anon', PLAY, 'permission denied', 'or look at one', 'swift-otter', 0, '[]')
for t in ('matches', 'match_parts', 'match_rate'):
    raises(F, f'select count(*) from private.{t}', 'permission denied', f'players cannot read private.{t}')
raises(F, "select private.match_news('swift-otter', 0, null)", 'permission denied', 'or call what is behind it')

# Two players reach for the same thing, and for the last seat, at the same moment
import threading
start(F, 'quick-otter'); play(G, 'quick-otter', 0, {'do': 'sit', 'data': {'name': 'G'}, 'max': 2})
got = {}
def reach(who, i, do):
    with psycopg.connect(DSN + ' dbname=cork_test', autocommit=True) as c2, c2.transaction(), c2.cursor() as c:
        c.execute('set local role authenticated')
        c.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps({'sub': who, 'role': 'authenticated', 'is_anonymous': True}),))
        gate.wait()
        c.execute(PLAY, ('quick-otter', 0, json.dumps([do])))
        got[who, i] = c.fetchone()[0]['did'][0]
wins = []
for i in range(25):
    gate = threading.Barrier(2)
    ts = [threading.Thread(target=reach, args=(u, i, {'do': 'claim', 'id': f'r-{i}', 'data': {'by': u[:4]}})) for u in (F, G)]
    [t.start() for t in ts]; [t.join() for t in ts]
    wins.append((got.get((F, i)), got.get((G, i))))
check(all(sorted(w) == [False, True] for w in wins), f'when two reach at once, exactly one gets it, 25 times out of 25 ({sum(w[0] for w in wins)} to {sum(w[1] for w in wins)})')
check(owner("select v from private.matches where code = 'quick-otter'")[0][0] == 2 + 25, 'and each step counts once')

# Limits, forgetting and leaving
for i in range(45):
    v, err = play(H, f'{"abcdefghij"[i % 10] * 4}-{"klmno"[i // 10] * 4}')
check(v == {'missing': True} and owner('select misses from private.match_rate where user_id = %s', H)[0][0] == 45, f'a code that isn’t there says so ({v})')
check(play(H, 'swift-otter')[0] == {'missing': True}, 'after forty wrong codes in an hour, no code works')
check(play(F, 'swift-otter')[0].get('yours') == ['a', 'd'], 'which doesn’t bother anybody who is playing')
owner("update private.settings set test_clock = test_clock + interval '61 minutes'")
check('seats' in play(H, 'swift-otter')[0], 'an hour later they can try again')
play(F, 'swift-otter'); owner('update private.match_rate set n = 900 where user_id = %s', F)
raises(F, PLAY, 'too much at once', 'more than 900 calls a minute are refused', 'swift-otter', 0, '[]')
owner("update private.settings set test_clock = test_clock + interval '61 seconds'")
check(play(F, 'swift-otter')[1] is None, 'for a minute')
for i in range(40):
    start(H, f'happy-{"abcdefgh"[i % 8] * 3}{"stuvw"[i // 8] * 3}')
raises(H, START, 'a lot of new games', 'one player can start forty matches a day', 'happy-otter', '{}', '{}')
d, err = call(F, 'select public.my_data()')
check(err is None and [(x['code'], x['you']['name']) for x in d['games_with_friends'] if x['code'] == 'swift-otter'] == [('swift-otter', 'Bea'), ('swift-otter', 'Both')] and d['games_with_friends'][0]['game'] == 'trap', f"a player's download has their seats in it ({err or d['games_with_friends'][:2]})")
call(G, 'select public.delete_my_account()')
m, err = play(F, 'quick-otter')
check(err is None and list(m['seats']) == ['a'], f'deleting an account takes its seats out ({err or list(m["seats"])})')
owner("update private.settings set test_clock = test_clock + interval '20 days'")
play(F, 'swift-otter', 0, {'do': 'head', 'data': {'round': 2}})
owner("update private.settings set test_clock = test_clock + interval '11 days'")
start(F, 'fresh-otter')
check([x[0] for x in owner('select code from private.matches order by code')] == ['fresh-otter', 'swift-otter'], 'matches nobody touched for 30 days are gone, with everything in them')
check(owner("select count(*) from private.match_parts where code not in ('fresh-otter', 'swift-otter')")[0][0] == 0, 'and so are their seats')

# Beat My Daily: the players of a match see how each other did on the site's own dailies ---------------
P, Q, S, T = (str(uuid.uuid4()) for _ in range(4))
GUESTS |= {Q, S}
for u in (P, Q, S, T):
    owner('insert into auth.users (id, is_anonymous) values (%s, %s)', u, u in GUESTS)
owner('update private.settings set test_clock = null')
owner('delete from private.daily_puzzles where day between private.today() - 20 and private.today() + 1')
for i in range(-16, 1):
    add('red-herring', i, RH); add('knot', i, KN)
today = owner('select private.today()')[0][0]
day = lambda n: str(today + __import__('datetime').timedelta(days=n))
def guess(who, game, d, ws):
    v, err = call(who, 'select public.submit_guess(%s, %s, %s)', game, d, ws)
    assert err is None, err
    return v
def finish(who, game, d, slips=0):
    gs = RH if game == 'red-herring' else KN
    own = [[w for w in g[1] if sum(w in x[1] for x in gs) == 1] for g in gs]
    for i in range(slips): guess(who, game, d, [own[0][i // 2], own[1][0], own[2][0], own[3][i % 2]])
    if slips < 4:
        for _, ws in gs: guess(who, game, d, ws)
for who, n in ((P, -16), (P, -3), (P, 0)): finish(who, 'red-herring', day(n), 1)
DAILIES = 'select public.match_dailies(%s)'
start(P, 'loud-parrot', {'game': 'beat-my-daily', 'from': day(0)}, {'name': 'Pia'})
raises(Q, DAILIES, 'You aren’t in this game', 'only players of a match see how the others did', 'loud-parrot')
raises(Q, DAILIES, 'You aren’t in this game', 'and a match that isn’t there says the same', 'no-such')
play(Q, 'loud-parrot', 0, {'do': 'sit', 'data': {'name': 'Quin'}, 'max': 8})
finish(Q, 'red-herring', day(0), 2); finish(Q, 'knot', day(0), 4); guess(Q, 'red-herring', day(-1), RH[0][1])
v, err = call(P, DAILIES, 'loud-parrot')
check(err is None and v == [[day(0), 'knot', 'b', 'lost', 4], [day(0), 'red-herring', 'a', 'won', 1], [day(0), 'red-herring', 'b', 'won', 2]], f'both see every result since the match began, and nothing from before ({err or v})')
play(P, 'loud-parrot', 0, {'do': 'head', 'data': {'from': day(-15)}})
v, err = call(Q, DAILIES, 'loud-parrot')
check(err is None and min(x[0] for x in v) == day(-1), f'saying it began earlier opens up one day at most, for people west of here ({err or v})')
owner("update private.matches set made = made - interval '20 days', touched = touched - interval '2 days' where code = 'loud-parrot'")
v, err = call(Q, DAILIES, 'loud-parrot')
check(err is None and [x[0] for x in v if x[2] == 'a'] == [day(-3), day(0)], f'and never more than two weeks ({err or v})')
check(owner("select private.clock() - touched < interval '1 minute' from private.matches where code = 'loud-parrot'")[0][0], 'looking at it keeps it from being deleted')
play(Q, 'loud-parrot', 0, {'do': 'leave', 'id': 'b'})
v, err = call(P, DAILIES, 'loud-parrot')
check(err is None and all(x[2] == 'a' for x in v), f'whoever leaves takes their results with them ({err or v})')
raises('anon', DAILIES, 'permission denied', 'signed-out visitors see none of it', 'loud-parrot')
start(P, 'shy-parrot', {'game': 'trap'}, {'name': 'Pia'}); play(Q, 'shy-parrot', 0, {'do': 'sit', 'data': {'name': 'Quin'}, 'max': 2}, {'do': 'head', 'data': {'game': 'beat-my-daily'}})
raises(Q, DAILIES, 'You aren’t in this game', 'somebody in another kind of game can’t get at them, whatever they write in its head', 'shy-parrot')
owner("delete from private.matches where code = 'shy-parrot'")

# Tourist Trap ------------------------------------------------------------------------------
SET, SEE, TRY = 'select public.set_trap(%s, %s, %s::jsonb)', 'select public.see_trap(%s)', 'select public.try_trap(%s, %s::jsonb, %s)'
TB = {'kit': 3, 'picks': [[0, 1, 2, 3], [4, 5, 6, 7], [0, 2, 4, 6], [1, 3, 5, 7]], 'order': list(range(15, -1, -1)), 'bait': 9}
OK4 = [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15]]
v, err = call(P, SET, 'sly-badger', ' Pia ', json.dumps(TB))
check(err is None and v is True, f'a player sets a trap ({err or v})')
check(call(Q, SET, 'sly-badger', 'Quin', json.dumps(TB)) == (False, None) and call(Q, SET, 'loud-parrot', 'Quin', json.dumps(TB)) == (False, None), 'but not under two words that are taken, by a trap or a match')
check(start(Q, 'sly-badger') == (None, None), 'and no match goes under a trap’s two words')
for bad in ({}, [], None, {**TB, 'kit': 'x'}, {**TB, 'bait': 16}, {**TB, 'picks': TB['picks'][:3]}, {**TB, 'picks': [[0, 0, 1, 2]] + TB['picks'][1:]}, {**TB, 'order': [0] * 16}, {**TB, 'order': list(range(15))}, {**TB, 'picks': [['a', 1, 2, 3]] + TB['picks'][1:]}, {**TB, 'words': 'x' * 400}):
    raises(P, SET, 'That isn’t a trap', f'no trap from {json.dumps(bad)[:60]}', 'odd-badger', 'Pia', json.dumps(bad))
v, err = call('anon', SEE, 'sly-badger')
check(err is None and v == {'code': 'sly-badger', 'name': 'Pia', 'board': TB, 'yours': False, 'tries': 0, 'bit': 0, 'lost': 0, 'clean': 0, 'you': None}, f'anybody can look at a trap, signed in or not ({err or v})')
check(call('anon', SEE, 'no-badger') == (None, None), 'one that isn’t there is nothing')
raises('anon', TRY, 'permission denied', 'trying it takes at least a guest account', 'sly-badger', json.dumps(OK4), None)
v, err = call(Q, TRY, 'sly-badger', json.dumps([[0, 1, 2, 9], OK4[0], [4, 5, 9, 12]] + OK4[1:]), None)
check(err is None and v['you'] == {'won': True, 'mistakes': 2, 'bit': True, 'name': None} and (v['tries'], v['bit'], v['lost'], v['clean']) == (1, 1, 0, 0) and 'people' not in v, f'the database works out how it went ({err or v})')
v, err = call(Q, TRY, 'sly-badger', json.dumps(OK4), None)
check(err is None and v['you']['mistakes'] == 2 and v['tries'] == 1, f'only the first try counts ({err or v})')
v, err = call(Q, TRY, 'sly-badger', None, 'Quin')
check(err is None and v['you']['name'] == 'Quin', f'they can say who they were afterwards ({err or v})')
v, err = call(S, TRY, 'sly-badger', json.dumps([[0, 4, 8, 12], [1, 4, 8, 12], [2, 4, 8, 12], [3, 4, 8, 12]]), 'rudeword')
check(err is None and v['you'] == {'won': False, 'mistakes': 4, 'bit': False, 'name': None} and v['lost'] == 1, f'running out of guesses is a try too, and a rude name is left out ({err or v})')
for bad in ([], OK4[:3], [[0, 1, 2, 3]] * 4, OK4 + [[0, 1, 2, 4]], [[0, 1, 2]] + OK4[1:], [[0, 1, 2, 16]] + OK4, [[0, 0, 1, 2]] + OK4, [['x', 1, 2, 3]] + OK4, [[0, 4, 8, 12]] * 5, {'a': 1}, [1, 2, 3, 4], OK4[:3] + [[12, 13, 14, 3]]):
    raises(T, TRY, 'That isn’t a finished game', f'not a finished game: {json.dumps(bad)[:60]}', 'sly-badger', json.dumps(bad), None)
check(owner("select count(*) from private.trap_tries where code = 'sly-badger'")[0][0] == 2, 'and none of those is kept')
v, err = call(P, TRY, 'sly-badger', json.dumps(OK4), 'Pia')
check(err is None and v['tries'] == 2 and v['yours'] and v['you'] is None, f'the owner’s own try doesn’t count ({err or v})')
check(v['caught'] == {'0': 1, '1': 1, '2': 1, '3': 1, '4': 1, '8': 1, '9': 1, '12': 2} and [x['name'] for x in v['people']] == [None, 'Quin'], f'the owner sees which words caught people, and who came by ({v["caught"]} {v["people"]})')
call(T, SET, 'calm-badger', 'Tess', json.dumps(TB))
v, err = call(Q, TRY, 'calm-badger', json.dumps([[8, 9, 10, 0]] + OK4), None)
check(err is None and v['you'] == {'won': True, 'mistakes': 1, 'bit': False, 'name': None}, f'a bait that was in its own group when another word was wrong hasn’t caught anybody ({err or v})')
v, err = call(S, TRY, 'calm-badger', json.dumps([[8, 9, 0, 1]] + OK4), None)
check(err is None and v['you']['bit'], f'two words from one group and two from another could have been meant either way ({err or v})')
v, err = call(T, SEE, 'calm-badger')
check(err is None and v['caught'] == {'0': 2, '1': 1, '8': 1, '9': 1} and (v['tries'], v['bit']) == (2, 1), f'and only the words that were out of place are counted ({err or v})')
check(call(T, 'select public.drop_trap(%s)', 'calm-badger') == (True, None), 'its owner takes it down')
v, err = call(P, 'select public.my_games()')
check(err is None and [(x['code'], x['yours'], x['head']['game']) for x in v['matches']] == [('loud-parrot', ['a'], 'beat-my-daily')] and [(x['code'], x['tries'], x['bit']) for x in v['traps']] == [('sly-badger', 2, 1)] and 'board' not in v['traps'][0], f'a player’s list has their matches and their traps ({err or v})')
v, err = call(S, 'select public.my_games()')
check(err is None and v == {'matches': [], 'traps': []}, f'and nobody else’s ({err or v})')
raises('anon', 'select public.my_games()', 'permission denied', 'signed-out visitors have no list')
d, err = call(Q, 'select public.my_data()')
check(err is None and d['traps_tried'][0]['code'] == 'sly-badger' and call(P, 'select public.my_data()')[0]['traps_set'][0]['code'] == 'sly-badger', 'a player’s download has their traps and tries in it')
for t in ('traps', 'trap_tries'):
    raises(P, f'select count(*) from private.{t}', 'permission denied', f'players cannot read private.{t}')
check(call(Q, 'select public.drop_trap(%s)', 'sly-badger') == (False, None) and call(P, SEE, 'sly-badger')[0] is not None, 'only its owner can take a trap down')
for i in range(39):
    call(P, SET, f'silly-{"abcdefgh"[i % 8] * 3}{"stuvw"[i // 8] * 3}', 'Pia', json.dumps(TB))
raises(P, SET, 'a lot of traps', 'one player can set forty traps a day', 'silly-badger', 'Pia', json.dumps(TB))
call(S, 'select public.delete_my_account()')
check(call('anon', SEE, 'sly-badger')[0]['tries'] == 1, 'deleting an account takes its tries out')
owner("update private.traps set touched = touched - interval '29 days'"); call('anon', SEE, 'sly-badger'); owner("update private.traps set touched = touched - interval '2 days'")
call(Q, SET, 'new-badger', 'Quin', json.dumps(TB))
check([x[0] for x in owner('select code from private.traps order by code')] == ['new-badger', 'sly-badger'], 'traps nobody looked at for 30 days are gone')
check(call(P, 'select public.drop_trap(%s)', 'sly-badger') == (True, None) and call('anon', SEE, 'sly-badger') == (None, None) and owner("select count(*) from private.trap_tries where code = 'sly-badger'")[0][0] == 0, 'the owner can take one down, tries and all')

# --- telling people it's their turn --------------------------------------------------------
owner('delete from private.matches'); owner('delete from private.traps'); owner('delete from net.calls')
at('09:00:00', 1)
def later(seconds): owner('update private.settings set test_clock = test_clock + make_interval(secs => %s)', seconds)
def service(sql, *args):
    with db.transaction():
        with db.cursor() as c:
            c.execute('set local role service_role')
            c.execute(sql, args)
            return c.fetchone()[0]
def take(mail=False): return service('select public.take_messages(%s)', mail)
def told(who): return [(k, key, w, m) for k, key, w, m in owner('select kind, key, who, more from private.messages where user_id = %s order by id', who)]
def calls(): return owner('select count(*) from net.calls')[0][0]
F, G, H, I, J = (str(uuid.uuid4()) for _ in range(5))
GUESTS |= {F, G, H, J}
for u in (F, G, H, I, J): owner('insert into auth.users (id, is_anonymous) values (%s, %s)', u, u in GUESTS)
ADD, KEYS = 'select public.add_device(%s, %s, %s)', json.dumps({'p256dh': 'B' * 87, 'auth': 'a' * 22})
box = lambda n: f'https://fcm.googleapis.com/fcm/send/device-{n}-0123456789'
seat = lambda name, *rounds: {'name': name, 'rounds': list(rounds)}
rnd = lambda set_=0, st='', *oks: {'picks': [[], [], [], []], 'set': set_, 'st': st, 'guesses': [{'w': [], 'ok': o} for o in oks]}
def move(who, code, s, data): return call(who, 'select public.play_match(%s, 0, %s)', code, json.dumps([{'do': 'seat', 'id': s, 'data': data}]))
def begin(who, code, game, name): return call(who, 'select public.start_match(%s, %s, %s)', code, json.dumps({'game': game}), json.dumps({'name': name}))
def sit(who, code, name, n=2): return call(who, 'select public.play_match(%s, 0, %s)', code, json.dumps([{'do': 'sit', 'data': {'name': name}, 'max': n}]))
def look(who, code): return call(who, 'select public.play_match(%s, 0)', code)

begin(F, 'calm-otter', 'trap', 'Fay'); sit(G, 'calm-otter', 'Gus')
_, err = move(G, 'calm-otter', 'b', seat('Gus', rnd(5)))
check(err is None and told(F) == [] and calls() == 0 and owner('select count(*) from private.match_parts where seen is not null')[0][0] == 0, f'nothing is written down for somebody who hasn’t asked ({err})')
for kind, token, keys, why in (('web', 'https://example.com/push/0123456789', KEYS, 'an address that isn’t a browser’s'), ('web', 'http://fcm.googleapis.com/fcm/send/0123456789', KEYS, 'an unlocked address'),
                               ('web', 'https://fcm.googleapis.com.example.com/0123456789', KEYS, 'an address that only looks like one'), ('web', 'https://evil.com/?https://fcm.googleapis.com/0123', KEYS, 'an address with another one inside'),
                               ('web', box(1), None, 'no keys'), ('web', box(1), json.dumps({'p256dh': 'x', 'auth': 'y'}), 'bad keys'), ('fax', box(1), KEYS, 'a device we don’t know'), ('ios', 'https://fcm.googleapis.com/fcm/send/1234567', None, 'a web address for a phone')):
    raises(F, ADD, 'an address we can’t send to', f'refuses {why}', kind, token, keys)
raises('anon', ADD, 'permission denied', 'a device needs at least a guest account', 'web', box(1), KEYS)
v, err = call(F, ADD, 'web', box(1), KEYS)
check(err is None and v == {'key': None, 'mail': False, 'device': True, 'email': None}, f'a device can be added ({err or v})')
check(call(G, 'select public.my_messages(%s)', box(1))[0]['device'] is False and call('anon', 'select public.my_messages()')[0]['device'] is False, 'and it’s only theirs')
for f, args in (('take_messages', 'false'), ('drop_devices', "'{1}'"), ('push_keys', 'null')):
    raises(F, f'select public.{f}({args})', 'permission denied', f'players cannot call {f}'); raises('anon', f'select public.{f}({args})', 'permission denied', f'nor can visitors')

_, err = move(G, 'calm-otter', 'b', seat('Gus', rnd(5), rnd(9)))
check(err is None and told(F) == [('trap', '1', 'Gus', {'round': 1})] and calls() == 1, f'the other one’s trap is ready, and the sender is called ({err} {told(F)} {calls()})')
move(G, 'calm-otter', 'b', seat('Gus', rnd(5), rnd(9), rnd()))
check(len(told(F)) == 1 and calls() == 2, 'the same trap isn’t news twice')   # it's still waiting to be picked up, so the sender is called again
v = take()
check(len(v) == 1 and (v[0]['kind'], v[0]['game'], v[0]['code'], v[0]['who']) == ('trap', 'trap', 'calm-otter', 'Gus') and [(d['kind'], d['token'], d['keys']) for d in v[0]['devices']] == [('web', box(1), json.loads(KEYS))] and v[0]['email'] is None, f'the sender gets it with where to send it ({v})')
check(take() == [], 'and only once')
move(G, 'calm-otter', 'b', seat('Gus', rnd(5)))
check(calls() == 2, 'nothing due, nobody called')

look(F, 'calm-otter'); later(30)
n = calls(); move(G, 'calm-otter', 'b', seat('Gus', rnd(5, 'won', True, False, True, False, True, True)))
check(told(F)[-1] == ('won', '0', 'Gus', {'miss': 2}) and calls() == n, f'somebody who was on the page just now isn’t told straight away ({told(F)[-1]})')
later(20); look(F, 'calm-otter'); later(60)
check(take() == [], 'nor at all if they looked again')
move(G, 'calm-otter', 'b', seat('Gus', rnd(5, 'won'), rnd(7, 'lost', False, False, False, False)))
later(50); owner('select private.every_minute()')
v = take(); check([(x['kind'], x['more']) for x in v] == [('lost', {'miss': 4})] and calls() == n + 1, f'if they don’t, the next minute brings it ({v} {calls() - n})')
later(300); move(F, 'calm-otter', 'a', seat('Fay', rnd(3)))
check(told(G) == [], 'the other player hasn’t asked for any')
for bad in ({'name': 'Gus', 'rounds': 'x'}, {'name': 'Gus', 'rounds': [1, None, 'x', []]}, {'name': 'Gus', 'rounds': [{'set': {}, 'st': 7, 'guesses': 'x'}]}, {'name': 'Gus', 'rounds': [{'set': 'soon', 'st': 'won', 'guesses': {}}]}, {'name': 'Gus'}):
    _, err = move(G, 'calm-otter', 'b', bad); check(err is None, f'odd seats do no harm: {json.dumps(bad)[:60]} ({err})')
owner('delete from private.messages')

# sitting down
later(300)
begin(F, 'dim-otter', 'tongue-tied', 'Fay'); later(300); sit(G, 'dim-otter', 'rudeword')
check([x[:3] for x in told(F)] == [('joined', G, 'Player')], f'whoever began the game hears that somebody has joined, and a rude name is left out ({told(F)})')
begin(F, 'fat-otter', 'trap', 'Fay'); move(F, 'fat-otter', 'a', seat('Fay', rnd(3))); later(300); sit(G, 'fat-otter', 'Gus')
begin(F, 'big-otter', 'trap', 'Fay'); later(300); sit(G, 'big-otter', 'Gus')
begin(G, 'red-otter', 'hoodwinker', 'Gus'); sit(F, 'red-otter', 'Fay', 8); later(300); sit(H, 'red-otter', 'Hal', 8)
begin(F, 'old-otter', 'tongue-tied', 'Fay'); sit(F, 'old-otter', 'Fay too')
check([x[0] for x in owner("select code from private.messages where kind = 'joined' order by id")] == ['dim-otter', 'big-otter'], 'but not when there’s a trap for them already, not the other guests, and not when it’s the same person')
owner('delete from private.messages')

# the dailies
for g, x in (('red-herring', RH), ('knot', KN)):
    for k in range(3): owner('insert into private.daily_puzzles (game, day, groups, board) values (%s, private.today() + %s, %s, %s) on conflict do nothing', g, k, groups_json(x), board_of(x))
begin(F, 'wet-otter', 'beat-my-daily', 'Fay'); sit(G, 'wet-otter', 'Gus', 8); sit(H, 'wet-otter', 'Hal', 8); call(H, ADD, 'web', box(2), KEYS); later(600); owner('delete from private.messages')
def solve(who, game, gs, k=0):
    day = owner('select private.today() + %s', k)[0][0]
    for _, ws in gs: v, err = call(who, 'select public.submit_guess(%s, %s, %s)', game, day, ws)
    return v, err
KN2 = [['', ['CANARY', 'EAGLE', 'WREN', 'HERON']], ['', ['EAGLE', 'IRON', 'PUTT', 'BOGEY']], ['', ['IRON', 'COPPER', 'ZINC', 'TIN']], ['', ['COPPER', 'CANARY', 'MAUVE', 'CRIMSON']]]
v, err = solve(G, 'knot', KN2); day = owner('select private.today()::text')[0][0]
check(err is None and v['status'] == 'won' and [told(u) for u in (F, H, G)] == [[('daily', day, 'Gus', {'puzzle': 'knot'})]] * 2 + [[]] and calls() > 0, f'when somebody finishes a daily, the others in their game hear ({err} {told(F)} {told(H)})')
solve(G, 'red-herring', RH)
check(len(told(F)) == 1, 'once a day'); solve(F, 'knot', KN2)
check([x['devices'][0]['token'] for x in take()] == [box(2)], 'not if they’ve played it themselves since')
later(86400); solve(H, 'red-herring', RH); check([x[:3] for x in told(F)][1:] == [('daily', owner('select private.today()::text')[0][0], 'Hal')], f'and again the next day ({told(F)})')
owner('delete from private.messages'); old = owner('select private.first_open_day() - 1')[0][0]
owner('insert into private.daily_puzzles (game, day, groups, board) values (%s, %s, %s, %s) on conflict do nothing', 'red-herring', old, groups_json(RH), board_of(RH))
for _, ws in RH: call(G, 'select public.submit_guess(%s, %s, %s)', 'red-herring', old, ws)
check(told(F) == [], 'an old daily isn’t news')

# Tourist Trap
call(F, SET, 'sad-otter', 'Fay', json.dumps(TB)); later(300)
call(G, TRY, 'sad-otter', json.dumps([[0, 4, 8, 12], [1, 4, 8, 12], [2, 4, 8, 12], [3, 4, 8, 12]]), 'Gus')
check(told(F) == [('tried', 'first', 'Gus', {'n': 1, 'lost': True})], f'the first person in a trap ({told(F)})')
for u in (H, I, J): call(u, TRY, 'sad-otter', json.dumps(OK4), None)
check([(x[0], x[2], x[3]) for x in told(F)[1:]] == [('tried', 'Somebody', {'n': 2, 'lost': False})], f'then at most once in six hours ({told(F)})')
take(); owner('delete from private.messages'); later(5)
call(B, TRY, 'sad-otter', json.dumps(OK4), None); later(21600); call(C, TRY, 'sad-otter', json.dumps(OK4), None); later(2); call(F, SEE, 'sad-otter')
check(len(told(F)) >= 1 and take() == [], 'and not if they’ve looked at it since')
owner('delete from private.messages')

# by email
MAIL, WHO = 'select public.set_email(%s)', 'select public.my_messages()'
raises(G, MAIL, 'can’t send emails', 'no email address is taken while emails can’t be sent', 'gus@example.com'); take(True)
for bad in ('gus', 'gus@', '@example.com', 'gus@example', 'a b@example.com', 'gus@example.com, hal@example.com', '<gus@example.com>', 'x' * 250 + '@example.com'):
    raises(G, MAIL, 'doesn’t look like an email address', f'refuses {bad[:40]}', bad)
raises('anon', MAIL, 'permission denied', 'an email address needs at least a guest account', 'gus@example.com')
n = calls(); v, err = call(G, MAIL, ' Gus@Example.com ')
check(err is None and v['email'] == {'to': 'gus@example.com', 'ok': False} and calls() == n + 1, f'an address has to say yes first ({err or v})')
v = take(True); key = v[0]['email']['key'] if v else None
check(len(v) == 1 and v[0]['kind'] == 'confirm' and v[0]['email']['to'] == 'gus@example.com' and v[0]['email']['pass'] is None and v[0]['devices'] == [], f'so it’s asked ({v})')
move(F, 'calm-otter', 'a', seat('Fay', rnd(3), rnd(4))); check(told(G)[1:] == [], 'and nothing else goes there until then')
check(call('anon', 'select public.answer_email(%s, true)', str(uuid.uuid4()))[0]['found'] is False, 'a made-up key does nothing')
v, err = call('anon', 'select public.answer_email(%s, true)', key); check(err is None and v == {'found': True, 'to': 'g…@example.com'} and call(G, WHO)[0]['email']['ok'], f'the link in the email says yes, in any browser ({err or v})')
later(300); move(F, 'calm-otter', 'a', seat('Fay', rnd(3), rnd(4), rnd(5)))
check(take(True) == [], 'an email waits a few minutes'); later(200); v = take(True)
check([(x['kind'], x['email']['to'], x['email']['key'] == key, bool(x['email']['pass']), x['devices']) for x in v] == [('trap', 'gus@example.com', True, True, [])], f'then it goes ({v})'); ps = v[0]['email']['pass']
move(F, 'calm-otter', 'a', seat('Fay', rnd(3), rnd(4), rnd(5), rnd(6))); later(30); look(G, 'calm-otter'); later(200); check(take(True) == [], 'unless they’ve seen it by then')
move(F, 'calm-otter', 'a', seat('Fay', rnd(3), rnd(4), rnd(5), rnd(6), rnd(7))); later(300); check([bool(x['email']) for x in take(False)] == [False] and take(True) == [], 'or emails can’t be sent')
take(True)
# the pass
v, err = call(J, 'select public.use_pass(%s, %s)', 'calm-otter', str(uuid.uuid4())); check(v is False, 'a made-up pass opens nothing')
check(call(J, 'select public.use_pass(%s, %s)', 'dim-otter', ps)[0] is False, 'nor does one for another game'); raises('anon', 'select public.use_pass(%s, %s)', 'permission denied', 'using a pass takes at least a guest account', 'calm-otter', ps)
check(call(G, 'select public.use_pass(%s, %s)', 'calm-otter', ps)[0] is True and look(G, 'calm-otter')[0]['yours'] == ['b'], 'in the browser they play in, it changes nothing')
v, err = call(J, 'select public.use_pass(%s, %s)', 'calm-otter', ps)
check(v is True and look(J, 'calm-otter')[0]['yours'] == ['b'] and look(G, 'calm-otter')[0]['yours'] == [] and look(G, 'dim-otter')[0]['yours'] == ['b'], f'in another one it brings that seat over, and no other ({err or v})')
check(call(J, WHO)[0]['email'] == {'to': 'gus@example.com', 'ok': True} and call(G, WHO)[0]['email']['ok'], 'and the emails come along')
later(300); move(F, 'calm-otter', 'a', seat('Fay', *[rnd(9)] * 7)); later(200); v = take(True); check(len(v) == 2 and {x['email']['pass'] for x in v} == {ps} and len(told(J)) >= 2, f'the next one goes there from the new browser ({len(v)})')
check(call(J, 'select public.use_pass(%s, %s)', 'calm-otter', ps)[0] is True, 'and the same link goes on working')
call(I, SET, 'mad-otter', 'Ida', json.dumps(TB)); owner("insert into private.passes (user_id, code, made) values (%s, 'mad-otter', private.clock())", I); tp = owner("select key from private.passes where code = 'mad-otter'")[0][0]
check(call(J, 'select public.use_pass(%s, %s)', 'mad-otter', str(tp))[0] is True and call(J, SEE, 'mad-otter')[0]['yours'], 'a trap can be brought over too')
owner("update private.passes set made = made - interval '41 days' where code = 'calm-otter'"); check(call(H, 'select public.use_pass(%s, %s)', 'calm-otter', ps)[0] is False, 'an old pass has run out')
# limits
GUESTS -= {I}; owner('delete from private.messages')
def mail_as(who, email, own):
    with db.transaction():
        with db.cursor() as c:
            c.execute('set local role authenticated'); c.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps({'sub': who, 'role': 'authenticated', 'is_anonymous': False, 'email': own}),)); c.execute(MAIL, (email,)); return c.fetchone()[0]
v = mail_as(I, 'ida@example.com', 'Ida@example.com'); check(v['email'] == {'to': 'ida@example.com', 'ok': True} and told(I) == [], f'the address they sign in with needn’t say yes ({v})')
v = mail_as(I, 'other@example.com', 'ida@example.com'); check(v['email'] == {'to': 'other@example.com', 'ok': False}, 'another one does')
call(I, MAIL, 'more@example.com'); call(I, MAIL, 'evenmore@example.com'); raises(I, MAIL, 'a lot of emails', 'three new addresses a day', 'toomany@example.com')
for u in (F, H): call(u, MAIL, 'victim@example.com')
call(G, MAIL, 'victim@example.com'); raises(J, MAIL, 'a lot of emails', 'and nobody can pester an address', 'victim@example.com')
owner("insert into private.messages (user_id, code, game, kind, key, who, made) select %s, '', '', 'confirm', 'x' || g, '', private.clock() from generate_series(1, 40) g", G); raises(J, MAIL, 'a lot of emails', 'or send hundreds', 'new@example.com')
owner('delete from private.messages'); owner('delete from private.mailboxes'); owner("insert into private.mailboxes (user_id, email, ok, asked) values (%s, 'fay@example.com', true, private.clock())", F)
call(F, 'select public.drop_device(%s)', box(1))
for k in range(12): owner("select private.tell(%s, 'calm-otter', 'trap', 'trap', %s, 'Gus')", F, f'n{k}')
later(300); v = take(True); check(sum(1 for x in v if x['email']) == 8, f'eight emails a day to one person ({sum(1 for x in v if x["email"])})')
owner('update private.settings set mails_a_day = 10'); owner("insert into private.mailboxes (user_id, email, ok, asked) values (%s, 'gus@example.com', true, private.clock())", G)
for k in range(5): owner("select private.tell(%s, 'dim-otter', 'tongue-tied', 'joined', %s, 'Fay')", G, f'n{k}')
later(300); v = take(True); check(sum(1 for x in v if x['email']) == 2, f'and only so many altogether ({sum(1 for x in v if x["email"])})'); owner('update private.settings set mails_a_day = 70')
owner('delete from private.messages')
for k in range(45): owner("select private.tell(%s, 'calm-otter', 'trap', 'trap', %s, 'Gus')", F, f'm{k}')
check(len(told(F)) == 40, 'forty messages a day is plenty')
# stopping
fk = owner('select key from private.mailboxes where user_id = %s', F)[0][0]; look(F, 'calm-otter'); check(owner("select seen is not null from private.match_parts where user_id = %s and code = 'calm-otter'", F) == [(True,)], '(we know when they last looked)')
v, err = call('anon', 'select public.answer_email(%s, false)', str(fk)); check(err is None and v['found'] and call(F, WHO)[0]['email'] is None and told(F) == [], f'the link in an email stops them ({err or v})')
check(owner('select count(*) from private.match_parts where user_id = %s and seen is not null', F)[0][0] == 0 and owner('select count(*) from private.passes where user_id = %s', F)[0][0] == 0, 'and we forget the rest')
call(G, MAIL, None); check(call(G, WHO)[0]['email'] is None, 'so does the page')
# devices
for k in range(10): call(F, ADD, 'web', box(f'f{k}'), KEYS); later(1)
check(owner('select count(*), min(token) from private.devices where user_id = %s', F)[0] == (8, box('f2')), 'eight devices at most, the newest ones')
call(G, ADD, 'web', box('f9'), KEYS); check(owner('select user_id::text from private.devices where token = %s', box('f9')) == [(G,)], 'a browser that changes hands goes with whoever uses it now')
check(call('anon', 'select public.renew_device(%s, %s, %s)', box('f9'), box('new'), KEYS)[0] is True and call('anon', 'select public.renew_device(%s, %s, %s)', box('f9'), box('newer'), KEYS)[0] is False and call('anon', 'select public.renew_device(%s, %s, %s)', box('new'), 'https://example.com/0123456789', KEYS)[0] is False, 'a browser can say it has a new address')
i = owner('select id from private.devices where token = %s', box('new'))[0][0]; owner('select public.drop_devices(array[%s]::bigint[])', i); check(owner('select count(*) from private.devices where user_id = %s', G)[0][0] == 0, 'the sender takes out devices that are gone')
v = service('select public.push_keys(null)'); check(v is None, 'no key yet'); K1, K2 = ({'public': x * 87, 'secret': {'d': x}} for x in 'AB')
check(service('select public.push_keys(%s)', json.dumps(K1)) == K1 and service('select public.push_keys(%s)', json.dumps(K2)) == K1 and call('anon', WHO)[0]['key'] == 'A' * 87, 'the first key the sender makes is the one that stays, and pages get the public half')
d, err = call(F, 'select public.my_data()'); check(err is None and len(d['messages']['devices']) == 7 and d['messages']['email'] is None, f'a player’s download has it in it ({err})')
# whatever breaks, the game goes on
owner('alter schema net rename to net_away'); _, err = move(J, 'calm-otter', 'b', seat('Gus', *[rnd(5)] * 9)); later(200); begin(F, 'raw-otter', 'tongue-tied', 'Fay'); later(200); _, e2 = sit(H, 'raw-otter', 'Hal')
check(err is None and e2 is None and len([x for x in told(F) if x[0] == 'joined']) == 1, f'a sender that can’t be called never gets in the way ({err} {e2})'); owner('alter schema net_away rename to net')
check(owner('select command from cron.job') == [('select private.every_minute()',)], 'and the clock is set')
owner("insert into private.mailboxes (user_id, email, ok, asked) values (%s, 'h@example.com', false, private.clock())", H)
owner("update private.settings set test_clock = date_trunc('hour', test_clock) + interval '8 days 17 minutes'"); owner('select private.every_minute()')
check(owner('select (select count(*) from private.messages), (select count(*) from private.mailboxes)')[0] == (0, 0), 'old messages go, and addresses that never said yes')
call(F, 'select public.delete_my_account()'); check(owner('select count(*) from private.devices where user_id = %s', F)[0][0] == 0, 'deleting an account takes its devices out')
for t in ('devices', 'mailboxes', 'messages', 'passes', 'push_key'): raises(G, f'select count(*) from private.{t}', 'permission denied', f'players cannot read private.{t}')

print('\nAll database checks passed.' if not fails else f'\n{len(fails)} FAILED')
sys.exit(1 if fails else 0)
