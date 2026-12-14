-- Тайный Санта · анонимные вопросы Санты подопечному
-- Supabase → SQL Editor → New query → вставить весь файл → Run. Пароль здесь не нужен.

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
