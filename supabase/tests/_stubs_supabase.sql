-- Imitação mínima do que o Supabase já traz pronto, só para os testes locais.
-- Não é migração: no Supabase real isto já existe e NÃO deve ser aplicado.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;

create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

create table if not exists auth.users (
  id uuid primary key,
  email text
);

-- Mesma leitura que o Supabase faz: primeiro request.jwt.claim.<x>, depois request.jwt.claims.
create or replace function auth.uid() returns uuid
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

create or replace function auth.role() returns text
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text
$$;

create or replace function auth.jwt() returns jsonb
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$$;

grant execute on function auth.uid(), auth.role(), auth.jwt() to anon, authenticated, service_role;

-- auth.identities: só as colunas que o app usa (no Supabase real há mais colunas, como email, last_sign_in_at,
-- created_at e updated_at, e provider_id é obrigatório). identity_data guarda o e-mail em identity_data ->> 'email'.
create table if not exists auth.identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null,
  identity_data jsonb not null default '{}'::jsonb
);

-- Só nos testes: todo usuário criado nasce com uma identidade Google com o mesmo e-mail, para os testes que
-- não tratam de identidade não repetirem isso. identidade.test.sql apaga e recria as identidades que quiser.
create or replace function auth.stub_identidade_google() returns trigger
language plpgsql as $$
begin
  if new.email is not null then
    insert into auth.identities (user_id, provider, identity_data)
    values (new.id, 'google', jsonb_build_object('email', new.email, 'email_verified', true));
  end if;
  return new;
end $$;

drop trigger if exists stub_identidade_google on auth.users;
create trigger stub_identidade_google after insert on auth.users
  for each row execute function auth.stub_identidade_google();
