-- Crias Torneio: schema, RPC functions. Paste whole file into the Supabase SQL Editor.
--
-- Contract: every RPC except get_state/get_crests returns json
--   {"ok": true, "data": <value|null>}  or  {"ok": false, "error": "<code>"}
-- Rule errors are RETURNED, never raised: a raised exception rolls back the
-- transaction, which would undo the failed-PIN counter that drives the lockout.

create table if not exists teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  crest text,
  crest_v int not null default 0
);
-- Grupo da 1ª fase ('A' ou 'B'); vazio até os jogos serem gerados.
alter table teams add column if not exists grp text check (grp in ('A', 'B'));

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  gender text not null check (gender in ('F', 'M')),
  team_id uuid references teams (id) on delete set null,
  pin_hash text,
  registered_at timestamptz,
  failed_attempts int not null default 0,
  locked_until timestamptz
);

create table if not exists matches (
  id uuid primary key default gen_random_uuid(),
  phase text not null check (phase in ('grupo', 'ouro', 'prata')),
  stage text not null check (stage in ('grupo', 'semi1', 'semi2', 'terceiro', 'final')),
  seq int not null,
  team_a uuid references teams (id),
  team_b uuid references teams (id),
  score_a int,
  score_b int,
  status text not null default 'agendado' check (status in ('agendado', 'ao_vivo', 'encerrado')),
  -- deferred only inside admin_move_match, which swaps two seq values
  constraint matches_seq_key unique (seq) deferrable initially immediate
);

create table if not exists votes (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references matches (id) on delete cascade,
  voter_id uuid not null references players (id),
  female_player_id uuid references players (id),
  male_player_id uuid references players (id),
  created_at timestamptz not null default now(),
  unique (match_id, voter_id)
);

create table if not exists settings (
  id boolean primary key default true check (id),
  admin_hash text,
  mvp_revealed boolean not null default false
);
insert into settings (id) values (true) on conflict do nothing;

alter table teams enable row level security;
alter table players enable row level security;
alter table matches enable row level security;
alter table votes enable row level security;
alter table settings enable row level security;

-- Supabase grants table AND function privileges to anon/authenticated by default
-- (alter default privileges), so every revoke below names anon explicitly.
revoke all on teams, players, matches, votes, settings from anon, authenticated;

-- ---------------------------------------------------------------- helpers

create or replace function _ok(p_data json default null) returns json
language sql immutable as $$ select json_build_object('ok', true, 'data', p_data) $$;

create or replace function _err(p_code text) returns json
language sql immutable as $$ select json_build_object('ok', false, 'error', p_code) $$;

-- Returns null on success, otherwise the error code. Updates the lockout counters.
create or replace function _player_auth(p_player uuid, p_pin text) returns text
language plpgsql security definer set search_path = public as $$
declare pl players;
begin
  select * into pl from players where id = p_player for update;
  if not found or pl.pin_hash is null then return 'not_registered'; end if;
  if pl.locked_until is not null and pl.locked_until > now() then return 'locked'; end if;
  if pl.pin_hash is distinct from encode(sha256(convert_to(p_player::text || ':' || coalesce(p_pin, ''), 'utf8')), 'hex') then
    if pl.failed_attempts + 1 >= 5 then
      update players set failed_attempts = 0, locked_until = now() + interval '10 minutes' where id = p_player;
    else
      update players set failed_attempts = failed_attempts + 1 where id = p_player;
    end if;
    return 'wrong_pin';
  end if;
  update players set failed_attempts = 0, locked_until = null where id = p_player;
  return null;
end $$;

-- No lockout on purpose: a global lock would let any visitor block score entry.
create or replace function _admin_auth(p_admin text) returns text
language sql stable security definer set search_path = public as $$
  select case when (select admin_hash from settings) is not distinct from
    encode(sha256(convert_to('admin:' || coalesce(p_admin, ''), 'utf8')), 'hex')
    and (select admin_hash from settings) is not null
  then null else 'wrong_admin_pin' end
$$;

create or replace function _mvp() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('player_id', pid, 'votes', n) order by n desc, pid), '[]'::json)
  from (
    select pid, count(*)::int as n
    from (select female_player_id as pid from votes union all select male_player_id from votes) x
    where pid is not null
    group by pid
  ) t
