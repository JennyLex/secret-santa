-- Тайный Санта Appstero · схема для Supabase
-- Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Таблицы с префиксом santa_ — квест и другие проекты не затрагиваются.
-- Пароль организатора задаётся в самом конце файла.

create extension if not exists pgcrypto with schema extensions;

create table if not exists santa_config (
  id int primary key default 1 check (id = 1),
  deadline date not null default '2026-12-17',
  draw_date date default '2026-12-18',
  event_date date,
  event_time text default '',
  budget text default '',
  place text default '',
  rules text default '',
  drawn boolean not null default false,
  drawn_at timestamptz,
  admin_hash text
);
insert into santa_config (id) values (1) on conflict do nothing;

create table if not exists santa_people (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  away boolean not null default false,
  wish text not null default '',
  avoid text not null default '',
  contact text not null default '',
  pin_hash text not null,
  token uuid not null default gen_random_uuid(),
  fails int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists santa_pairs (
  giver uuid primary key references santa_people(id) on delete cascade,
  receiver uuid not null references santa_people(id) on delete cascade
);

-- Прямого доступа к таблицам ни у кого нет: только через функции ниже
alter table santa_config enable row level security;
alter table santa_people enable row level security;
alter table santa_pairs  enable row level security;
revoke all on santa_config, santa_people, santa_pairs from anon, authenticated;

-- ---------- помощники ----------
create or replace function santa_is_open() returns boolean
language sql stable security definer set search_path = public as $$
  select not drawn and now() < ((deadline + 1)::timestamp at time zone 'Europe/Warsaw')
  from santa_config where id = 1;
$$;

create or replace function santa_auth(p_id uuid, p_token uuid) returns santa_people
language plpgsql stable security definer set search_path = public as $$
declare r santa_people;
begin
  select * into r from santa_people where id = p_id and token = p_token;
  if not found then raise exception 'Сессия устарела — войди заново по почте и PIN'; end if;
  return r;
end $$;

create or replace function santa_admin(p_pass text) returns void
language plpgsql stable security definer set search_path = public, extensions as $$
declare h text;
begin
  select admin_hash into h from santa_config where id = 1;
  if h is null or p_pass is null or crypt(p_pass, h) <> h then raise exception 'Неверный пароль организатора'; end if;
end $$;

create or replace function santa_clean(s text, n int) returns text
language sql immutable as $$ select left(btrim(coalesce(s, '')), n) $$;

-- ---------- для всех ----------
create or replace function santa_state() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'config', (select json_build_object('deadline', deadline, 'drawDate', draw_date, 'eventDate', event_date,
                 'eventTime', event_time, 'budget', budget, 'place', place, 'rules', rules,
                 'drawn', drawn, 'drawnAt', drawn_at, 'open', santa_is_open())
               from santa_config where id = 1),
    'people', coalesce((select json_agg(json_build_object('id', id, 'name', name, 'away', away) order by created_at)
               from santa_people), '[]'::json),
    'pairs', (select count(*) from santa_pairs)
  );
$$;

