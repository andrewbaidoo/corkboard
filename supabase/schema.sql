-- Corkboard: accounts, daily puzzles checked on the server, and leaderboards.
--
-- Run this whole file in the Supabase SQL editor. It is safe to run again after changes.
-- The daily puzzles' answers live in the private schema, which the site can't read. The site
-- reaches them only through the functions in public, which check each guess on the server and
-- send back only what the board may show. Daily puzzles are loaded separately and never kept
-- in this public repository.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Settings: the day puzzle No. 1 goes out.
create table if not exists private.settings (
  id boolean primary key default true check (id),
  launch_day date not null
);
insert into private.settings (launch_day) values (date '2027-01-01') on conflict (id) do nothing;
alter table private.settings enable row level security;   -- no policies: only the database owner reads private tables
-- Fair play: a solve quicker than min_solve_seconds from opening the puzzle is faster than anyone could read
-- the cards, so it stays off the leaderboards; guesses_per_minute caps how fast one account can send guesses.
-- test_clock stands in for the time in tests. It is always empty on the live database.
alter table private.settings add column if not exists min_solve_seconds int not null default 15;
alter table private.settings add column if not exists guesses_per_minute int not null default 30;
alter table private.settings add column if not exists test_clock timestamptz;

create or replace function private.clock() returns timestamptz
language sql stable set search_path = '' as $$ select coalesce((select test_clock from private.settings), now()) $$;

create or replace function private.today() returns date
language sql stable set search_path = '' as $$ select (private.clock() at time zone 'utc')::date $$;

-- Everyone plays the puzzle for their own date. So a day's puzzle opens when that date begins in the first
-- time zone (UTC+14), and it counts for the leaderboards until the date ends in the last one (UTC-12).
create or replace function private.first_open_day() returns date
language sql stable set search_path = '' as $$ select ((private.clock() at time zone 'utc') - interval '12 hours')::date $$;
create or replace function private.last_open_day() returns date
language sql stable set search_path = '' as $$ select ((private.clock() at time zone 'utc') + interval '14 hours')::date $$;

create or replace function private.number(p_day date) returns int
language sql stable set search_path = '' as $$ select p_day - launch_day + 1 from private.settings $$;

-- Daily puzzles ----------------------------------------------------------------------------
create table if not exists private.daily_puzzles (
  game text not null check (game in ('red-herring', 'knot', 'thread-the-needle', 'running-stitch')),
  day date not null,
  -- [{"name": "...", "words": ["A", "B", "C", "D"]}, ... x4]: easiest first (Hoodwink), in loop order (Knot), or with each
  -- group's words in its order (Running Stitch). Thread the Needle has {"thread": [nine words in thread order],
  -- "joins": [["A", "B"], ...]}, every other pair of its cards that makes a word, all of which the game accepts.
  groups jsonb not null,
  board text[] not null,   -- the starting order of the cards; a thread's first card comes first
  primary key (game, day)
);
-- The games it takes, again for a database made before Thread the Needle and Running Stitch had dailies.
alter table private.daily_puzzles drop constraint if exists daily_puzzles_game_check;
alter table private.daily_puzzles add constraint daily_puzzles_game_check check (game in ('red-herring', 'knot', 'thread-the-needle', 'running-stitch'));
alter table private.daily_puzzles enable row level security;
-- Each game counts its dailies from its own first one: Hoodwink and Knot from the launch, the games that came
-- later from the day their dailies began.
create or replace function private.number(p_game text, p_day date) returns int
language sql stable set search_path = '' as $$
  select p_day - case when p_game in ('red-herring', 'knot') then launch_day
                      else coalesce((select min(day) from private.daily_puzzles where game = p_game), launch_day) end + 1
  from private.settings
$$;

create or replace function private.check_puzzle() returns trigger
language plpgsql set search_path = '' as $$
declare
  ws text[];
  n int;
begin
  if new.game = 'thread-the-needle' then
    if jsonb_typeof(new.groups) <> 'object' or jsonb_typeof(new.groups -> 'thread') <> 'array'
       or jsonb_array_length(new.groups -> 'thread') <> 9 or jsonb_typeof(new.groups -> 'joins') <> 'array' then
      raise exception 'A thread needs nine words and a list of its other joins';
    end if;
    ws := array(select w from jsonb_array_elements_text(new.groups -> 'thread') w);
    if exists (select 1 from unnest(ws) w where w <> upper(w) or w = '') then
      raise exception 'Words must be in capitals';
    end if;
    if (select count(distinct w) from unnest(ws) w) <> 9 then
      raise exception 'A thread needs nine different words';
    end if;
    if exists (select 1 from jsonb_array_elements(new.groups -> 'joins') j
               where jsonb_typeof(j) <> 'array' or jsonb_array_length(j) <> 2 or j ->> 0 = j ->> 1
                  or not (j ->> 0 = any (ws)) or not (j ->> 1 = any (ws))
                  or exists (select 1 from generate_series(1, 8) i where ws[i] = j ->> 0 and ws[i + 1] = j ->> 1)) then
      raise exception 'Each other join must be two different words of the thread, and not one of its own pairs';
    end if;
    if new.board[1] is distinct from ws[1]
       or (select array_agg(w order by w) from unnest(new.board) w) is distinct from (select array_agg(w order by w) from unnest(ws) w) then
      raise exception 'The board must start with the thread''s first word and hold each word once';
    end if;
    return new;
  end if;
  if jsonb_typeof(new.groups) <> 'array' or jsonb_array_length(new.groups) <> 4 then
    raise exception 'A puzzle needs 4 groups';
  end if;
  if exists (select 1 from jsonb_array_elements(new.groups) g
             where coalesce(g ->> 'name', '') = '' or jsonb_typeof(g -> 'words') <> 'array' or jsonb_array_length(g -> 'words') <> 4) then
    raise exception 'Each group needs a name and 4 words';
  end if;
  ws := array(select w from jsonb_array_elements(new.groups) g, jsonb_array_elements_text(g -> 'words') w);
  if exists (select 1 from unnest(ws) w where w <> upper(w)) then
    raise exception 'Words must be in capitals';
  end if;
  n := (select count(distinct w) from unnest(ws) w);
  if new.game in ('red-herring', 'running-stitch') and n <> 16 then
    raise exception 'This game needs 16 different words';
  end if;
  if new.game = 'knot' then
    if n <> 12 then
      raise exception 'Knot needs 12 different words';
    end if;
    for k in 0..3 loop
      if (select count(*) from jsonb_array_elements_text(new.groups -> k -> 'words') a
          where new.groups -> ((k + 1) % 4) -> 'words' ? a) <> 1 then
        raise exception 'Knot groups % and % must share exactly one word', k + 1, (k + 1) % 4 + 1;
      end if;
    end loop;
    if exists (select 1 from jsonb_array_elements_text(new.groups -> 0 -> 'words') a where new.groups -> 2 -> 'words' ? a)
       or exists (select 1 from jsonb_array_elements_text(new.groups -> 1 -> 'words') a where new.groups -> 3 -> 'words' ? a) then
      raise exception 'Opposite Knot groups must not share a word';
    end if;
  end if;
  if (select array_agg(w order by w) from unnest(new.board) w)
     is distinct from (select array_agg(distinct w order by w) from unnest(ws) w) then
    raise exception 'The board must hold each word exactly once';
  end if;
  return new;
end $$;

drop trigger if exists check_puzzle on private.daily_puzzles;
create trigger check_puzzle before insert or update on private.daily_puzzles
  for each row execute function private.check_puzzle();

-- Display names ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (display_name ~ '^[A-Za-z0-9][A-Za-z0-9 ._-]{1,22}[A-Za-z0-9]$'),
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_name_key on public.profiles (lower(display_name));
alter table public.profiles add column if not exists hidden boolean not null default false;   -- hidden players stay off the leaderboards
alter table public.profiles enable row level security;
drop policy if exists "Names are public" on public.profiles;
create policy "Names are public" on public.profiles for select to anon, authenticated using (true);
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;

-- Words a display name may not contain. The list itself is loaded separately and isn't kept in this repository.
-- Most words count anywhere in a name, even split up by spaces, dots, dashes or underscores, or spelt with digits
-- for letters (0 o, 1 i, 3 e, 4 a, 5 s, 7 t). A word marked whole_word, usually a short one, counts only as a word
-- of its own, so it doesn't catch an innocent name such as Dickens or Badminton.
create table if not exists private.blocked_words (word text primary key check (word = lower(word)));
alter table private.blocked_words add column if not exists whole_word boolean not null default false;
alter table private.blocked_words enable row level security;

create or replace function private.name_blocked(p_name text) returns boolean
language sql stable set search_path = '' as $$
  with n as (   -- BigDog becomes big dog, then digits are read as letters
    select translate(lower(regexp_replace(p_name, '([a-z])([A-Z])', '\1 \2', 'g')), '013457', 'oieast') as s
  )
  select exists (
    select 1 from private.blocked_words b, n
    where case when b.whole_word then b.word = any (regexp_split_to_array(n.s, '[^a-z]+'))
               else position(b.word in regexp_replace(n.s, '[^a-z]', '', 'g')) > 0 end)
$$;

create or replace function private.random_name() returns text
language sql volatile set search_path = '' as $$
  select (array['Amber', 'Brisk', 'Clever', 'Dapper', 'Eager', 'Frosty', 'Gentle', 'Hidden', 'Jolly', 'Keen',
                'Lucky', 'Mellow', 'Nimble', 'Quiet', 'Rapid', 'Sly', 'Swift', 'Tidy', 'Witty', 'Zesty'])[1 + floor(random() * 20)::int]
      || ' ' ||
         (array['Heron', 'Badger', 'Otter', 'Falcon', 'Fox', 'Hare', 'Owl', 'Robin', 'Wren', 'Lynx',
                'Puffin', 'Stoat', 'Marten', 'Plover', 'Kestrel', 'Weasel', 'Beaver', 'Magpie', 'Raven', 'Finch'])[1 + floor(random() * 20)::int]
      || ' ' || (10 + floor(random() * 90)::int)::text
$$;

-- Results ----------------------------------------------------------------------------------
create table if not exists public.plays (
  user_id uuid not null references auth.users (id) on delete cascade,
  game text not null,
  day date not null,
  ranked boolean not null,                    -- played on its own day, so it counts on the leaderboard
  status text not null default 'play' check (status in ('play', 'won', 'lost')),
  mistakes smallint not null default 0,
  solved smallint[] not null default '{}',    -- group numbers found, in order
  guesses jsonb not null default '[]',        -- one row of share-grid cells per guess
  wrong text[] not null default '{}',         -- wrong guesses, so a repeat costs nothing
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key (user_id, game, day),
  foreign key (game, day) references private.daily_puzzles (game, day) on delete cascade
);
create index if not exists plays_by_puzzle on public.plays (game, day, status) where ranked;
-- Set when a result is kept off the leaderboards: too_fast (solved quicker than anyone could) or removed (by hand).
alter table public.plays add column if not exists flag text check (flag in ('too_fast', 'removed'));
-- Thread the Needle: the cards on the thread so far, in thread order (empty until the first move).
-- Its guesses are [card, 1 threaded | 2 threaded then unpicked | 0 made no word], and wrong holds "END>CARD" pairs.
alter table public.plays add column if not exists thread text[] not null default '{}';
alter table public.plays enable row level security;
drop policy if exists "Players see their own results" on public.plays;
create policy "Players see their own results" on public.plays for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.plays from anon, authenticated;
grant select on public.plays to authenticated;

-- When each player first opened each daily, so a solve is timed from the moment the cards arrived.
create table if not exists private.opens (
  user_id uuid not null references auth.users (id) on delete cascade,
  game text not null,
  day date not null,
  opened_at timestamptz not null,
  primary key (user_id, game, day)
);
alter table private.opens enable row level security;