$$;

-- Fills final/terceiro of one bracket from its semis while both are still 'agendado'.
create or replace function _sync_bracket(p_phase text) returns void
language plpgsql security definer set search_path = public as $$
declare s1 matches; s2 matches; both_done boolean;
begin
  select * into s1 from matches where phase = p_phase and stage = 'semi1';
  select * into s2 from matches where phase = p_phase and stage = 'semi2';
  if s1.id is null or s2.id is null then return; end if;
  both_done := s1.status = 'encerrado' and s2.status = 'encerrado';
  update matches set
    team_a = case when both_done then (case when stage = 'final' then
                (case when s1.score_a > s1.score_b then s1.team_a else s1.team_b end)
              else (case when s1.score_a > s1.score_b then s1.team_b else s1.team_a end) end) end,
    team_b = case when both_done then (case when stage = 'final' then
                (case when s2.score_a > s2.score_b then s2.team_a else s2.team_b end)
              else (case when s2.score_a > s2.score_b then s2.team_b else s2.team_a end) end) end
  where phase = p_phase and stage in ('final', 'terceiro') and status = 'agendado'
    and not exists (
      select 1 from matches x where x.phase = p_phase and x.stage in ('final', 'terceiro') and x.status <> 'agendado'
    );
end $$;

revoke all on function _ok(json), _err(text), _player_auth(uuid, text), _admin_auth(text), _mvp(), _sync_bracket(text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------- public reads

create or replace function get_state() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'teams', (select coalesce(json_agg(json_build_object('id', id, 'name', name, 'crest_v', crest_v, 'grp', grp) order by name), '[]'::json) from teams),
    'players', (select coalesce(json_agg(json_build_object(
        'id', id, 'name', name, 'gender', gender, 'team_id', team_id, 'registered', pin_hash is not null
      ) order by name), '[]'::json) from players),
    'matches', (select coalesce(json_agg(json_build_object(
        'id', id, 'phase', phase, 'stage', stage, 'seq', seq, 'team_a', team_a, 'team_b', team_b,
        'score_a', score_a, 'score_b', score_b, 'status', status
      ) order by seq), '[]'::json) from matches),
    'tallies', (select coalesce(json_agg(json_build_object('match_id', match_id, 'player_id', pid, 'votes', n) order by match_id, pid), '[]'::json)
      from (
        select match_id, pid, count(*)::int as n
        from (select match_id, female_player_id as pid from votes union all select match_id, male_player_id from votes) x
        where pid is not null
        group by match_id, pid
      ) t),
    'mvp_revealed', (select mvp_revealed from settings),
    'mvp', case when (select mvp_revealed from settings) then _mvp() else '[]'::json end
  )
$$;

create or replace function get_crests() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('team_id', id, 'crest', crest) order by name), '[]'::json)
  from teams where crest is not null
$$;

-- ---------------------------------------------------------------- player auth

create or replace function register(p_player uuid, p_pin text) returns json
language plpgsql security definer set search_path = public as $$
declare pl players;
begin
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then return _err('invalid_pin'); end if;
  select * into pl from players where id = p_player for update;
  if not found then return _err('not_found'); end if;
  if pl.pin_hash is not null then return _err('already_registered'); end if;
  update players set
    pin_hash = encode(sha256(convert_to(p_player::text || ':' || p_pin, 'utf8')), 'hex'),
    registered_at = now(), failed_attempts = 0, locked_until = null
  where id = p_player;
  return _ok();
end $$;

create or replace function login(p_player uuid, p_pin text) returns json
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  e := _player_auth(p_player, p_pin);
  if e is not null then return _err(e); end if;
  return _ok();
end $$;