create or replace function santa_register(p_email text, p_name text, p_away boolean, p_wish text,
  p_avoid text, p_contact text, p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare e text := lower(btrim(coalesce(p_email, ''))); r santa_people;
begin
  if not santa_is_open() then raise exception 'Запись закрыта'; end if;
  if e !~ '^[a-z0-9._%+-]+@appstero\.com$' then raise exception 'Нужна рабочая почта @appstero.com'; end if;
  if coalesce(p_pin, '') !~ '^\d{4}$' then raise exception 'PIN — это 4 цифры'; end if;
  if santa_clean(p_name, 40) = '' then raise exception 'Напиши имя'; end if;
  if exists (select 1 from santa_people where email = e) then
    raise exception 'Эта почта уже записана — нажми «Уже в игре? Войти»'; end if;
  insert into santa_people (email, name, away, wish, avoid, contact, pin_hash)
  values (e, santa_clean(p_name, 40), coalesce(p_away, false), santa_clean(p_wish, 600),
          santa_clean(p_avoid, 300), santa_clean(p_contact, 80), crypt(p_pin, gen_salt('bf')))
  returning * into r;
  return json_build_object('id', r.id, 'token', r.token);
end $$;

create or replace function santa_login(p_email text, p_pin text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r santa_people;
begin
  select * into r from santa_people where email = lower(btrim(coalesce(p_email, '')));
  if not found then raise exception 'Такой почты нет в списке участников'; end if;
  if r.fails >= 8 then raise exception 'Слишком много попыток — напиши организатору'; end if;
  if crypt(coalesce(p_pin, ''), r.pin_hash) <> r.pin_hash then
    update santa_people set fails = fails + 1 where id = r.id;
    return json_build_object('error', 'Неверный PIN'); end if;
  update santa_people set fails = 0 where id = r.id;
  return json_build_object('id', r.id, 'token', r.token);
end $$;

create or replace function santa_me(p_id uuid, p_token uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare r santa_people; t santa_people;
begin
  r := santa_auth(p_id, p_token);
  select p.* into t from santa_pairs x join santa_people p on p.id = x.receiver where x.giver = r.id;
  return json_build_object(
    'me', json_build_object('id', r.id, 'email', r.email, 'name', r.name, 'away', r.away,
                            'wish', r.wish, 'avoid', r.avoid, 'contact', r.contact),
    'target', case when t.id is null then null else json_build_object('name', t.name, 'away', t.away,
                            'wish', t.wish, 'avoid', t.avoid, 'contact', t.contact) end);
end $$;

create or replace function santa_update(p_id uuid, p_token uuid, p_name text, p_away boolean,
  p_wish text, p_avoid text, p_contact text) returns void
language plpgsql security definer set search_path = public as $$
declare r santa_people;
begin
  r := santa_auth(p_id, p_token);
  if not santa_is_open() then raise exception 'Запись закрыта — изменить анкету уже нельзя'; end if;
  if santa_clean(p_name, 40) = '' then raise exception 'Напиши имя'; end if;
  update santa_people set name = santa_clean(p_name, 40), away = coalesce(p_away, false),
    wish = santa_clean(p_wish, 600), avoid = santa_clean(p_avoid, 300), contact = santa_clean(p_contact, 80)
  where id = r.id;
end $$;

create or replace function santa_withdraw(p_id uuid, p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r santa_people;
begin
  r := santa_auth(p_id, p_token);
  if not santa_is_open() then raise exception 'Запись закрыта — напиши организатору'; end if;
  delete from santa_people where id = r.id;
end $$;

-- ---------- организатор ----------
create or replace function santa_admin_login(p_pass text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform santa_admin(p_pass);
  return (select coalesce(json_agg(json_build_object('id', id, 'name', name, 'email', email, 'away', away)
            order by created_at), '[]'::json) from santa_people);
end $$;

create or replace function santa_admin_config(p_pass text, p_deadline date, p_draw date, p_event date,
  p_time text, p_budget text, p_place text, p_rules text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform santa_admin(p_pass);
  update santa_config set deadline = p_deadline, draw_date = p_draw, event_date = p_event,
    event_time = santa_clean(p_time, 20), budget = santa_clean(p_budget, 30),
    place = santa_clean(p_place, 60), rules = left(coalesce(p_rules, ''), 4000)
  where id = 1;
end $$;

create or replace function santa_admin_remove(p_pass text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform santa_admin(p_pass);
  if (select drawn from santa_config where id = 1) then raise exception 'Сначала сбрось жеребьёвку'; end if;
  delete from santa_people where id = p_id;
end $$;

create or replace function santa_admin_unlock(p_pass text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform santa_admin(p_pass);
  update santa_people set fails = 0 where id = p_id;
end $$;

create or replace function santa_admin_draw(p_pass text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform santa_admin(p_pass);
  perform 1 from santa_config where id = 1 for update;
  if (select drawn from santa_config where id = 1) then raise exception 'Жеребьёвка уже проведена'; end if;
  select count(*) into n from santa_people;
  if n < 3 then raise exception 'Нужно минимум 3 участника'; end if;
  delete from santa_pairs;
  with s as (select id, row_number() over (order by random()) rn from santa_people)
  insert into santa_pairs (giver, receiver)
  select a.id, b.id from s a join s b on b.rn = (a.rn % n) + 1;
  update santa_config set drawn = true, drawn_at = now() where id = 1;
  return n;
end $$;

create or replace function santa_admin_reset(p_pass text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform santa_admin(p_pass);
  delete from santa_pairs;
  update santa_config set drawn = false, drawn_at = null where id = 1;
end $$;

-- Доступ к функциям для страницы
revoke all on function santa_is_open(), santa_auth(uuid, uuid), santa_admin(text) from public, anon, authenticated;
grant execute on function santa_state(), santa_register(text, text, boolean, text, text, text, text),
  santa_login(text, text), santa_me(uuid, uuid), santa_update(uuid, uuid, text, boolean, text, text, text),
  santa_withdraw(uuid, uuid), santa_admin_login(text),
  santa_admin_config(text, date, date, date, text, text, text, text), santa_admin_remove(text, uuid),
  santa_admin_unlock(text, uuid), santa_admin_draw(text), santa_admin_reset(text) to anon, authenticated;

-- ---------- анонимные вопросы ----------
create table if not exists santa_msgs (
  id bigserial primary key,
  giver uuid not null references santa_people(id) on delete cascade,
  receiver uuid not null references santa_people(id) on delete cascade,
  question text not null,
  answer text,
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
alter table santa_msgs enable row level security;
revoke all on santa_msgs from anon, authenticated;

create or replace function santa_me(p_id uuid, p_token uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare r santa_people; t santa_people;
begin
  r := santa_auth(p_id, p_token);
  select p.* into t from santa_pairs x join santa_people p on p.id = x.receiver where x.giver = r.id;
  return json_build_object(
    'me', json_build_object('id', r.id, 'email', r.email, 'name', r.name, 'away', r.away,
                            'wish', r.wish, 'avoid', r.avoid),
    'target', case when t.id is null then null else json_build_object('name', t.name, 'away', t.away,
                            'wish', t.wish, 'avoid', t.avoid) end,
    'asked', coalesce((select json_agg(json_build_object('id', id, 'q', question, 'a', answer) order by created_at)
               from santa_msgs where giver = r.id and receiver = t.id), '[]'::json),
    'inbox', coalesce((select json_agg(json_build_object('id', id, 'q', question, 'a', answer) order by created_at)
               from santa_msgs m where m.receiver = r.id
                 and exists (select 1 from santa_pairs x where x.giver = m.giver and x.receiver = r.id)), '[]'::json));
end $$;

create or replace function santa_ask(p_id uuid, p_token uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare r santa_people; rcv uuid; q text := left(btrim(coalesce(p_text, '')), 300);
begin
  r := santa_auth(p_id, p_token);
  select receiver into rcv from santa_pairs where giver = r.id;
  if rcv is null then raise exception 'Жеребьёвки ещё не было'; end if;
  if q = '' then raise exception 'Напиши вопрос'; end if;
  if (select count(*) from santa_msgs where giver = r.id) >= 15 then raise exception 'Хватит вопросов — пора выбирать подарок!'; end if;
  insert into santa_msgs (giver, receiver, question) values (r.id, rcv, q);
end $$;

create or replace function santa_answer(p_id uuid, p_token uuid, p_msg bigint, p_text text) returns void
language plpgsql security definer set search_path = public as $$
declare r santa_people; a text := left(btrim(coalesce(p_text, '')), 300);
begin
  r := santa_auth(p_id, p_token);
  if a = '' then raise exception 'Напиши ответ'; end if;
  update santa_msgs set answer = a, answered_at = now() where id = p_msg and receiver = r.id;
  if not found then raise exception 'Вопрос не найден'; end if;
end $$;

-- при сбросе жеребьёвки вопросы тоже стираются
create or replace function santa_admin_reset(p_pass text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform santa_admin(p_pass);
  delete from santa_msgs;
  delete from santa_pairs;
  update santa_config set drawn = false, drawn_at = null where id = 1;
end $$;

grant execute on function santa_me(uuid, uuid), santa_ask(uuid, uuid, text),
  santa_answer(uuid, uuid, bigint, text), santa_admin_reset(text) to anon, authenticated;

-- ===== ПАРОЛЬ ОРГАНИЗАТОРА: замени ПАРОЛЬ_ЗДЕСЬ на свой и запусти файл =====
update santa_config set admin_hash = extensions.crypt('ПАРОЛЬ_ЗДЕСЬ', extensions.gen_salt('bf')) where id = 1;
