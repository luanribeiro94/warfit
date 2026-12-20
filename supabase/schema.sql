-- WarFit — schema Supabase (MVP gratuito entre amigos)
-- Idempotente: pode rodar mais de uma vez no SQL Editor do Supabase.
--
-- ⚠️ SEGURANÇA (leia): este MVP NÃO tem login/senha. As políticas abaixo
-- permitem que qualquer pessoa com a chave pública (anon) leia e escreva
-- jogadores, treinos e influência. Isso é aceitável para testar com amigos,
-- mas NÃO é seguro para lançamento público: dá para forjar pontos chamando
-- a API direto. Antes de divulgar amplamente, ative Auth (e-mail/senha ou
-- login social), amarre player ao auth.uid() e valide pontos no servidor
-- (função RPC) em vez de aceitar escrita direta nas tabelas.

create extension if not exists pgcrypto;

-- Equipes fixas do jogo
create table if not exists public.teams (
  id text primary key,
  name text not null,
  color text not null
);
insert into public.teams (id, name, color) values
  ('azul',    'Azul Atlântico',  '#2f7bff'),
  ('verde',   'Verde Praça',     '#35d461'),
  ('laranja', 'Laranja Energia', '#ff7a1a'),
  ('roxo',    'Roxo Movimento',  '#9b5cff')
on conflict (id) do update set name = excluded.name, color = excluded.color;

-- Territórios reais (coordenadas aproximadas)
create table if not exists public.territories (
  id text primary key,
  name text not null,
  area text not null,
  lat double precision not null,
  lng double precision not null
);
insert into public.territories (id, name, area, lat, lng) values
  ('orla-candeias',     'Orla de Candeias',                       'Candeias · Jaboatão dos Guararapes',       -8.1969, -34.9175),
  ('floriano-peixoto',  'Academia da Saúde Floriano Peixoto',     'Candeias · Jaboatão dos Guararapes',       -8.1840, -34.9280),
  ('massangana',        'Academia da Saúde de Massangana',        'Piedade · Jaboatão dos Guararapes',        -8.1680, -34.9170),
  ('parque-cidade',     'Academia da Gente — Parque da Cidade',   'Prazeres · Jaboatão dos Guararapes',       -8.1650, -34.9400),
  ('barra-jangada',     'Praça da Academia da Saúde',             'Barra de Jangada · Jaboatão dos Guararapes', -8.2100, -34.9250),
  ('dona-lindu',        'Parque Dona Lindu',                      'Boa Viagem · Recife',                      -8.1410, -34.9040),
  ('jordao-baixo',      'Praça do Jordão Baixo',                  'Jordão · Recife',                          -8.1250, -34.9280),
  ('jaqueira',          'Parque da Jaqueira',                     'Jaqueira · Recife',                        -8.0370, -34.9050)
on conflict (id) do update set name = excluded.name, area = excluded.area, lat = excluded.lat, lng = excluded.lng;

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  nickname text not null check (char_length(nickname) between 2 and 24),
  team_id text not null references public.teams(id),
  created_at timestamptz not null default now()
);

create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  player_id uuid references public.players(id) on delete set null,
  nickname text not null,
  team_id text not null references public.teams(id),
  territory_id text not null references public.territories(id),
  workout_type text not null default 'Treino',
  minutes int not null check (minutes between 1 and 600),
  points int not null check (points between 0 and 200),
  checkin_mode text not null default 'teste' check (checkin_mode in ('gps', 'teste')),
  created_at timestamptz not null default now()
);
create index if not exists workouts_created_idx on public.workouts (created_at desc);
create index if not exists workouts_territory_idx on public.workouts (territory_id, team_id);

-- Influência atual de cada equipe em cada território (placar do mapa)
create table if not exists public.territory_influence (
  territory_id text not null references public.territories(id),
  team_id text not null references public.teams(id),
  points int not null default 0 check (points >= 0),
  updated_at timestamptz not null default now(),
  primary key (territory_id, team_id)
);