create or replace function cast_vote(p_player uuid, p_pin text, p_match uuid, p_female uuid, p_male uuid) returns json
language plpgsql security definer set search_path = public as $$
declare e text; m matches;
begin
  e := _player_auth(p_player, p_pin);
  if e is not null then return _err(e); end if;
  select * into m from matches where id = p_match;
  if not found or m.status <> 'encerrado' then return _err('match_not_finished'); end if;
  if exists (select 1 from votes where match_id = p_match and voter_id = p_player) then
    return _err('already_voted');
  end if;
  if p_female = p_player or p_male = p_player then return _err('self_vote'); end if;
  if p_female is not null and not exists (
       select 1 from players where id = p_female and gender = 'F' and team_id in (m.team_a, m.team_b)) then
    return _err('invalid_choice');
  end if;
  if p_male is not null and not exists (
       select 1 from players where id = p_male and gender = 'M' and team_id in (m.team_a, m.team_b)) then
    return _err('invalid_choice');
  end if;
  if p_female is null and exists (
       select 1 from players where gender = 'F' and team_id in (m.team_a, m.team_b) and id <> p_player) then
    return _err('choice_required');
  end if;
  if p_male is null and exists (
       select 1 from players where gender = 'M' and team_id in (m.team_a, m.team_b) and id <> p_player) then
    return _err('choice_required');
  end if;
  -- _player_auth's "for update" already serializes calls from the same voter; this is the net.
  insert into votes (match_id, voter_id, female_player_id, male_player_id)
  values (p_match, p_player, p_female, p_male)
  on conflict (match_id, voter_id) do nothing;
  if not found then return _err('already_voted'); end if;
  return _ok();
end $$;

create or replace function my_votes(p_player uuid, p_pin text) returns json
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  e := _player_auth(p_player, p_pin);
  if e is not null then return _err(e); end if;
  return _ok((
    select coalesce(json_agg(json_build_object(
      'match_id', match_id, 'female_player_id', female_player_id,
      'male_player_id', male_player_id, 'created_at', created_at
    ) order by created_at), '[]'::json)
    from votes where voter_id = p_player
  ));
end $$;

create or replace function set_crest(p_player uuid, p_pin text, p_team uuid, p_crest text) returns json
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  e := _player_auth(p_player, p_pin);
  if e is not null then return _err(e); end if;
  if not exists (select 1 from players where id = p_player and team_id = p_team) then
    return _err('not_your_team');
  end if;
  if length(p_crest) > 60000 then return _err('crest_too_large'); end if;
  -- Só imagem embutida: uma URL externa seria buscada pelo navegador de todo visitante.
  if p_crest is null or p_crest not like 'data:image/%' then return _err('invalid_input'); end if;
  update teams set crest = p_crest, crest_v = crest_v + 1 where id = p_team;
  return _ok();
end $$;

-- ---------------------------------------------------------------- organizer

create or replace function admin_check(p_admin text) returns json
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  return _ok();
end $$;

create or replace function admin_save_team(p_admin text, p_id uuid, p_name text) returns json
language plpgsql security definer set search_path = public as $$
declare e text; v_id uuid;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  if p_name is null or btrim(p_name) = '' then return _err('name_required'); end if;
  if p_id is null then
    if (select count(*) from teams) >= 8 then return _err('too_many_teams'); end if;
    insert into teams (name) values (btrim(p_name)) returning id into v_id;
  else
    update teams set name = btrim(p_name) where id = p_id returning id into v_id;
  end if;
  return _ok(to_json(v_id));
end $$;