-- How many guesses each player has sent in the current minute.
create table if not exists private.guess_rate (
  user_id uuid primary key references auth.users (id) on delete cascade,
  window_start timestamptz not null,
  n int not null
);
alter table private.guess_rate enable row level security;

-- Practice progress (the open puzzle archive), kept so it follows a player between devices.
create table if not exists public.saves (
  user_id uuid not null references auth.users (id) on delete cascade,
  game text not null check (game in ('red-herring', 'knot', 'thread-the-needle', 'running-stitch')),
  data jsonb not null check (pg_column_size(data) < 200000),
  updated_at timestamptz not null default now(),
  primary key (user_id, game)
);
-- The games it takes, again for a database made before a game joined (Thread the Needle and Running Stitch, December 2026).
alter table public.saves drop constraint if exists saves_game_check;
alter table public.saves add constraint saves_game_check check (game in ('red-herring', 'knot', 'thread-the-needle', 'running-stitch'));
alter table public.saves enable row level security;
drop policy if exists "Players keep their own saves" on public.saves;
create policy "Players keep their own saves" on public.saves for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.saves from anon, authenticated;
grant select, insert, update, delete on public.saves to authenticated;

-- The board as a player sees it ------------------------------------------------------------
-- Thread the Needle: does card b make a word after card a? Either the thread's own pair or one of its other joins.
create or replace function private.joins(p_groups jsonb, a text, b text) returns boolean
language sql immutable set search_path = '' as $$
  select exists (select 1 from generate_series(0, 7) i where p_groups -> 'thread' ->> i = a and p_groups -> 'thread' ->> (i + 1) = b)
      or exists (select 1 from jsonb_array_elements(p_groups -> 'joins') j where j ->> 0 = a and j ->> 1 = b)
$$;

-- Cards stay while any of their groups is unsolved; in Knot a card in a solved group that is
-- still needed for its second group is "tied". A thread shows its cards so far, the loose cards,
-- and whether any loose card can still go on.
create or replace function private.state(p_game text, p_day date, p_uid uuid, p_result text default null)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  pz private.daily_puzzles;
  pl public.plays;
  solved smallint[] := '{}';
  board text[];
  tied text[];
  th text[];
  out jsonb;
begin
  select * into pz from private.daily_puzzles where game = p_game and day = p_day;
  select * into pl from public.plays where user_id = p_uid and game = p_game and day = p_day;
  if p_game = 'thread-the-needle' then
    th := case when cardinality(pl.thread) > 0 then pl.thread else array[pz.groups -> 'thread' ->> 0] end;
    board := array(select w from unnest(pz.board) with ordinality b(w, n) where not (w = any (th)) order by n);
    out := jsonb_build_object(
      'game', p_game,
      'day', p_day,
      'number', private.number(p_game, p_day),
      'ranked', coalesce(pl.ranked, p_day >= private.first_open_day()),
      'flag', pl.flag,
      'status', coalesce(pl.status, 'play'),
      'mistakes', coalesce(pl.mistakes, 0),
      'thread', to_jsonb(th),
      'board', to_jsonb(board),
      'stuck', cardinality(board) > 0 and not exists (select 1 from unnest(board) w where private.joins(pz.groups, th[cardinality(th)], w)),
      'wrong', to_jsonb(coalesce(pl.wrong, '{}'::text[])));
    if pl.status in ('won', 'lost') then
      out := out || jsonb_build_object('groups', jsonb_build_object('thread', pz.groups -> 'thread'), 'grid', pl.guesses);
    end if;
    if p_result is not null then
      out := out || jsonb_build_object('result', p_result);
    end if;
    return out;
  end if;
  if pl.user_id is not null then
    solved := pl.solved;
  end if;
  board := array(select w from unnest(pz.board) with ordinality b(w, n)
                 where exists (select 1 from generate_series(0, 3) k where not (k = any (solved)) and pz.groups -> k -> 'words' ? w)
                 order by n);
  tied := array(select w from unnest(board) w where exists (select 1 from unnest(solved) k where pz.groups -> k -> 'words' ? w));
  out := jsonb_build_object(
    'game', p_game,
    'day', p_day,
    'number', private.number(p_game, p_day),
    'ranked', coalesce(pl.ranked, p_day >= private.first_open_day()),
    'flag', pl.flag,
    'status', coalesce(pl.status, 'play'),
    'mistakes', coalesce(pl.mistakes, 0),
    'board', to_jsonb(board),
    'tied', to_jsonb(tied),
    'solved', coalesce((select jsonb_agg(jsonb_build_object('i', k, 'name', pz.groups -> k ->> 'name', 'words', pz.groups -> k -> 'words') order by o)
                        from unnest(solved) with ordinality s(k, o)), '[]'::jsonb),
    'wrong', to_jsonb(coalesce(pl.wrong, '{}'::text[])));
  if pl.status in ('won', 'lost') then
    out := out || jsonb_build_object('groups', pz.groups, 'grid', pl.guesses);
  end if;
  if p_result is not null then
    out := out || jsonb_build_object('result', p_result);
  end if;
  return out;
end $$;

-- What the site calls ----------------------------------------------------------------------
-- Today's (or an earlier day's) puzzle, with this player's progress. A day's puzzle is out once that date has
-- begun somewhere in the world. The first time a player opens it is noted, to time their solve.
create or replace function public.get_daily(p_game text, p_day date) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_day > private.last_open_day() then
    raise exception 'That puzzle isn''t out yet';
  end if;
  if not exists (select 1 from private.daily_puzzles where game = p_game and day = p_day) then
    return null;
  end if;
  if auth.uid() is not null then
    insert into private.opens (user_id, game, day, opened_at) values (auth.uid(), p_game, p_day, private.clock())
    on conflict do nothing;
  end if;
  return private.state(p_game, p_day, auth.uid());
end $$;

-- The days with a daily puzzle so far, and how this player did on each.
create or replace function public.daily_days(p_game text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'number', private.number(p_game, d.day),
                                               'status', coalesce(pl.status, 'new'), 'mistakes', pl.mistakes) order by d.day desc), '[]'::jsonb)
  from private.daily_puzzles d
  left join public.plays pl on pl.game = d.game and pl.day = d.day and pl.user_id = auth.uid()
  where d.game = p_game and d.day <= private.last_open_day() and d.day >= (select launch_day from private.settings)
$$;

-- Thread the Needle's move: one card onto the end of the thread, or "-" to unpick the last card.
-- Any card that makes a word with the end goes on, right or wrong. A card that makes no word costs a pin
-- and stays put; unpicking costs a pin for each card taken off. Results: threaded, wrong, unpicked or already.
create or replace function private.move(p_uid uuid, pz private.daily_puzzles, p_words text[]) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare
  pl public.plays;
  th text[];
  w text;
  e text;
  key text;
  gs jsonb;
begin
  if cardinality(p_words) <> 1 then
    raise exception 'Pick one card';
  end if;
  insert into public.plays (user_id, game, day, ranked, started_at)
  values (p_uid, pz.game, pz.day, pz.day >= private.first_open_day(), private.clock())
  on conflict do nothing;
  select * into pl from public.plays where user_id = p_uid and game = pz.game and day = pz.day for update;
  if pl.status <> 'play' then
    raise exception 'This puzzle is already finished';
  end if;
  th := case when cardinality(pl.thread) > 0 then pl.thread else array[pz.groups -> 'thread' ->> 0] end;
  w := upper(trim(p_words[1]));

  if w = '-' then
    if cardinality(th) < 2 then
      raise exception 'The first card stays on';
    end if;
    w := th[cardinality(th)];
    th := th[1:cardinality(th) - 1];
    -- Its square in the share grid turns from threaded to unpicked.
    gs := pl.guesses;
    for i in reverse jsonb_array_length(gs) - 1 .. 0 loop
      if gs -> i ->> 0 = w and gs -> i ->> 1 = '1' then
        gs := jsonb_set(gs, array[i::text, '1'], '2'::jsonb);
        exit;
      end if;
    end loop;
    update public.plays
       set thread = th,
           guesses = gs,
           mistakes = mistakes + 1,
           status = case when mistakes >= 3 then 'lost' else 'play' end,
           finished_at = case when mistakes >= 3 then private.clock() end
     where user_id = p_uid and game = pz.game and day = pz.day;
    return private.state(pz.game, pz.day, p_uid, 'unpicked');
  end if;

  if not (w = any (pz.board)) or w = any (th) then
    raise exception 'That card isn''t free to thread';
  end if;
  e := th[cardinality(th)];
  key := e || '>' || w;
  if key = any (pl.wrong) then
    return private.state(pz.game, pz.day, p_uid, 'already');
  end if;
  if private.joins(pz.groups, e, w) then
    th := th || w;
    update public.plays
       set thread = th,
           guesses = guesses || jsonb_build_array(jsonb_build_array(w, 1)),
           status = case when cardinality(th) = 9 then 'won' else 'play' end,
           finished_at = case when cardinality(th) = 9 then private.clock() end,
           flag = case when cardinality(th) = 9
                        and private.clock() - coalesce((select o.opened_at from private.opens o
                                                        where o.user_id = p_uid and o.game = pz.game and o.day = pz.day), started_at)
                            < make_interval(secs => (select min_solve_seconds from private.settings))
                       then 'too_fast' else flag end
     where user_id = p_uid and game = pz.game and day = pz.day;
    return private.state(pz.game, pz.day, p_uid, 'threaded');
  end if;
  update public.plays
     set mistakes = mistakes + 1,
         wrong = wrong || key,
         guesses = guesses || jsonb_build_array(jsonb_build_array(w, 0)),
         status = case when mistakes >= 3 then 'lost' else 'play' end,
         finished_at = case when mistakes >= 3 then private.clock() end
   where user_id = p_uid and game = pz.game and day = pz.day;
  return private.state(pz.game, pz.day, p_uid, 'wrong');
end $$;

