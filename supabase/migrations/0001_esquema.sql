-- Check-in de Escalas: esquema de dados.
-- Tudo fica no schema checkin (o projeto Supabase é compartilhado com outros apps).

create schema if not exists checkin;
revoke all on schema checkin from public;
grant usage on schema checkin to authenticated, service_role;

-- ---------- Tipos ----------
create type checkin.perfil_igreja as enum ('admin', 'lider', 'consulta', 'voluntario');
create type checkin.situacao_entrada as enum ('aguardando', 'presente', 'atrasado', 'fora_do_local', 'sem_resposta');
create type checkin.situacao_saida as enum ('aguardando', 'confirmada', 'encerrada_antes', 'nao_confirmada');

-- ---------- Tabelas ----------
create table checkin.igrejas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) > 0),
  cidade text,
  fuso text not null default 'America/Sao_Paulo',
  ativa boolean not null default true,
  criado_em timestamptz not null default now()
);

create table checkin.donos_plataforma (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  criado_em timestamptz not null default now()
);
create unique index donos_plataforma_email_uk on checkin.donos_plataforma (lower(trim(email)));

create table checkin.vinculos (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  email text not null check (position('@' in email) > 1),
  perfil checkin.perfil_igreja not null default 'voluntario',
  ativo boolean not null default true,
  usuario_id uuid null references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (id, igreja_id)
);
create unique index vinculos_igreja_email_uk on checkin.vinculos (igreja_id, lower(trim(email)));
create unique index vinculos_igreja_usuario_uk on checkin.vinculos (igreja_id, usuario_id) where usuario_id is not null;
create index vinculos_usuario_idx on checkin.vinculos (usuario_id);

create table checkin.ministerios (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  criado_em timestamptz not null default now(),
  unique (id, igreja_id)
);
create index ministerios_igreja_idx on checkin.ministerios (igreja_id);

-- igreja_id repetido aqui para que a pessoa e o ministério sejam sempre da mesma igreja
create table checkin.vinculo_ministerios (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  vinculo_id uuid not null,
  ministerio_id uuid not null,
  criado_em timestamptz not null default now(),
  unique (vinculo_id, ministerio_id),
  foreign key (vinculo_id, igreja_id) references checkin.vinculos (id, igreja_id) on delete cascade,
  foreign key (ministerio_id, igreja_id) references checkin.ministerios (id, igreja_id) on delete cascade
);
create index vinculo_ministerios_ministerio_idx on checkin.vinculo_ministerios (ministerio_id);
create index vinculo_ministerios_igreja_idx on checkin.vinculo_ministerios (igreja_id);

create table checkin.locais (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  endereco text,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  raio_m int not null default 100 check (raio_m > 0),
  criado_em timestamptz not null default now(),
  unique (id, igreja_id)
);
create index locais_igreja_idx on checkin.locais (igreja_id);

create table checkin.regras_igreja (
  igreja_id uuid primary key references checkin.igrejas (id) on delete cascade,
  aviso_min int not null default 10 check (aviso_min >= 0),
  abre_min int not null default 30 check (abre_min >= 0),
  tolerancia_min int not null default 15 check (tolerancia_min >= 0),
  fecha_min int not null default 60 check (fecha_min >= 0),
  raio_padrao_m int not null default 100 check (raio_padrao_m > 0),
  guarda_meses int not null default 12 check (guarda_meses > 0),
  local_exato_para text[] not null default '{admin,lider}' check (local_exato_para <@ array['admin', 'lider']::text[]),
  criado_em timestamptz not null default now()
);

create table checkin.eventos (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  repete_semanal boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (id, igreja_id)
);
create index eventos_igreja_idx on checkin.eventos (igreja_id);

-- chaves estrangeiras compostas: evento, ministério, pessoa e local têm de ser da mesma igreja do item
create table checkin.itens_escala (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  evento_id uuid not null,
  ministerio_id uuid not null,
  vinculo_id uuid not null,
  local_id uuid not null,
  inicio timestamptz not null,
  fim timestamptz not null,
  entrada checkin.situacao_entrada not null default 'aguardando',
  saida checkin.situacao_saida not null default 'aguardando',
  aviso_entrada_em timestamptz null,
  aviso_saida_em timestamptz null,
  criado_em timestamptz not null default now(),
  check (fim > inicio),
  unique (id, igreja_id),
  foreign key (evento_id, igreja_id) references checkin.eventos (id, igreja_id) on delete cascade,
  foreign key (ministerio_id, igreja_id) references checkin.ministerios (id, igreja_id) on delete restrict,
  foreign key (vinculo_id, igreja_id) references checkin.vinculos (id, igreja_id) on delete restrict,
  foreign key (local_id, igreja_id) references checkin.locais (id, igreja_id) on delete restrict
);
create index itens_escala_igreja_inicio_idx on checkin.itens_escala (igreja_id, inicio);
create index itens_escala_vinculo_idx on checkin.itens_escala (vinculo_id);
create index itens_escala_ministerio_idx on checkin.itens_escala (ministerio_id);
create index itens_escala_inicio_idx on checkin.itens_escala (inicio);

create table checkin.registros (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  item_id uuid not null,
  tipo text not null check (tipo in ('entrada', 'saida')),
  situacao text not null,
  em timestamptz not null default now(),
  distancia_m int null,
  lat double precision null check (lat between -90 and 90),
  lng double precision null check (lng between -180 and 180),
  precisao_m int null,
  criado_em timestamptz not null default now(),
  foreign key (item_id, igreja_id) references checkin.itens_escala (id, igreja_id) on delete cascade
);
create index registros_item_idx on checkin.registros (item_id);
create index registros_igreja_em_idx on checkin.registros (igreja_id, em);

create table checkin.inscricoes_push (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  chaves jsonb not null,
  criado_em timestamptz not null default now()
);
create index inscricoes_push_usuario_idx on checkin.inscricoes_push (usuario_id);

create table checkin.aceites_termo (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  versao text not null,
  aceito_em timestamptz not null default now(),
  revogado_em timestamptz null,
  criado_em timestamptz not null default now()
);
create index aceites_termo_usuario_idx on checkin.aceites_termo (usuario_id, igreja_id);

create table checkin.log_acoes (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  usuario_id uuid null default auth.uid() references auth.users (id) on delete set null,
  acao text not null,
  alvo text,
  em timestamptz not null default now(),
  criado_em timestamptz not null default now()
);
create index log_acoes_igreja_em_idx on checkin.log_acoes (igreja_id, em desc);

-- ---------- E-mail sempre em minúsculas e sem espaços ----------
create function checkin.normalizar_email() returns trigger
language plpgsql set search_path = checkin, pg_temp as $$
begin
  new.email := lower(trim(new.email));
  return new;
end $$;

create trigger vinculos_normalizar_email before insert or update of email on checkin.vinculos
  for each row execute function checkin.normalizar_email();
create trigger donos_plataforma_normalizar_email before insert or update of email on checkin.donos_plataforma
  for each row execute function checkin.normalizar_email();

-- Trocar o e-mail de um vínculo desfaz a ligação com o usuário antigo
-- (vincular_pessoa, da Task 4, liga de novo pelo e-mail novo).
create function checkin.vinculo_email_trocado() returns trigger
language plpgsql set search_path = checkin, pg_temp as $$
begin
  if lower(trim(new.email)) is distinct from lower(trim(old.email)) then
    new.usuario_id := null;
  end if;
  return new;
end $$;

create trigger vinculos_email_trocado before update of email on checkin.vinculos
  for each row execute function checkin.vinculo_email_trocado();