create or replace function admin_delete_team(p_admin text, p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  if exists (select 1 from matches where team_a = p_id or team_b = p_id) then
    return _err('team_has_matches');
  end if;
  delete from teams where id = p_id;
  return _ok();
end $$;

create or replace function admin_set_crest(p_admin text, p_team uuid, p_crest text) returns json
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  if length(p_crest) > 60000 then return _err('crest_too_large'); end if;
  -- Só imagem embutida: uma URL externa seria buscada pelo navegador de todo visitante.
  if p_crest is null or p_crest not like 'data:image/%' then return _err('invalid_input'); end if;
  update teams set crest = p_crest, crest_v = crest_v + 1 where id = p_team;
  return _ok();
end $$;

create or replace function admin_add_player(p_admin text, p_name text, p_gender text) returns json
language plpgsql security definer set search_path = public as $$
declare e text; v_id uuid;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  if p_name is null or btrim(p_name) = '' then return _err('name_required'); end if;
  if coalesce(p_gender, '') not in ('F', 'M') then return _err('invalid_input'); end if;
  insert into players (name, gender) values (btrim(p_name), p_gender) returning id into v_id;
  return _ok(to_json(v_id));
end $$;

create or replace function admin_set_player_team(p_admin text, p_player uuid, p_team uuid) returns json
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  update players set team_id = p_team where id = p_player;
  return _ok();
end $$;

create or replace function admin_reset_player(p_admin text, p_player uuid) returns json
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  update players set pin_hash = null, registered_at = null, failed_attempts = 0, locked_until = null
  where id = p_player;
  return _ok();
end $$;

create or replace function admin_generate_group(p_admin text, p_pairs json) returns json
language plpgsql security definer set search_path = public as $$
declare e text; n int; n_distinct int; all_valid boolean; ga uuid[]; gb uuid[];
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  if (select count(*) from teams) <> 8 then return _err('need_8_teams'); end if;
  if exists (select 1 from matches where phase = 'grupo') then return _err('group_exists'); end if;
  -- p_pairs = {"a": [4 times], "b": [4 times], "pairs": [[x, y], ...]}: 12 jogos, todos contra todos dentro de cada grupo.
  begin
    select array_agg(v::uuid) into ga from json_array_elements_text(p_pairs -> 'a') as v;
    select array_agg(v::uuid) into gb from json_array_elements_text(p_pairs -> 'b') as v;
    select count(*), count(distinct least(a, b)::text || greatest(a, b)::text),
           coalesce(bool_and(len = 2 and a <> b
             and ((a = any (ga) and b = any (ga)) or (a = any (gb) and b = any (gb)))), false)
      into n, n_distinct, all_valid
    from (
      select json_array_length(pair) as len, (pair ->> 0)::uuid as a, (pair ->> 1)::uuid as b
      from json_array_elements(p_pairs -> 'pairs') as pair
    ) x;
  exception when others then
    return _err('invalid_input');
  end;
  if coalesce(cardinality(ga), 0) <> 4 or coalesce(cardinality(gb), 0) <> 4
     or (select count(distinct t) from unnest(ga || gb) as t) <> 8
     or (select count(*) from teams where id = any (ga || gb)) <> 8
     or n <> 12 or n_distinct <> 12 or not coalesce(all_valid, false) then
    return _err('invalid_input');
  end if;
  update teams set grp = case when id = any (ga) then 'A' else 'B' end where id is not null;
  insert into matches (phase, stage, seq, team_a, team_b)
  select 'grupo', 'grupo', ord::int, (pair ->> 0)::uuid, (pair ->> 1)::uuid
  from json_array_elements(p_pairs -> 'pairs') with ordinality as t(pair, ord);
  return _ok();
end $$;

create or replace function admin_reset_group(p_admin text) returns json
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  if exists (select 1 from matches where phase in ('ouro', 'prata')) then return _err('bracket_exists'); end if;
  if exists (select 1 from matches where phase = 'grupo' and status <> 'agendado') then
    return _err('group_started');
  end if;
  delete from matches where phase = 'grupo';
  update teams set grp = null where id is not null;
  return _ok();
end $$;

create or replace function admin_set_match(p_admin text, p_match uuid, p_status text, p_score_a int, p_score_b int) returns json
language plpgsql security definer set search_path = public as $$
declare e text; m matches;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  if p_status is null or p_status not in ('agendado', 'ao_vivo', 'encerrado') then
    return _err('invalid_input');
  end if;
  select * into m from matches where id = p_match for update;
  if not found then return _err('invalid_input'); end if;
  if p_status <> 'agendado' and (m.team_a is null or m.team_b is null) then
    return _err('teams_missing');
  end if;
  if p_status = 'encerrado' then
    if p_score_a is null or p_score_b is null then return _err('score_required'); end if;
    if p_score_a = p_score_b then return _err('tie_not_allowed'); end if;
  end if;
  update matches set status = p_status, score_a = p_score_a, score_b = p_score_b where id = p_match;
  if m.stage in ('semi1', 'semi2') then perform _sync_bracket(m.phase); end if;
  return _ok();
end $$;

create or replace function admin_move_match(p_admin text, p_match uuid, p_dir int) returns json
language plpgsql security definer set search_path = public as $$
declare e text; a matches; b matches;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  if p_dir is null or p_dir not in (-1, 1) then return _err('invalid_input'); end if;
  select * into a from matches where id = p_match;
  select * into b from matches where seq = a.seq + p_dir;
  if a.id is null or b.id is null or a.status <> 'agendado' or b.status <> 'agendado' or (a.phase = 'grupo') <> (b.phase = 'grupo') then
    return _err('cannot_move');
  end if;
  set constraints matches_seq_key deferred;
  update matches set seq = case when id = a.id then b.seq else a.seq end where id in (a.id, b.id);
  set constraints matches_seq_key immediate;
  return _ok();
end $$;

create or replace function admin_generate_bracket(p_admin text, p_ouro uuid[], p_prata uuid[]) returns json
language plpgsql security definer set search_path = public as $$
declare e text; base int;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  if not exists (select 1 from matches where phase = 'grupo')
     or exists (select 1 from matches where phase = 'grupo' and status <> 'encerrado') then
    return _err('group_not_finished');
  end if;
  if exists (select 1 from matches where phase in ('ouro', 'prata')) then return _err('bracket_exists'); end if;
  if coalesce(cardinality(p_ouro), 0) <> 4 or coalesce(cardinality(p_prata), 0) <> 4
     or (select count(distinct t) from unnest(p_ouro || p_prata) as t) <> 8
     or (select count(*) from teams where id = any (p_ouro || p_prata)) <> 8 then
    return _err('invalid_input');
  end if;
  select max(seq) into base from matches;
  insert into matches (phase, stage, seq, team_a, team_b) values
    ('prata', 'semi1', base + 1, p_prata[1], p_prata[4]),
    ('prata', 'semi2', base + 2, p_prata[2], p_prata[3]),
    ('ouro', 'semi1', base + 3, p_ouro[1], p_ouro[4]),
    ('ouro', 'semi2', base + 4, p_ouro[2], p_ouro[3]),
    ('prata', 'terceiro', base + 5, null, null),
    ('ouro', 'terceiro', base + 6, null, null),
    ('prata', 'final', base + 7, null, null),
    ('ouro', 'final', base + 8, null, null);
  return _ok();
end $$;

create or replace function admin_reset_bracket(p_admin text) returns json
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  if exists (select 1 from matches where phase in ('ouro', 'prata') and status = 'encerrado') then
    return _err('bracket_started');
  end if;
  delete from matches where phase in ('ouro', 'prata');
  return _ok();
end $$;

create or replace function admin_mvp(p_admin text) returns json
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  return _ok(_mvp());
end $$;

create or replace function admin_reveal_mvp(p_admin text, p_revealed boolean) returns json
language plpgsql security definer set search_path = public as $$
declare e text;
begin
  e := _admin_auth(p_admin);
  if e is not null then return _err(e); end if;
  update settings set mvp_revealed = coalesce(p_revealed, false) where id;
  return _ok();
end $$;

grant execute on function
  get_state(), get_crests(),
  register(uuid, text), login(uuid, text),
  cast_vote(uuid, text, uuid, uuid, uuid), my_votes(uuid, text), set_crest(uuid, text, uuid, text),
  admin_check(text), admin_save_team(text, uuid, text), admin_delete_team(text, uuid),
  admin_set_crest(text, uuid, text), admin_add_player(text, text, text),
  admin_set_player_team(text, uuid, uuid), admin_reset_player(text, uuid),
  admin_generate_group(text, json), admin_reset_group(text),
  admin_set_match(text, uuid, text, int, int), admin_move_match(text, uuid, int),
  admin_generate_bracket(text, uuid[], uuid[]), admin_reset_bracket(text),
  admin_mvp(text), admin_reveal_mvp(text, boolean)
to anon;

-- Defina o PIN de organizador (8 a 32 caracteres; use pelo menos 8, ele nao tem bloqueio por tentativas):
-- update settings set admin_hash = encode(sha256(convert_to('admin:' || 'SEU_PIN', 'utf8')), 'hex');