-- Check one guess. Returns the board afterwards and a result: correct, one_away, wrong or already, and for
-- Running Stitch also order (the right four, but not in their order). Thread the Needle sends one card at a time.
create or replace function public.submit_guess(p_game text, p_day date, p_words text[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  pz private.daily_puzzles;
  pl public.plays;
  ws text[];
  board text[];
  open int[];
  hit int;
  best int;
  key text;
  cells jsonb;
  sent int;
  swapped boolean := false;
begin
  if uid is null then
    raise exception 'Sign in to play the daily puzzle';
  end if;
  -- Fair play: one account can send only so many guesses a minute. A refused guess doesn't count.
  insert into private.guess_rate as r (user_id, window_start, n) values (uid, private.clock(), 1)
  on conflict (user_id) do update
    set window_start = case when r.window_start <= private.clock() - interval '1 minute' then private.clock() else r.window_start end,
        n = case when r.window_start <= private.clock() - interval '1 minute' then 1 else r.n + 1 end
  returning n into sent;
  if sent > (select guesses_per_minute from private.settings) then
    raise exception 'That’s a lot of guesses at once. Wait a minute and try again.';
  end if;
  if p_day > private.last_open_day() then
    raise exception 'That puzzle isn''t out yet';
  end if;
  select * into pz from private.daily_puzzles where game = p_game and day = p_day;
  if not found then
    raise exception 'There is no puzzle for that day';
  end if;
  if p_game = 'thread-the-needle' then
    return private.move(uid, pz, p_words);
  end if;
  ws := array(select w from (select upper(trim(w)) as w, min(n) as n from unnest(p_words) with ordinality u(w, n) group by 1) s order by n);
  if cardinality(ws) <> 4 then
    raise exception 'Pick four different cards';
  end if;

  insert into public.plays (user_id, game, day, ranked, started_at)
  values (uid, p_game, p_day, p_day >= private.first_open_day(), private.clock())
  on conflict do nothing;
  select * into pl from public.plays where user_id = uid and game = p_game and day = p_day for update;
  if pl.status <> 'play' then
    raise exception 'This puzzle is already finished';
  end if;

  board := array(select w from unnest(pz.board) w
                 where exists (select 1 from generate_series(0, 3) k where not (k = any (pl.solved)) and pz.groups -> k -> 'words' ? w));
  if not ws <@ board then
    raise exception 'Those cards aren''t on the board';
  end if;

  open := array(select k from generate_series(0, 3) k where not (k = any (pl.solved)));
  hit := (select k from unnest(open) k where (select bool_and(pz.groups -> k -> 'words' ? w) from unnest(ws) w) limit 1);
  -- Running Stitch: a group counts only in its order, first to last or last to first.
  if p_game = 'running-stitch' and hit is not null
     and ws is distinct from array(select w from jsonb_array_elements_text(pz.groups -> hit -> 'words') with ordinality t(w, n) order by n)
     and ws is distinct from array(select w from jsonb_array_elements_text(pz.groups -> hit -> 'words') with ordinality t(w, n) order by n desc) then
    swapped := true;
  end if;
  key := case when swapped
              then 'order:' || least(array_to_string(ws, '|'), array_to_string(array(select w from unnest(ws) with ordinality u(w, n) order by n desc), '|'))
              else array_to_string(array(select w from unnest(ws) w order by w), '|') end;
  if key = any (pl.wrong) then
    return private.state(p_game, p_day, uid, 'already');
  end if;

  -- The share grid's cells for this guess: each card's group, or k for a Knot card that sits in two;
  -- a Running Stitch guess of the right four in the wrong order gets an s after them.
  cells := (select jsonb_agg(
              case when p_game = 'knot' and (select count(*) from generate_series(0, 3) j where pz.groups -> j -> 'words' ? w) = 2
                   then to_jsonb('k'::text)
                   else to_jsonb((select min(j) from generate_series(0, 3) j where pz.groups -> j -> 'words' ? w)) end
              order by n)
            from unnest(ws) with ordinality u(w, n));
  if swapped then
    cells := cells || to_jsonb('s'::text);
  end if;

  if hit is not null and not swapped then
    -- A win quicker than anyone could read the cards, timed from opening the puzzle, stays off the leaderboards.
    update public.plays
       set solved = solved || hit::smallint,
           guesses = guesses || jsonb_build_array(cells),
           status = case when cardinality(solved) = 3 then 'won' else 'play' end,
           finished_at = case when cardinality(solved) = 3 then private.clock() end,
           flag = case when cardinality(solved) = 3
                        and private.clock() - coalesce((select o.opened_at from private.opens o
                                                        where o.user_id = uid and o.game = p_game and o.day = p_day), started_at)
                            < make_interval(secs => (select min_solve_seconds from private.settings))
                       then 'too_fast' else flag end
     where user_id = uid and game = p_game and day = p_day;
    return private.state(p_game, p_day, uid, 'correct');
  end if;

  best := (select max((select count(*) from unnest(ws) w where pz.groups -> k -> 'words' ? w)) from unnest(open) k);
  update public.plays
     set mistakes = mistakes + 1,
         wrong = wrong || key,
         guesses = guesses || jsonb_build_array(cells),
         status = case when mistakes >= 3 then 'lost' else 'play' end,
         finished_at = case when mistakes >= 3 then private.clock() end
   where user_id = uid and game = p_game and day = p_day;
  return private.state(p_game, p_day, uid, case when swapped then 'order' when best = 3 then 'one_away' else 'wrong' end);
end $$;

-- Leaderboards: named players only (guests have no display name), fewest mistakes first,
-- equal mistakes share a place. Results flagged for fair play and hidden players are left out.
create or replace function public.leaderboard(p_game text, p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with done as (
    select pl.user_id, pr.display_name as name, pl.mistakes, pl.status
    from public.plays pl
    join public.profiles pr on pr.id = pl.user_id
    where pl.game = p_game and pl.day = p_day and pl.ranked and pl.status <> 'play' and pl.flag is null and not pr.hidden
      and p_day <= private.last_open_day()
  ), won as (
    select *, rank() over (order by mistakes) as place from done where status = 'won'
  )
  select jsonb_build_object(
    'number', private.number(p_game, p_day),
    'players', (select count(*) from done),
    'solved', (select count(*) from won),
    'top', coalesce((select jsonb_agg(jsonb_build_object('place', place, 'name', name, 'mistakes', mistakes) order by place, name)
                     from (select * from won order by place, name limit 100) t), '[]'::jsonb),
    'me', (select jsonb_build_object('place', place, 'mistakes', mistakes) from won where user_id = auth.uid()))
$$;

create or replace function public.leaderboard_all(p_game text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with per as (
    select pl.user_id, pr.display_name as name,
           count(*) filter (where pl.status = 'won') as solved,
           count(*) filter (where pl.status = 'won' and pl.mistakes = 0) as perfect
    from public.plays pl
    join public.profiles pr on pr.id = pl.user_id
    where pl.game = p_game and pl.ranked and pl.flag is null and not pr.hidden
    group by pl.user_id, pr.display_name
  ), ranked as (
    select *, rank() over (order by perfect desc, solved desc) as place from per where solved > 0
  )
  select jsonb_build_object(
    'players', (select count(*) from ranked),
    'top', coalesce((select jsonb_agg(jsonb_build_object('place', place, 'name', name, 'solved', solved, 'perfect', perfect) order by place, name)
                     from (select * from ranked order by place, name limit 100) t), '[]'::jsonb),
    'me', (select jsonb_build_object('place', place, 'solved', solved, 'perfect', perfect) from ranked where user_id = auth.uid()))
$$;

-- The week (Monday to Sunday) that holds p_day: most dailies solved first, then fewest mistakes in them.
create or replace function public.leaderboard_week(p_game text, p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with wk as (
    select date_trunc('week', p_day)::date as mon
  ), per as (
    select pl.user_id, pr.display_name as name, count(*) as solved, sum(pl.mistakes)::int as mistakes
    from public.plays pl
    join public.profiles pr on pr.id = pl.user_id
    cross join wk
    where pl.game = p_game and pl.ranked and pl.status = 'won' and pl.flag is null and not pr.hidden
      and pl.day between wk.mon and wk.mon + 6 and pl.day <= private.last_open_day()
    group by pl.user_id, pr.display_name
  ), ranked as (
    select *, rank() over (order by solved desc, mistakes) as place from per
  )
  select jsonb_build_object(
    'from', (select mon from wk),
    'to', (select mon + 6 from wk),
    'players', (select count(*) from ranked),
    'top', coalesce((select jsonb_agg(jsonb_build_object('place', place, 'name', name, 'solved', solved, 'mistakes', mistakes) order by place, name)
                     from (select * from ranked order by place, name limit 100) t), '[]'::jsonb),
    'me', (select jsonb_build_object('place', place, 'solved', solved, 'mistakes', mistakes) from ranked where user_id = auth.uid()))
$$;

-- A player's own numbers for each game, from the dailies they finished on the puzzle's own day.
-- A streak is a run of days solved in a row. It is still going while the day after the last solve
-- can be played, and a loss on that day ends it.
create or replace function public.my_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  g text;
  s jsonb;
  out jsonb := '{}'::jsonb;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  foreach g in array array['red-herring', 'knot', 'thread-the-needle', 'running-stitch'] loop
    with fin as (
      select day, status, mistakes from public.plays where user_id = uid and game = g and ranked and status <> 'play'
    ), won as (
      select day, day - (row_number() over (order by day))::int as run from fin where status = 'won'
    ), runs as (
      select max(day) as last, count(*)::int as len from won group by run
    ), latest as (
      select * from runs order by last desc limit 1
    )
    select jsonb_build_object(
      'played', (select count(*) from fin),
      'solved', (select count(*) from fin where status = 'won'),
      'perfect', (select count(*) from fin where status = 'won' and mistakes = 0),
      'by_mistakes', jsonb_build_array((select count(*) from fin where status = 'won' and mistakes = 0),
                                       (select count(*) from fin where status = 'won' and mistakes = 1),
                                       (select count(*) from fin where status = 'won' and mistakes = 2),
                                       (select count(*) from fin where status = 'won' and mistakes = 3)),
      'lost', (select count(*) from fin where status = 'lost'),
      'streak', coalesce((select len from latest
                          where last + 1 >= private.first_open_day()
                            and not exists (select 1 from fin where fin.day = latest.last + 1 and fin.status = 'lost')), 0),
      'best', coalesce((select max(len) from runs), 0))
    into s;
    out := out || jsonb_build_object(g, s);
  end loop;
  return out;
end $$;

-- Playing with friends ---------------------------------------------------------------------
-- For multiplayer.html. A match is named by two words. It has a head (which game, which round) and parts: seat/a to seat/h
-- for the players, and claims, which are things only one player can have. v goes up with every change, so a page can ask for
-- whatever is new since the last one it saw. The pages tell each other about changes over a live channel, and can always
-- ask here instead. Nothing here counts towards a leaderboard. A match nobody has touched for 30 days is deleted.
create table if not exists private.matches (
  code text primary key check (code ~ '^[a-z]{3,10}-[a-z]{3,10}$'),
  head jsonb not null check (jsonb_typeof(head) = 'object'),
  head_v int not null,
  v int not null,
  made_by uuid references auth.users (id) on delete set null,
  made timestamptz not null,
  touched timestamptz not null
);
create index if not exists matches_touched on private.matches (touched);
create index if not exists matches_made on private.matches (made_by, made);
alter table private.matches enable row level security;
-- Which game it was begun as. The head says so too, but players can write in the head.
alter table private.matches add column if not exists game text;
update private.matches set game = head ->> 'game' where game is null;

create table if not exists private.match_parts (
  code text not null references private.matches (code) on delete cascade,
  part text not null check (part ~ '^(seat/[a-h]|claim/[a-z0-9-]{1,20})$'),
  user_id uuid references auth.users (id) on delete cascade,   -- whose seat it is; nobody's for a computer player or a claim
  data jsonb,   -- null once a seat has been given up
  v int not null,
  primary key (code, part)
);
create index if not exists match_parts_user on private.match_parts (user_id);
alter table private.match_parts enable row level security;

-- How many times each player has asked in the current minute, and how many codes they tried in the last hour that don't exist.
create table if not exists private.match_rate (
  user_id uuid primary key references auth.users (id) on delete cascade,
  window_start timestamptz not null,
  n int not null,
  hour_start timestamptz not null,
  misses int not null
);
alter table private.match_rate enable row level security;

-- Count one more call by this player. Too many in a minute and the page has to wait.
create or replace function private.match_count(p_uid uuid) returns private.match_rate
language plpgsql volatile set search_path = '' as $$
declare
  r private.match_rate;
begin
  if p_uid is null then
    raise exception 'Sign in to play with friends';
  end if;
  insert into private.match_rate as t (user_id, window_start, n, hour_start, misses) values (p_uid, private.clock(), 1, private.clock(), 0)
  on conflict (user_id) do update
    set window_start = case when t.window_start <= private.clock() - interval '1 minute' then private.clock() else t.window_start end,
        n = case when t.window_start <= private.clock() - interval '1 minute' then 1 else t.n + 1 end,
        hour_start = case when t.hour_start <= private.clock() - interval '1 hour' then private.clock() else t.hour_start end,
        misses = case when t.hour_start <= private.clock() - interval '1 hour' then 0 else t.misses end
  returning * into r;
  if r.n > 900 then
    raise exception 'That’s too much at once. Wait a minute and try again.';
  end if;
  return r;
end $$;

-- A name somebody typed: tidied up, and through the same filter as the leaderboard's.
create or replace function private.match_name(p_name text, p_or text default 'Player') returns text
language sql stable set search_path = '' as $$
  select case when n = '' or private.name_blocked(n) then p_or else left(n, 14) end
  from (select btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')) as n) t
$$;

-- What a player puts in their seat.
create or replace function private.match_seat(p_data jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  if coalesce(jsonb_typeof(p_data), '') <> 'object' or length(p_data::text) > 12000 then
    raise exception 'That’s too much for one game';
  end if;
  return p_data || jsonb_build_object('name', private.match_name(p_data ->> 'name'));
end $$;

-- What has changed in a match since p_since, and which seats are this player's.
create or replace function private.match_news(p_code text, p_since int, p_uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
      'v', m.v,
      'since', p_since,
      'seats', coalesce((select jsonb_object_agg(right(p.part, 1), p.data) from private.match_parts p
                         where p.code = m.code and p.v > p_since and p.part like 'seat/%'), '{}'::jsonb),
      'claims', coalesce((select jsonb_object_agg(substr(p.part, 7), p.data) from private.match_parts p
                          where p.code = m.code and p.v > p_since and p.part like 'claim/%'), '{}'::jsonb),
      'yours', coalesce((select jsonb_agg(right(p.part, 1) order by p.part) from private.match_parts p
                         where p.code = m.code and p.user_id = p_uid and p.data is not null), '[]'::jsonb))
    || case when m.head_v > p_since then jsonb_build_object('head', m.head) else '{}'::jsonb end
  from private.matches m where m.code = p_code
$$;

-- Begin a match under two words of the page's choosing, with the player who made it in the first seat. Null if they're taken.
create or replace function public.start_match(p_code text, p_head jsonb, p_seat jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sign in to play with friends';
  end if;
  if coalesce(p_code, '') !~ '^[a-z]{3,10}-[a-z]{3,10}$' or coalesce(jsonb_typeof(p_head), '') <> 'object' or length(p_head::text) > 8000 then
    raise exception 'That isn’t a game';
  end if;
  delete from private.matches where touched < private.clock() - interval '30 days';
  if (select count(*) from private.matches where made_by = uid and made > private.clock() - interval '1 day') >= 40 then
    raise exception 'That’s a lot of new games for one day. Try again tomorrow.';
  end if;
  -- However many games there are, they can't crowd out the rest of the site.
  if pg_catalog.pg_total_relation_size('private.match_parts'::regclass) > 150000000 then
    raise exception 'Too many games are going on just now. Try again later.';
  end if;
  if exists (select 1 from private.traps where code = p_code) then
    return null;
  end if;
  insert into private.matches (code, game, head, head_v, v, made_by, made, touched)
    values (p_code, p_head ->> 'game', p_head, 1, 1, uid, private.clock(), private.clock()) on conflict (code) do nothing;
  if not found then
    return null;
  end if;
  insert into private.match_parts (code, part, user_id, data, v) values (p_code, 'seat/a', uid, private.match_seat(p_seat), 1);
  return private.match_news(p_code, 0, uid);
end $$;

-- Everything else a page does with a match, in one call: p_do is a list of changes to make, in order (none, to just look),
-- and the answer is everything new since p_since. The changes:
--   {"do": "sit", "data": {...}, "max": 2}      take the first free seat; answers with its letter, or null when it's full
--   {"do": "head", "data": {...}}               set these fields of the head
--   {"do": "seat", "id": "a", "data": {...}}    write your own seat, or a computer player's; false if it's somebody else's
--   {"do": "leave", "id": "a"}                  give up your own seat, or take a computer player out
--   {"do": "claim", "id": "0-3", "data": {...}} be the first to take something; true, or false if somebody already has it
create or replace function public.play_match(p_code text, p_since int default 0, p_do jsonb default '[]'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  m private.matches;
  r private.match_rate;
  p private.match_parts;
  x jsonb;
  d jsonb;
  k text;
  id text;
  spot text;
  inside boolean;
  done boolean;
  changed boolean := false;
  head_changed boolean := false;
  did jsonb := '[]'::jsonb;
begin
  r := private.match_count(uid);
  inside := exists (select 1 from private.match_parts q where q.code = p_code and q.user_id = uid and q.data is not null);
  -- Guessing at other people's codes gets nowhere.
  if inside or r.misses < 40 then
    select * into m from private.matches where code = p_code;
  end if;
  if m.code is null then
    update private.match_rate set misses = misses + 1 where user_id = uid;
    return jsonb_build_object('missing', true);
  end if;
  if coalesce(jsonb_typeof(p_do), '') <> 'array' or jsonb_array_length(p_do) > 40 then
    raise exception 'That isn’t a move';
  end if;
  if inside then
    perform private.saw(p_code, uid);
  end if;
  if jsonb_array_length(p_do) = 0 then
    return private.match_news(p_code, coalesce(p_since, 0), uid);
  end if;

  select * into m from private.matches where code = p_code for update;   -- one change at a time from here
  if not found then
    return jsonb_build_object('missing', true);
  end if;
  for x in select value from jsonb_array_elements(p_do) loop
    k := x ->> 'do';
    id := coalesce(x ->> 'id', '');
    d := x -> 'data';
    done := false;
    if k = 'sit' then
      select chr(96 + g) into spot from generate_series(1, least(greatest(coalesce((x ->> 'max')::int, 2), 1), 8)) g
        where not exists (select 1 from private.match_parts q where q.code = p_code and q.part = 'seat/' || chr(96 + g) and q.data is not null)
        order by g limit 1;
      if spot is not null then
        insert into private.match_parts as q (code, part, user_id, data, v) values (p_code, 'seat/' || spot, uid, private.match_seat(d), m.v + 1)
          on conflict (code, part) do update set user_id = excluded.user_id, data = excluded.data, v = excluded.v;
        inside := true;
        changed := true;
        perform private.tell_joined(m, uid, d ->> 'name');
      end if;
      did := did || jsonb_build_array(spot);
      continue;
    end if;
    if not inside then
      raise exception 'You aren’t in this game';
    end if;
    if k = 'head' then
      if coalesce(jsonb_typeof(d), '') <> 'object' or length((m.head || d)::text) > 8000 then
        raise exception 'That’s too much for one game';
      end if;
      m.head := m.head || d;
      done := true;
      head_changed := true;
    elsif k in ('seat', 'leave') and id ~ '^[a-h]$' then
      select * into p from private.match_parts q where q.code = p_code and q.part = 'seat/' || id;
      -- your own, a computer player's, or an empty one that a computer player is taking
      if p.data is not null then
        done := p.user_id = uid or (p.user_id is null and p.data ->> 'bot' = 'true');
      else
        done := k = 'seat' and d ->> 'bot' = 'true';
      end if;
      done := coalesce(done, false);
      if done then
        insert into private.match_parts as q (code, part, user_id, data, v)
          values (p_code, 'seat/' || id, p.user_id, case when k = 'seat' then private.match_seat(d) end, m.v + 1)
          on conflict (code, part) do update set data = excluded.data, v = excluded.v, user_id = case when k = 'leave' then null else excluded.user_id end;
        if k = 'seat' and m.game = 'trap' and p.user_id = uid then
          perform private.tell_trap(p_code, id, p.data, d, uid);
        end if;
      end if;
    elsif k = 'claim' and id ~ '^[a-z0-9-]{1,20}$' and coalesce(jsonb_typeof(d), '') = 'object' and length(d::text) <= 500 then
      if (select count(*) from private.match_parts q where q.code = p_code and q.part like 'claim/%') < 600 then
        insert into private.match_parts (code, part, data, v) values (p_code, 'claim/' || id, d, m.v + 1) on conflict (code, part) do nothing;
        done := found;
      end if;
    else
      raise exception 'That isn’t a move';
    end if;
    changed := changed or done;
    did := did || to_jsonb(done);
  end loop;
  if changed then
    update private.matches set head = m.head, v = m.v + 1, head_v = case when head_changed then m.v + 1 else head_v end, touched = private.clock()
      where code = p_code;
    perform private.ring();
  end if;
  return private.match_news(p_code, coalesce(p_since, 0), uid) || jsonb_build_object('did', did);
end $$;

-- Beat My Daily: how everybody in the game has done on the site's own daily puzzles, as [day, game, seat, status, mistakes], from the
-- day the game began, or two weeks back if that's later. Only somebody with a seat in the game can ask, and only in this one: nobody
-- who sat down to play something else has agreed to it.
create or replace function public.match_dailies(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  since date;
begin
  perform private.match_count(uid);
  if not exists (select 1 from private.match_parts q join private.matches m on m.code = q.code
                 where q.code = p_code and q.user_id = uid and q.data is not null and m.game = 'beat-my-daily') then
    raise exception 'You aren’t in this game';
  end if;
  -- the day it was where the player who began it was, which can be the day before or after the one in the database
  select greatest(case when m.head ->> 'from' ~ '^\d{4}-\d\d-\d\d$' then least((m.head ->> 'from')::date, m.made::date + 1) else m.made::date end,
                  m.made::date - 1, private.last_open_day() - 14)
    into since from private.matches m where m.code = p_code;
  -- a game that goes on like this has no moves of its own, so looking at it counts as one
  update private.matches set touched = private.clock() where code = p_code and touched < private.clock() - interval '1 day';
  return coalesce((select jsonb_agg(jsonb_build_array(pl.day, pl.game, right(q.part, 1), pl.status, pl.mistakes) order by pl.day, pl.game, q.part)
                   from private.match_parts q join public.plays pl on pl.user_id = q.user_id
                   where q.code = p_code and q.part like 'seat/%' and q.data is not null and pl.day >= since), '[]'::jsonb);
end $$;

-- Tourist Trap: one Hoodwink board for anybody who has the link. A trap is a kit from mp/kits.js, by its number, and which four words
-- were picked from each of its four groups, how they lie on the board and which one is the bait. Nobody can write words of their own
-- into one. The words go by where they were picked, 0 to 15, four to a group. Only a player's first try counts, and never the
-- owner's. A trap nobody has looked at for 30 days is deleted.
create table if not exists private.traps (
  code text primary key check (code ~ '^[a-z]{3,10}-[a-z]{3,10}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  board jsonb not null,   -- {"kit": 3, "picks": [[0, 2, 5, 7], …], "order": [16 words], "bait": 9}
  made timestamptz not null,
  touched timestamptz not null
);
create index if not exists traps_user on private.traps (user_id, made);
create index if not exists traps_touched on private.traps (touched);
alter table private.traps enable row level security;

create table if not exists private.trap_tries (
  code text not null references private.traps (code) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text,                 -- if they said who they were
  won boolean not null,
  mistakes smallint not null,
  bit boolean not null,      -- the bait was one of those
  wrong smallint[] not null, -- the words they put in the wrong group
  at timestamptz not null,
  primary key (code, user_id)
);
create index if not exists trap_tries_user on private.trap_tries (user_id);
alter table private.trap_tries enable row level security;

create or replace function private.trap_board(p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  g jsonb;
begin
  if coalesce(jsonb_typeof(p), '') <> 'object' or length(p::text) > 400 or coalesce(p ->> 'kit', '') !~ '^\d{1,3}$' or coalesce(p ->> 'bait', '') !~ '^(\d|1[0-5])$'
     or coalesce(jsonb_typeof(p -> 'picks'), '') <> 'array' or jsonb_array_length(p -> 'picks') <> 4 or coalesce(jsonb_typeof(p -> 'order'), '') <> 'array' then
    return false;
  end if;
  for g in select value from jsonb_array_elements(p -> 'picks') loop
    if jsonb_typeof(g) <> 'array' or jsonb_array_length(g) <> 4 or (select count(distinct x) from jsonb_array_elements_text(g) x where x ~ '^\d$') <> 4 then
      return false;
    end if;
  end loop;
  return jsonb_array_length(p -> 'order') = 16 and (select count(distinct x) from jsonb_array_elements_text(p -> 'order') x where x ~ '^(\d|1[0-5])$') = 16;
end $$;

-- A trap as p_uid may see it: the board, how everybody has got on, and their own try. Its owner also gets who came by and which words
-- caught them. Null if there's no such trap.
create or replace function private.trap_for(p_code text, p_uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('code', t.code, 'name', t.name, 'board', t.board, 'yours', coalesce(t.user_id = p_uid, false),
      'tries', (select count(*) from private.trap_tries x where x.code = t.code),
      'bit', (select count(*) from private.trap_tries x where x.code = t.code and x.bit),
      'lost', (select count(*) from private.trap_tries x where x.code = t.code and not x.won),
      'clean', (select count(*) from private.trap_tries x where x.code = t.code and x.won and x.mistakes = 0),
      'you', (select jsonb_build_object('won', x.won, 'mistakes', x.mistakes, 'bit', x.bit, 'name', x.name) from private.trap_tries x where x.code = t.code and x.user_id = p_uid))
    || case when t.user_id = p_uid then jsonb_build_object(
      'caught', coalesce((select jsonb_object_agg(w, n) from (select w, count(*) as n from private.trap_tries x, unnest(x.wrong) w where x.code = t.code group by w) c), '{}'::jsonb),
      'people', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'won', x.won, 'mistakes', x.mistakes, 'bit', x.bit) order by x.at desc)
                          from (select * from private.trap_tries y where y.code = t.code order by y.at desc limit 40) x), '[]'::jsonb)) else '{}'::jsonb end
  from private.traps t where t.code = p_code
$$;

-- Set a trap under two words of the page's choosing. False if they're taken.
create or replace function public.set_trap(p_code text, p_name text, p_board jsonb) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  perform private.match_count(uid);
  if coalesce(p_code, '') !~ '^[a-z]{3,10}-[a-z]{3,10}$' or not private.trap_board(p_board) then
    raise exception 'That isn’t a trap';
  end if;
  delete from private.traps where touched < private.clock() - interval '30 days';
  if (select count(*) from private.traps where user_id = uid and made > private.clock() - interval '1 day') >= 40 then
    raise exception 'That’s a lot of traps for one day. Try again tomorrow.';
  end if;
  if pg_catalog.pg_total_relation_size('private.trap_tries'::regclass) + pg_catalog.pg_total_relation_size('private.traps'::regclass) > 50000000 then
    raise exception 'There are too many traps about just now. Try again later.';
  end if;
  if exists (select 1 from private.matches where code = p_code) then
    return false;
  end if;
  insert into private.traps (code, user_id, name, board, made, touched) values (p_code, uid, private.match_name(p_name, 'Somebody'), p_board, private.clock(), private.clock())
    on conflict (code) do nothing;
  return found;
end $$;

-- Look at a trap. Anybody can, without an account of any kind.
create or replace function public.see_trap(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  update private.traps set touched = private.clock() where code = p_code and touched < private.clock() - interval '1 day';
  update private.traps t set seen = private.clock()
    where t.code = p_code and t.user_id = auth.uid() and (t.seen is null or t.seen < private.clock() - interval '20 seconds') and private.wants(t.user_id);
  return private.trap_for(p_code, auth.uid());
end $$;

-- How a try at a trap went. p_guesses is every guess, four words each; the first try is the one that's kept. A name can come with it or
-- after it, when p_guesses is null. Answers with the trap as it stands now.
create or replace function public.try_trap(p_code text, p_guesses jsonb default null, p_name text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  t private.traps;
  g jsonb;
  ws int[];
  got int[] := '{}';
  miss int := 0;
  bad int[] := '{}';
  n text := nullif(private.match_name(p_name, ''), '');
begin
  perform private.match_count(uid);
  select * into t from private.traps where code = p_code;
  if not found then
    return null;
  end if;
  if t.user_id <> uid and p_guesses is not null then
    if jsonb_typeof(p_guesses) <> 'array' or jsonb_array_length(p_guesses) not between 4 and 8 then
      raise exception 'That isn’t a finished game';
    end if;
    for g in select value from jsonb_array_elements(p_guesses) loop
      if jsonb_typeof(g) <> 'array' or jsonb_array_length(g) <> 4 or miss = 4 or cardinality(got) = 4
         or (select count(distinct x) from jsonb_array_elements_text(g) x where x ~ '^(\d|1[0-5])$') <> 4 then
        raise exception 'That isn’t a finished game';
      end if;
      ws := array(select x::int from jsonb_array_elements_text(g) x);
      if exists (select 1 from unnest(ws) w where w / 4 = any (got)) then
        raise exception 'That isn’t a finished game';
      elsif (select count(distinct w / 4) from unnest(ws) w) = 1 then
        got := got || ws[1] / 4;
      else
        miss := miss + 1;
        -- the words that don't belong: three from one group and one from another is the one, and when it's two and two it's all of them
        bad := bad || array(select q.w from (select c.w, c.n, min(c.n) over () as fewest from (select w, count(*) over (partition by w / 4) as n from unnest(ws) w) c) q where q.n = q.fewest);
      end if;
    end loop;
    if cardinality(got) < 4 and miss < 4 then
      raise exception 'That isn’t a finished game';
    end if;
    if (select count(*) from private.trap_tries x where x.code = p_code) < 5000 then
      insert into private.trap_tries (code, user_id, name, won, mistakes, bit, wrong, at)
        values (p_code, uid, n, miss < 4, miss, (t.board ->> 'bait')::int = any (bad), array(select distinct w from unnest(bad) w order by w), private.clock())
        on conflict (code, user_id) do nothing;
      if found then
        perform private.tell_tried(t, miss = 4, coalesce(n, 'Somebody'));
        perform private.ring();
      end if;
    end if;
    update private.traps set touched = private.clock() where code = p_code;
  end if;
  if n is not null then
    update private.trap_tries set name = n where code = p_code and user_id = uid;
  end if;
  return private.trap_for(p_code, uid);
end $$;

-- Take down a trap of your own.
create or replace function public.drop_trap(p_code text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from private.traps where code = p_code and user_id = auth.uid();
  return found;
end $$;

-- This player's games with friends, the ones that moved last first: each match as play_match would tell it, and each trap with its counts.
create or replace function public.my_games() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  perform private.match_count(uid);
  return jsonb_build_object(
    'matches', coalesce((select jsonb_agg((private.match_news(m.code, 0, uid) - 'claims') || jsonb_build_object('code', m.code, 'touched', m.touched) order by m.touched desc)
      from (select x.* from private.matches x where exists (select 1 from private.match_parts q where q.code = x.code and q.user_id = uid and q.data is not null)
            order by x.touched desc limit 12) m), '[]'::jsonb),
    'traps', coalesce((select jsonb_agg((private.trap_for(t.code, uid) - 'board' - 'caught' - 'people') || jsonb_build_object('touched', t.touched) order by t.made desc)
      from (select * from private.traps x where x.user_id = uid order by x.made desc limit 12) t), '[]'::jsonb));
end $$;

-- Telling people it's their turn -----------------------------------------------------------
-- Somebody who asks for it gets a message when a friend has done something they're waiting for and they aren't on the page: on their
-- devices, by email, or both. private.tell writes the message down, and private.ring calls the program that sends it
-- (supabase/functions/notify), which asks for whatever is due with take_messages. Nothing is written down for anybody who hasn't asked.
create table if not exists private.devices (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('web', 'ios', 'android')),
  token text not null check (length(token) between 20 and 1000),   -- where to send it. A browser's is an address its maker gave it
  keys jsonb,          -- for a browser: what to lock the message with, so that only that browser can read it
  made timestamptz not null,
  unique (kind, token)
);
create index if not exists devices_user on private.devices (user_id);
alter table private.devices enable row level security;

create table if not exists private.mailboxes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  ok boolean not null,          -- they pressed the link we sent there, or it's the one they sign in with
  key uuid not null default gen_random_uuid(),   -- in the links of our emails, to say yes to them or to stop them
  asked timestamptz not null
);
create index if not exists mailboxes_key on private.mailboxes (key);
alter table private.mailboxes enable row level security;

create table if not exists private.messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,   -- who it's for
  code text not null,           -- the game it's about, by its two words
  game text not null,           -- and which of the games that is
  kind text not null check (kind in ('joined', 'trap', 'won', 'lost', 'daily', 'tried', 'confirm')),
  key text not null,            -- so that nobody is told the same thing twice
  who text not null,            -- what the friend is called in that game
  more jsonb not null default '{}'::jsonb,
  made timestamptz not null,
  push_at timestamptz,          -- when it goes to their devices, and when to their email. Empty if it doesn't, or once it has
  mail_at timestamptz,
  mailed timestamptz,
  unique (user_id, code, kind, key)
);
create index if not exists messages_due on private.messages (least(push_at, mail_at)) where push_at is not null or mail_at is not null;
create index if not exists messages_made on private.messages (made);
alter table private.messages enable row level security;

-- The link in an email may open in another browser than the one they play in. It carries a pass, which can bring the seat over.
create table if not exists private.passes (
  key uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  code text not null,
  made timestamptz not null,
  unique (user_id, code)
);
alter table private.passes enable row level security;

-- What proves to the browsers' makers that a message comes from Corkboard. The sending program makes it the first time it runs.
create table if not exists private.push_key (
  id boolean primary key default true check (id),
  public text not null,
  secret jsonb not null
);
alter table private.push_key enable row level security;

-- When a player last looked at a game. Only kept for people who want messages, so they aren't told what they've already seen.
alter table private.match_parts add column if not exists seen timestamptz;
alter table private.traps add column if not exists seen timestamptz;

alter table private.settings add column if not exists notify_url text not null default 'https://jeyvkqwwvushwuhtwcqo.supabase.co/functions/v1/notify';
alter table private.settings add column if not exists mail_on boolean not null default false;   -- the sending program says whether it can send emails
alter table private.settings add column if not exists mails_a_day int not null default 70;      -- the service that sends them takes 100 a day, sign-in links included

create or replace function private.wants(p_uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from private.devices d where d.user_id = p_uid) or exists (select 1 from private.mailboxes b where b.user_id = p_uid and b.ok)
$$;

create or replace function private.saw(p_code text, p_uid uuid) returns void
language sql volatile set search_path = '' as $$
  update private.match_parts q set seen = private.clock()
    where q.code = p_code and q.user_id = p_uid and q.data is not null and (q.seen is null or q.seen < private.clock() - interval '20 seconds') and private.wants(p_uid)
$$;

-- Write down a message for somebody, if they want messages.
create or replace function private.tell(p_uid uuid, p_code text, p_game text, p_kind text, p_key text, p_who text, p_more jsonb default '{}'::jsonb) returns void
language plpgsql volatile set search_path = '' as $$
declare
  t timestamptz := private.clock();
  device boolean := exists (select 1 from private.devices d where d.user_id = p_uid);
  box boolean := exists (select 1 from private.mailboxes b where b.user_id = p_uid and b.ok);
  last timestamptz;
begin
  if not device and not box or (select count(*) from private.messages x where x.user_id = p_uid and x.made > t - interval '1 day') >= 40 then
    return;
  end if;
  last := greatest((select max(q.seen) from private.match_parts q where q.code = p_code and q.user_id = p_uid),
                   (select a.seen from private.traps a where a.code = p_code and a.user_id = p_uid));
  insert into private.messages (user_id, code, game, kind, key, who, more, made, push_at, mail_at)
    values (p_uid, p_code, p_game, p_kind, p_key, p_who, p_more, t,
      -- Somebody who was on the page a moment ago may still be there. If they are, they look again within the next 45 seconds.
      case when device then t + case when last > t - interval '75 seconds' then interval '45 seconds' else interval '0' end end,
      -- An email can wait a little longer: they may be on their way back, or have seen it on a device
      case when box then t + case when p_kind = 'joined' then interval '1 minute' when device then interval '10 minutes' else interval '3 minutes' end end)
    on conflict (user_id, code, kind, key) do nothing;
end $$;

-- Somebody has sat down in a game, and whoever began it isn't there.
create or replace function private.tell_joined(m private.matches, p_uid uuid, p_name text) returns void
language plpgsql volatile set search_path = '' as $$
declare
  host private.match_parts;
begin
  if m.made_by is null or m.made_by = p_uid or not private.wants(m.made_by) then
    return;
  end if;
  select * into host from private.match_parts q where q.code = m.code and q.user_id = m.made_by and q.data is not null order by q.part limit 1;
  -- With a trap already set for them, whoever joins has something to do. The host hears how it went.
  if host.code is null or (m.game = 'trap' and coalesce(host.data -> 'rounds' -> 0 ->> 'set', '0') <> '0') then
    return;
  end if;
  perform private.tell(m.made_by, m.code, m.game, 'joined', p_uid::text, private.match_name(p_name));
end $$;

-- Set the Trap: a player has set theirs, or finished the other one's.
create or replace function private.tell_trap(p_code text, p_seat text, p_was jsonb, p_now jsonb, p_uid uuid) returns void
language plpgsql volatile set search_path = '' as $$
declare
  other uuid;
  a jsonb;
  b jsonb;
  who text := private.match_name(p_now ->> 'name');
begin
  select q.user_id into other from private.match_parts q where q.code = p_code and q.part = case p_seat when 'a' then 'seat/b' else 'seat/a' end and q.data is not null;
  if other is null or other = p_uid or coalesce(jsonb_typeof(p_now -> 'rounds'), '') <> 'array' or not private.wants(other) then
    return;
  end if;
  for n in 0 .. least(jsonb_array_length(p_now -> 'rounds'), 60) - 1 loop
    a := p_was -> 'rounds' -> n;
    b := p_now -> 'rounds' -> n;
    if coalesce(b ->> 'set', '0') <> '0' and coalesce(a ->> 'set', '0') = '0' then
      perform private.tell(other, p_code, 'trap', 'trap', n::text, who, jsonb_build_object('round', n));
    end if;
    if b ->> 'st' in ('won', 'lost') and coalesce(a ->> 'st', '') = '' then
      perform private.tell(other, p_code, 'trap', b ->> 'st', n::text, who, jsonb_build_object('miss',
        (select least(count(*), 4) from jsonb_array_elements(case when jsonb_typeof(b -> 'guesses') = 'array' then b -> 'guesses' else '[]'::jsonb end) g where g ->> 'ok' = 'false')));
    end if;
  end loop;
end $$;

-- Tourist Trap: whoever set it hears about the first person, and after that at most four times a day.
create or replace function private.tell_tried(t private.traps, p_lost boolean, p_who text) returns void
language plpgsql volatile set search_path = '' as $$
declare
  n int := (select count(*) from private.trap_tries x where x.code = t.code);
begin
  perform private.tell(t.user_id, t.code, 'tourist-trap', 'tried', case when n = 1 then 'first' else 'part ' || floor(extract(epoch from private.clock()) / 21600)::text end, p_who,
                       jsonb_build_object('n', n, 'lost', p_lost));
end $$;

-- Beat My Daily: somebody has finished a daily, on whichever page they played it. The others hear once a day, unless they've played that one.
create or replace function private.tell_daily() returns trigger
language plpgsql volatile security definer set search_path = '' as $$
declare
  r record;
begin
  if new.day >= private.first_open_day() then
    for r in select q.user_id, m.code, me.data ->> 'name' as who
             from private.match_parts me join private.matches m on m.code = me.code and m.game = 'beat-my-daily'
               join private.match_parts q on q.code = m.code and q.part like 'seat/%' and q.data is not null and q.user_id <> new.user_id
             where me.user_id = new.user_id and me.part like 'seat/%' and me.data is not null
               and not exists (select 1 from public.plays x where x.user_id = q.user_id and x.game = new.game and x.day = new.day and x.status <> 'play') loop
      perform private.tell(r.user_id, r.code, 'beat-my-daily', 'daily', new.day::text, private.match_name(r.who), jsonb_build_object('puzzle', new.game));
    end loop;
    perform private.ring();
  end if;
  return null;
exception when others then
  return null;   -- whatever goes wrong here, the guess counts
end $$;
drop trigger if exists tell_daily on public.plays;
create trigger tell_daily after update on public.plays for each row when (old.status = 'play' and new.status <> 'play') execute function private.tell_daily();

-- Is it still news? They may have looked at the game since, played that puzzle themselves, or left.
create or replace function private.is_news(m private.messages) returns boolean
language sql stable set search_path = '' as $$
  select case
    when m.kind = 'confirm' then true
    when m.game = 'tourist-trap' then exists (select 1 from private.traps t where t.code = m.code and t.user_id = m.user_id and (t.seen is null or t.seen <= m.made))
    else exists (select 1 from private.match_parts q where q.code = m.code and q.user_id = m.user_id and q.data is not null)
      and not exists (select 1 from private.match_parts q where q.code = m.code and q.user_id = m.user_id and q.seen > m.made)
      and not (m.kind = 'daily' and exists (select 1 from public.plays x where x.user_id = m.user_id and x.game = m.more ->> 'puzzle' and x.day::text = m.key and x.status <> 'play'))
  end
$$;

-- Call the sending program if anything is due. Whatever goes wrong here never gets in the way of a move.
create or replace function private.ring() returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if exists (select 1 from private.messages x where least(x.push_at, x.mail_at) <= private.clock()) then
    perform net.http_post(url := (select notify_url from private.settings), body := '{}'::jsonb, headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 20000);
  end if;
exception when others then
  null;
end $$;

-- Once a minute, for the messages that had to wait. It also clears away what nobody needs any more.
create or replace function private.every_minute() returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.ring();
  if extract(minute from private.clock()) = 17 then
    delete from private.messages where made < private.clock() - interval '3 days';
    delete from private.passes where made < private.clock() - interval '40 days';
    delete from private.mailboxes where not ok and asked < private.clock() - interval '7 days';
    delete from cron.job_run_details where end_time < now() - interval '1 day';
  end if;
exception when others then
  null;
end $$;

-- For the sending program only: everything that's due, with where to send it. Each message is handed out once.
create or replace function public.take_messages(p_mail boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  t timestamptz := private.clock();
  m private.messages;
  b private.mailboxes;
  push boolean;
  mail boolean;
  pass uuid;
  out jsonb := '[]'::jsonb;
begin
  update private.settings set mail_on = p_mail where mail_on is distinct from p_mail;
  for m in select * from private.messages x where least(x.push_at, x.mail_at) <= t order by x.id limit 200 for update skip locked loop
    push := coalesce(m.push_at <= t, false);
    mail := coalesce(m.mail_at <= t, false);
    if not private.is_news(m) then
      update private.messages set push_at = null, mail_at = null where id = m.id;
      continue;
    end if;
    b := null;
    pass := null;
    if mail and p_mail and (select count(*) from private.messages x where x.mailed > t - interval '1 day') < (select mails_a_day from private.settings)
       and (m.kind = 'confirm' or (select count(*) from private.messages x where x.user_id = m.user_id and x.mailed > t - interval '1 day') < 8) then
      select * into b from private.mailboxes q where q.user_id = m.user_id and (q.ok or m.kind = 'confirm');
    end if;
    if b.user_id is not null and m.kind <> 'confirm' then
      insert into private.passes as q (user_id, code, made) values (m.user_id, m.code, t) on conflict (user_id, code) do update set made = excluded.made returning q.key into pass;
    end if;
    update private.messages set push_at = case when push then null else push_at end, mail_at = case when mail then null else mail_at end,
                                mailed = case when b.user_id is not null then t else mailed end where id = m.id;
    out := out || jsonb_build_object('id', m.id, 'kind', m.kind, 'game', m.game, 'code', m.code, 'who', m.who, 'more', m.more,
      'devices', case when push then coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'token', d.token, 'keys', d.keys)) from private.devices d where d.user_id = m.user_id), '[]'::jsonb) else '[]'::jsonb end,
      'email', case when b.user_id is not null then jsonb_build_object('to', b.email, 'key', b.key, 'pass', pass) end);
  end loop;
  return out;
end $$;

-- For the sending program only: devices that don't exist any more.
create or replace function public.drop_devices(p_ids bigint[]) returns void
language sql volatile security definer set search_path = '' as $$ delete from private.devices where id = any (p_ids) $$;

-- For the sending program only: its key, after keeping the one it just made if there wasn't one yet.
create or replace function public.push_keys(p_new jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_new is not null then
    insert into private.push_key (public, secret) values (p_new ->> 'public', p_new -> 'secret') on conflict (id) do nothing;
  end if;
  return (select jsonb_build_object('public', k.public, 'secret', k.secret) from private.push_key k);
end $$;

-- What a player has asked for. p_token is this device's own, if it has one.
create or replace function public.my_messages(p_token text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'key', (select k.public from private.push_key k),
    'mail', (select mail_on from private.settings),
    'device', exists (select 1 from private.devices d where d.user_id = auth.uid() and d.token = p_token),
    'email', (select jsonb_build_object('to', b.email, 'ok', b.ok) from private.mailboxes b where b.user_id = auth.uid()))
$$;

create or replace function private.good_device(p_kind text, p_token text, p_keys jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(case p_kind
    -- only the services that browsers use, because the sending program calls whatever address is in here
    when 'web' then p_token ~ '^https://([a-z0-9-]+\.)*(googleapis\.com|google\.com|mozilla\.com|apple\.com|windows\.com)/[!-~]+$' and length(p_token) <= 1000
      and p_keys ->> 'p256dh' ~ '^[A-Za-z0-9_-]{86,88}=?$' and p_keys ->> 'auth' ~ '^[A-Za-z0-9_-]{22}={0,2}$'
    when 'ios' then p_token ~ '^[A-Za-z0-9:_-]+$' and length(p_token) between 20 and 500
    when 'android' then p_token ~ '^[A-Za-z0-9:_-]+$' and length(p_token) between 20 and 500
  end, false)
$$;

-- Send this player's messages to this device from now on.
create or replace function public.add_device(p_kind text, p_token text, p_keys jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  perform private.match_count(uid);
  if not private.good_device(p_kind, p_token, p_keys) then
    raise exception 'This browser gave an address we can’t send to';
  end if;
  insert into private.devices as d (user_id, kind, token, keys, made) values (uid, p_kind, p_token, case when p_kind = 'web' then jsonb_build_object('p256dh', p_keys ->> 'p256dh', 'auth', p_keys ->> 'auth') end, private.clock())
    on conflict (kind, token) do update set user_id = excluded.user_id, keys = excluded.keys, made = excluded.made;
  delete from private.devices d where d.user_id = uid and d.id not in (select x.id from private.devices x where x.user_id = uid order by x.made desc, x.id desc limit 8);
  return public.my_messages(p_token);
end $$;

-- Forget when they last looked, once they don't want messages any more.
create or replace function private.forget_seen(p_uid uuid) returns void
language plpgsql volatile set search_path = '' as $$
begin
  if not private.wants(p_uid) then
    update private.match_parts set seen = null where user_id = p_uid and seen is not null;
    update private.traps set seen = null where user_id = p_uid and seen is not null;
    delete from private.messages where user_id = p_uid and kind <> 'confirm';
    delete from private.passes where user_id = p_uid;
  end if;
end $$;

create or replace function public.drop_device(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from private.devices where user_id = auth.uid() and token = p_token;
  perform private.forget_seen(auth.uid());
  return public.my_messages(p_token);
end $$;

-- A browser that has been given a new address says so itself. Knowing the old one is what shows it's the same browser.
create or replace function public.renew_device(p_old text, p_token text, p_keys jsonb) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.good_device('web', p_token, p_keys) or exists (select 1 from private.devices where kind = 'web' and token = p_token) then
    return false;
  end if;
  update private.devices set token = p_token, keys = jsonb_build_object('p256dh', p_keys ->> 'p256dh', 'auth', p_keys ->> 'auth') where kind = 'web' and token = p_old;
  return found;
end $$;

-- Send this player's messages to an email address, or stop when it's null. An address they don't sign in with has to say yes first.
create or replace function public.set_email(p_email text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  t timestamptz := private.clock();
  n text := lower(btrim(p_email));
  mark text := encode(sha256(convert_to(n, 'UTF8')), 'hex');   -- enough to count how often an address is asked, without keeping it
  own boolean;
  b private.mailboxes;
begin
  perform private.match_count(uid);
  if p_email is null then
    delete from private.mailboxes where user_id = uid;
    perform private.forget_seen(uid);
    return public.my_messages();
  end if;
  if n !~ '^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;.]{2,}$' or length(n) > 254 then
    raise exception 'That doesn’t look like an email address';
  end if;
  if not (select mail_on from private.settings) then
    raise exception 'We can’t send emails just now. Try again later.';
  end if;
  own := not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) and lower(auth.jwt() ->> 'email') = n;
  select * into b from private.mailboxes where user_id = uid;
  if own or (b.email = n and b.ok) then
    insert into private.mailboxes (user_id, email, ok, asked) values (uid, n, true, t) on conflict (user_id) do update set email = excluded.email, ok = true;
    return public.my_messages();
  end if;
  -- Nobody can use this to pester somebody else
  if (select count(*) from private.messages x where x.kind = 'confirm' and x.made > t - interval '1 day' and (x.user_id = uid or x.more ->> 'to' = mark)) >= 3
     or (select count(*) from private.messages x where x.kind = 'confirm' and x.made > t - interval '1 day') >= 40 then
    raise exception 'That’s a lot of emails for one day. Try again tomorrow.';
  end if;
  insert into private.mailboxes (user_id, email, ok, asked) values (uid, n, false, t)
    on conflict (user_id) do update set email = excluded.email, ok = false, key = gen_random_uuid(), asked = excluded.asked returning * into b;
  insert into private.messages (user_id, code, game, kind, key, who, more, made, mail_at) values (uid, '', '', 'confirm', b.key::text, '', jsonb_build_object('to', mark), t, t);
  perform private.ring();
  return public.my_messages();
end $$;

-- The links in our emails: yes, send me these, or no more. Whoever has the key got the email, in whichever browser this is.
create or replace function public.answer_email(p_key uuid, p_yes boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  b private.mailboxes;
begin
  if p_yes then
    update private.mailboxes set ok = true where key = p_key returning * into b;
  else
    delete from private.mailboxes where key = p_key returning * into b;
    if b.user_id is not null then
      perform private.forget_seen(b.user_id);
    end if;
  end if;
  return jsonb_build_object('found', b.user_id is not null, 'to', left(b.email, 1) || '…' || substr(b.email, strpos(b.email, '@')));
end $$;

-- Bring a seat, or a trap, over to this browser with the pass from an email. The messages about it come along.
create or replace function public.use_pass(p_code text, p_key uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  x private.passes;
begin
  if (private.match_count(uid)).misses >= 40 then
    return false;
  end if;
  select * into x from private.passes where key = p_key and code = p_code and made > private.clock() - interval '40 days';
  if not found then
    update private.match_rate set misses = misses + 1 where user_id = uid;
    return false;
  end if;
  if x.user_id = uid then
    return true;
  end if;
  update private.match_parts set user_id = uid, seen = null where code = p_code and user_id = x.user_id and data is not null;
  update private.traps set user_id = uid, seen = null where code = p_code and user_id = x.user_id;
  update private.matches set made_by = uid where code = p_code and made_by = x.user_id;
  insert into private.mailboxes (user_id, email, ok, asked) select uid, b.email, true, private.clock() from private.mailboxes b where b.user_id = x.user_id and b.ok on conflict (user_id) do nothing;
  delete from private.messages where code = p_code and user_id = x.user_id;
  delete from private.passes where key = p_key or (user_id = uid and code = p_code);
  insert into private.passes (key, user_id, code, made) values (p_key, uid, p_code, x.made);   -- the same link goes on working here
  return true;
end $$;

-- Supabase's own tools: pg_net makes the call to the sending program, and pg_cron looks once a minute. A test database has neither.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
  end if;
  if to_regnamespace('cron') is not null then
    perform cron.schedule('corkboard-messages', '* * * * *', 'select private.every_minute()');
  end if;
end $$;

-- Accounts ---------------------------------------------------------------------------------
-- A signed-in player's name, made the first time it is asked for. Guests (anonymous sign-ins) have none.
create or replace function public.my_profile() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  p public.profiles;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    return jsonb_build_object('guest', true);
  end if;
  select * into p from public.profiles where id = uid;
  while p.id is null loop
    begin
      insert into public.profiles (id, display_name) values (uid, private.random_name()) returning * into p;
    exception when unique_violation then
      select * into p from public.profiles where id = uid;   -- made by a call at the same moment, or the name was taken: try again
    end;
  end loop;
  return jsonb_build_object('guest', false, 'name', p.display_name) || case when private.is_owner() then '{"owner": true}'::jsonb else '{}'::jsonb end;
end $$;

create or replace function public.set_display_name(p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  n text := regexp_replace(trim(p_name), '\s+', ' ', 'g');
begin
  if uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Sign in to choose a name';
  end if;
  if n !~ '^[A-Za-z0-9][A-Za-z0-9 ._-]{1,22}[A-Za-z0-9]$' then
    raise exception 'Use 3 to 24 letters, numbers, spaces, dots, dashes or underscores';
  end if;
  if private.name_blocked(n) then
    raise exception 'Please choose a different name';
  end if;
  perform public.my_profile();
  begin
    update public.profiles set display_name = n where id = uid;
  exception when unique_violation then
    raise exception 'That name is taken';
  end;
  return jsonb_build_object('guest', false, 'name', n);
end $$;

-- Everything stored about this player, as one file.
create or replace function public.my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'profile', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'daily_results', coalesce((select jsonb_agg(to_jsonb(pl) - 'user_id' order by pl.day, pl.game) from public.plays pl where pl.user_id = auth.uid()), '[]'::jsonb),
    'dailies_opened', coalesce((select jsonb_agg(to_jsonb(o) - 'user_id' order by o.day, o.game) from private.opens o where o.user_id = auth.uid()), '[]'::jsonb),
    'practice_progress', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from public.saves s where s.user_id = auth.uid()), '[]'::jsonb),
    'games_with_friends', coalesce((select jsonb_agg(jsonb_build_object('code', q.code, 'game', m.head ->> 'game', 'last_move', m.touched, 'you', q.data) order by m.touched, q.code, q.part)
      from private.match_parts q join private.matches m on m.code = q.code where q.user_id = auth.uid() and q.data is not null), '[]'::jsonb),
    'traps_set', coalesce((select jsonb_agg(to_jsonb(t) - 'user_id' order by t.made) from private.traps t where t.user_id = auth.uid()), '[]'::jsonb),
    'traps_tried', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' order by x.at) from private.trap_tries x where x.user_id = auth.uid()), '[]'::jsonb),
    'messages', jsonb_build_object(
      'email', (select jsonb_build_object('address', b.email, 'confirmed', b.ok) from private.mailboxes b where b.user_id = auth.uid()),
      'devices', coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'address', d.token, 'since', d.made) order by d.made) from private.devices d where d.user_id = auth.uid()), '[]'::jsonb),
      'recent', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'id' order by x.made) from private.messages x where x.user_id = auth.uid()), '[]'::jsonb)))
$$;

-- Delete the account and everything linked to it.
create or replace function public.delete_my_account() returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Looking after the leaderboards -----------------------------------------------------------
-- For the site's owner, in the Supabase SQL editor. Nobody else can run these. Hoodwink's ID is red-herring.
--   select private.hide_player('Some Name');      -- off every leaderboard (private.show_player puts them back)
--   select private.remove_result('Some Name', 'red-herring', '2027-01-05');   -- one result off (private.restore_result)
--   select p.display_name, pl.* from public.plays pl join public.profiles p on p.id = pl.user_id where pl.flag is not null;
create or replace function private.hide_player(p_name text) returns text
language plpgsql volatile set search_path = '' as $$
begin
  update public.profiles set hidden = true where lower(display_name) = lower(trim(p_name));
  return case when found then p_name || ' is hidden from the leaderboards' else 'No player is called ' || p_name end;
end $$;

create or replace function private.show_player(p_name text) returns text
language plpgsql volatile set search_path = '' as $$
begin
  update public.profiles set hidden = false where lower(display_name) = lower(trim(p_name));
  return case when found then p_name || ' is back on the leaderboards' else 'No player is called ' || p_name end;
end $$;

create or replace function private.remove_result(p_name text, p_game text, p_day date) returns text
language plpgsql volatile set search_path = '' as $$
begin
  update public.plays set flag = 'removed'
   where game = p_game and day = p_day and user_id = (select id from public.profiles where lower(display_name) = lower(trim(p_name)));
  return case when found then 'Removed ' || p_name || '''s result for ' || p_game || ' on ' || p_day else 'No such result' end;
end $$;

create or replace function private.restore_result(p_name text, p_game text, p_day date) returns text
language plpgsql volatile set search_path = '' as $$
begin
  update public.plays set flag = null
   where game = p_game and day = p_day and user_id = (select id from public.profiles where lower(display_name) = lower(trim(p_name)));
  return case when found then 'Put back ' || p_name || '''s result for ' || p_game || ' on ' || p_day else 'No such result' end;
end $$;

-- Traffic ----------------------------------------------------------------------------------
-- The site's own visitor counts, for its owner. There are no cookies, and nobody is followed from one day to the
-- next. Each page view notes the page, the site the visitor came from, the country and the kind of device. To count
-- people as well as views, the visitor's address and browser are scrambled together with a key that is thrown away
-- when the day is over. The address itself is never written down, and once a day ends only its totals are kept.
-- traffic_zone is whose midnight ends a day. Views past the two limits aren't counted, so nobody can fill the database.
alter table private.settings add column if not exists traffic_zone text not null default 'Europe/Amsterdam';
alter table private.settings add column if not exists views_per_visitor int not null default 500;
alter table private.settings add column if not exists views_per_day int not null default 100000;

-- The days still being counted, each with its key. A day's row and its views go when its totals are made.
create table if not exists private.traffic_days (
  day date primary key,
  salt bytea not null,
  sent int not null default 0
);
create table if not exists private.views (
  at timestamptz not null,
  day date not null,
  visitor bytea not null,
  page text not null,
  did text not null default '',       -- '' for a page view, or what the visitor did there: start, solve, lose or share
  source text not null default '',    -- where they came from, on the view that began the visit
  country text not null default '',
  device text not null default ''
);
create index if not exists views_by_visitor on private.views (day, visitor);
-- What's kept: for each day, the visitors and views in all, and for each page, source, country, device, hour and thing done.
create table if not exists private.traffic (
  day date not null,
  what text not null,
  name text not null,
  visitors int not null,
  views int not null,
  primary key (day, what, name)
);
-- Who may see the numbers. Add yourself in the SQL editor: select private.add_owner('Your Player Name');
create table if not exists private.owners (user_id uuid primary key references auth.users (id) on delete cascade);
alter table private.traffic_days enable row level security;
alter table private.views enable row level security;
alter table private.traffic enable row level security;
alter table private.owners enable row level security;

create or replace function private.is_owner() returns boolean
language sql stable set search_path = '' as $$ select exists (select 1 from private.owners where user_id = auth.uid()) $$;

create or replace function private.add_owner(p_name text) returns text
language plpgsql volatile set search_path = '' as $$
declare
  uid uuid := (select id from public.profiles where lower(display_name) = lower(trim(p_name)));
begin
  if uid is null then
    return 'No player is called ' || p_name;
  end if;
  insert into private.owners (user_id) values (uid) on conflict do nothing;
  return p_name || ' can see the site''s stats';
end $$;

create or replace function private.traffic_day() returns date
language sql stable set search_path = '' as $$
  select (private.clock() at time zone (select traffic_zone from private.settings))::date
$$;

-- The site a visitor came from, by one name however it was written. Coming back from signing in isn't an arrival.
create or replace function private.source(p_from text) returns text
language sql immutable set search_path = '' as $$
  with s as (select regexp_replace(lower(trim(coalesce(p_from, ''))), '^(www|m|l|lm|out|old|new|mobile|amp)\.', '') as h)
  select case
    when h = '' or h = 'corkboard.games' or h = 'accounts.google.com' or h ~ '(^|\.)supabase\.co$' then ''
    when h !~ '^[a-z0-9][a-z0-9.-]{0,59}$' then 'other'
    when h in ('mail.google.com', 'com.google.android.gm') then 'gmail'
    when h ~ '(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$' or h = 'com.google.android.googlequicksearchbox' then 'google'
    when h ~ '(^|\.)reddit\.com$' or h = 'com.reddit.frontpage' then 'reddit'
    when h in ('t.co', 'x.com', 'twitter.com') then 'x'
    when h ~ '(^|\.)(facebook|instagram|bing|linkedin|pinterest|youtube|whatsapp|discord|duckduckgo)\.com$'
      then substring(h from '(facebook|instagram|bing|linkedin|pinterest|youtube|whatsapp|discord|duckduckgo)\.com$')
    else h end
  from s
$$;

-- One day's totals, from its views.
create or replace function private.day_totals(p_day date) returns table (what text, name text, visitors int, views int)
language sql stable set search_path = '' as $$
  with a as (select * from private.views v where v.day = p_day), v as (select * from a where did = ''), t as (
    select 'all' as what, '' as name, count(distinct visitor)::int as visitors, count(*)::int as views from v having count(*) > 0
    union all select 'page', page, count(distinct visitor)::int, count(*)::int from v group by page
    union all select 'source', source, count(distinct visitor)::int, count(*)::int from v where source <> '' group by source
    union all select 'country', country, count(distinct visitor)::int, count(*)::int from v where country <> '' group by country
    union all select 'device', device, count(distinct visitor)::int, count(*)::int from v where device <> '' group by device
    union all select 'hour', h, count(distinct visitor)::int, count(*)::int
                from (select visitor, to_char(at at time zone (select traffic_zone from private.settings), 'HH24') as h from v) x group by h
    union all select 'did', page || ':' || did, count(distinct visitor)::int, count(*)::int from a where did <> '' group by page, did
  )
  select what, name, visitors, views
  from (select t.*, row_number() over (partition by t.what order by t.visitors desc, t.views desc, t.name) as r from t) x
  where r <= 200
$$;

-- Turn every day that has ended into totals, and forget its views and its key.
create or replace function private.close_days() returns void
language plpgsql volatile set search_path = '' as $$
declare
  d date;
begin
  for d in select day from private.traffic_days where day < private.traffic_day() order by day for update skip locked loop
    insert into private.traffic (day, what, name, visitors, views)
      select d, t.what, t.name, t.visitors, t.views from private.day_totals(d) t
      on conflict do nothing;
    delete from private.views where day = d;
    delete from private.traffic_days where day = d;
  end loop;
end $$;

-- The site calls this for each page view, and when a visitor starts, solves or loses an older puzzle or copies a result.
-- Programs that say they are robots aren't counted.
create or replace function public.hit(p_page text, p_did text default '', p_from text default '', p_device text default '') returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  head jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  agent text := coalesce(head ->> 'user-agent', '');
  -- Cloudflare, in front of the database, writes cf-connecting-ip itself. x-forwarded-for can begin with anything the caller likes.
  address text := coalesce(head ->> 'cf-connecting-ip', head ->> 'x-real-ip', split_part(coalesce(head ->> 'x-forwarded-for', ''), ',', 1));
  v_country text := upper(coalesce(head ->> 'cf-ipcountry', ''));
  v_day date := private.traffic_day();
  v_salt bytea;
  v_sent int;
  who bytea;
begin
  if p_page is null or p_page !~ '^[a-z][a-z-]{0,39}$' or coalesce(p_did, '') !~ '^(|start|solve|lose|share)$' then
    return;
  end if;
  if agent = '' or agent ~* '((?<!cu)bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|wget|python|axios)' then
    perform private.close_days();   -- the daily keep-awake job comes by this way, so a day is closed even when nobody visits after it
    return;
  end if;
  insert into private.traffic_days as t (day, salt, sent)
    values (v_day, uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()), 1)
    on conflict (day) do update set sent = t.sent + 1
    returning t.salt, t.sent into v_salt, v_sent;
  if v_sent = 1 then
    perform private.close_days();   -- a new day has begun
  end if;
  if v_sent > (select views_per_day from private.settings) then
    return;
  end if;
  who := substring(sha256(v_salt || convert_to(address || ' ' || agent, 'UTF8')) from 1 for 8);
  if (select count(*) from private.views where day = v_day and visitor = who) >= (select views_per_visitor from private.settings) then
    return;
  end if;
  insert into private.views (at, day, visitor, page, did, source, country, device)
    values (private.clock(), v_day, who, p_page, coalesce(p_did, ''), private.source(p_from),
            case when v_country ~ '^[A-Z]{2}$' and v_country <> 'XX' then v_country else '' end,
            case when p_device in ('phone', 'tablet', 'computer') then p_device else '' end);
end $$;

-- Everything the stats page shows, for the last p_days days including today, or since the start when p_days is null.
-- Visitor counts begin the day the counting went live; players, results and accounts go back to the launch.
create or replace function public.site_stats(p_days int default 30) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_zone text := (select traffic_zone from private.settings);
  v_today date := private.traffic_day();
  v_since date;
  v_first date;
  v_launch date;
  n int;
  out jsonb;
begin
  if not private.is_owner() then
    raise exception 'Only the site''s owner can see this';
  end if;
  perform private.close_days();
  v_since := least((select min(day) from private.traffic), (select min(day) from private.traffic_days));
  v_launch := least((select min((started_at at time zone v_zone)::date) from public.plays),
                    (select min((created_at at time zone v_zone)::date) from public.profiles));
  v_first := case when p_days is null then coalesce(least(v_since, v_launch), v_today)
                  else v_today - least(greatest(p_days, 1), 1000) + 1 end;
  n := v_today - v_first + 1;
  with t as (
    select day, what, name, visitors, views from private.traffic where day >= v_first - n
    union all
    select v_today, x.what, x.name, x.visitors, x.views from private.day_totals(v_today) x
  ), p as (
    select user_id, game, day, status, mistakes, (started_at at time zone v_zone)::date as began, (finished_at at time zone v_zone)::date as ended from public.plays
  ), o as (
    select user_id, game, day, (opened_at at time zone v_zone)::date as began from private.opens
  ), j as (
    select (created_at at time zone v_zone)::date as began from public.profiles
  ), played as (
    select began as day, count(distinct user_id) as players from p group by began
  ), joined as (
    select began as day, count(*) as accounts from j group by began
  ), lists as (
    select what, name, sum(visitors)::int as visitors, sum(views)::int as views,
           row_number() over (partition by what order by sum(visitors) desc, sum(views) desc, name) as r
    from t where day >= v_first and what in ('page', 'source', 'country', 'device', 'did', 'hour') group by what, name
  )
  select jsonb_build_object(
    'zone', v_zone,
    'today', v_today,
    'hour', extract(hour from private.clock() at time zone v_zone)::int,
    'from', v_first,
    'since', v_since,
    'now', (select count(distinct visitor) from private.views where at > private.clock() - interval '30 minutes'),
    'days', (select jsonb_agg(jsonb_build_object(
                'day', d.day, 'visitors', coalesce(a.visitors, 0), 'views', coalesce(a.views, 0),
                'players', coalesce(played.players, 0), 'joined', coalesce(joined.accounts, 0)) order by d.day)
             from (select g::date as day from generate_series(v_first::timestamp, v_today::timestamp, interval '1 day') g) d
             left join t a on a.day = d.day and a.what = 'all'
             left join played on played.day = d.day
             left join joined on joined.day = d.day),
    'before', jsonb_build_object(
      'visitors', case when v_since <= v_first - n then (select coalesce(sum(visitors), 0) from t where what = 'all' and day < v_first) end,
      'views', case when v_since <= v_first - n then (select coalesce(sum(views), 0) from t where what = 'all' and day < v_first) end,
      'players', case when v_launch <= v_first - n then (select count(distinct user_id) from p where began >= v_first - n and began < v_first) end,
      'joined', case when v_launch <= v_first - n then (select count(*) from j where began >= v_first - n and began < v_first) end),
    'players', (select count(distinct user_id) from p where began >= v_first),
    'back', (select count(*) from (select user_id from p where began >= v_first group by user_id having count(distinct began) > 1) x),
    'joined', (select count(*) from j where began >= v_first),
    'accounts', (select count(*) from j),
    'lists', coalesce((select jsonb_object_agg(what, rows) from (
                select what, jsonb_agg(jsonb_build_object('name', name, 'visitors', visitors, 'views', views) order by r) as rows
                from lists where r <= 60 group by what) x), '{}'::jsonb),
    'games', (select jsonb_object_agg(g, jsonb_build_object(
                'opened', (select count(*) from (select user_id, day from o where o.game = g and o.began >= v_first
                                                 union select user_id, day from p where p.game = g and p.began >= v_first) u),
                'finished', (select count(*) from p where p.game = g and p.status <> 'play' and p.ended >= v_first),
                'solved', (select count(*) from p where p.game = g and p.status = 'won' and p.ended >= v_first),
                'mistakes', (select round(avg(p.mistakes), 1) from p where p.game = g and p.status = 'won' and p.ended >= v_first)))
              from unnest(array['red-herring', 'knot', 'thread-the-needle', 'running-stitch']) g)
  ) into out;
  return out;
end $$;

-- Who may call what ------------------------------------------------------------------------
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.get_daily(text, date), public.daily_days(text), public.submit_guess(text, date, text[]),
                       public.leaderboard(text, date), public.leaderboard_all(text), public.leaderboard_week(text, date),
                       public.my_profile(), public.set_display_name(text), public.my_data(), public.my_stats(), public.delete_my_account(),
                       public.hit(text, text, text, text), public.site_stats(int),
                       public.start_match(text, jsonb, jsonb), public.play_match(text, int, jsonb), public.match_dailies(text), public.my_games(),
                       public.set_trap(text, text, jsonb), public.see_trap(text), public.try_trap(text, jsonb, text), public.drop_trap(text),
                       public.my_messages(text), public.add_device(text, text, jsonb), public.drop_device(text), public.renew_device(text, text, jsonb),
                       public.set_email(text), public.answer_email(uuid, boolean), public.use_pass(text, uuid),
                       public.take_messages(boolean), public.drop_devices(bigint[]), public.push_keys(jsonb)
  from public, anon, authenticated;
grant execute on function public.leaderboard(text, date), public.leaderboard_all(text), public.leaderboard_week(text, date),
                          public.hit(text, text, text, text), public.see_trap(text), public.my_messages(text), public.renew_device(text, text, jsonb),
                          public.answer_email(uuid, boolean) to anon, authenticated;
grant execute on function public.get_daily(text, date), public.daily_days(text), public.submit_guess(text, date, text[]),
                          public.my_profile(), public.set_display_name(text), public.my_data(), public.my_stats(), public.delete_my_account(),
                          public.site_stats(int), public.start_match(text, jsonb, jsonb), public.play_match(text, int, jsonb), public.match_dailies(text),
                          public.my_games(), public.set_trap(text, text, jsonb), public.try_trap(text, jsonb, text), public.drop_trap(text),
                          public.add_device(text, text, jsonb), public.drop_device(text), public.set_email(text), public.use_pass(text, uuid)
  to authenticated;
grant execute on function public.take_messages(boolean), public.drop_devices(bigint[]), public.push_keys(jsonb), public.answer_email(uuid, boolean) to service_role;
