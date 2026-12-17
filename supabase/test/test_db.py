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
owner("insert into private.blocked_words values ('rude')")
raises(B, 'select public.set_display_name(%s)', 'different name', 'blocked words are refused', 'Very Rude 1')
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

print('\nAll database checks passed.' if not fails else f'\n{len(fails)} FAILED')
sys.exit(1 if fails else 0)