-- Seed da influência inicial (temporada de demonstração).
-- "do nothing" para não zerar o placar ao rodar o schema de novo.
insert into public.territory_influence (territory_id, team_id, points) values
  ('orla-candeias','azul',420),('orla-candeias','verde',390),('orla-candeias','laranja',180),('orla-candeias','roxo',60),
  ('floriano-peixoto','azul',150),('floriano-peixoto','verde',260),('floriano-peixoto','laranja',90),('floriano-peixoto','roxo',40),
  ('massangana','azul',300),('massangana','verde',210),('massangana','laranja',240),('massangana','roxo',80),
  ('parque-cidade','azul',120),('parque-cidade','verde',140),('parque-cidade','laranja',320),('parque-cidade','roxo',110),
  ('barra-jangada','azul',200),('barra-jangada','verde',170),('barra-jangada','laranja',60),('barra-jangada','roxo',230),
  ('dona-lindu','azul',380),('dona-lindu','verde',250),('dona-lindu','laranja',200),('dona-lindu','roxo',90),
  ('jordao-baixo','azul',90),('jordao-baixo','verde',110),('jordao-baixo','laranja',130),('jordao-baixo','roxo',280),
  ('jaqueira','azul',260),('jaqueira','verde',300),('jaqueira','laranja',150),('jaqueira','roxo',120)
on conflict (territory_id, team_id) do nothing;

-- Ranking de jogadores (soma dos treinos)
create or replace view public.player_ranking as
select
  coalesce(w.player_id::text, w.nickname) as player_key,
  w.nickname,
  w.team_id,
  sum(w.points)::int as points,
  count(*)::int as workouts,
  sum(w.minutes)::int as minutes
from public.workouts w
group by w.player_id, w.nickname, w.team_id
order by points desc;

-- Dono atual de cada território (maior influência)
create or replace view public.territory_owners as
select distinct on (ti.territory_id)
  ti.territory_id, ti.team_id as owner_team_id, ti.points as owner_points
from public.territory_influence ti
order by ti.territory_id, ti.points desc;

-- RLS: MVP aberto para anon (ver aviso de segurança no topo)
alter table public.teams enable row level security;
alter table public.territories enable row level security;
alter table public.players enable row level security;
alter table public.workouts enable row level security;
alter table public.territory_influence enable row level security;

drop policy if exists "teams read" on public.teams;
create policy "teams read" on public.teams for select to anon, authenticated using (true);

drop policy if exists "territories read" on public.territories;
create policy "territories read" on public.territories for select to anon, authenticated using (true);

drop policy if exists "players read" on public.players;
create policy "players read" on public.players for select to anon, authenticated using (true);
drop policy if exists "players insert" on public.players;
create policy "players insert" on public.players for insert to anon, authenticated with check (true);

drop policy if exists "workouts read" on public.workouts;
create policy "workouts read" on public.workouts for select to anon, authenticated using (true);
drop policy if exists "workouts insert" on public.workouts;
create policy "workouts insert" on public.workouts for insert to anon, authenticated
  with check (points between 0 and 200 and minutes between 1 and 600);

drop policy if exists "influence read" on public.territory_influence;
create policy "influence read" on public.territory_influence for select to anon, authenticated using (true);
drop policy if exists "influence insert" on public.territory_influence;
create policy "influence insert" on public.territory_influence for insert to anon, authenticated with check (points >= 0);
drop policy if exists "influence update" on public.territory_influence;
create policy "influence update" on public.territory_influence for update to anon, authenticated
  using (true) with check (points >= 0);

-- Privilégios da Data API (RLS acima continua valendo)
grant usage on schema public to anon, authenticated;
grant select on public.teams, public.territories, public.players, public.workouts, public.territory_influence to anon, authenticated;
grant insert on public.players, public.workouts, public.territory_influence to anon, authenticated;
grant update on public.territory_influence to anon, authenticated;
grant select on public.player_ranking, public.territory_owners to anon, authenticated;
