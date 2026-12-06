-- Check-in de Escalas: a identidade de quem entra vem do e-mail verificado pelo Google.
-- O projeto Supabase é compartilhado e pode aceitar cadastro por e-mail e senha para outros apps, talvez sem
-- confirmar o e-mail. O e-mail do token (auth.jwt() ->> 'email') então não prova nada: alguém poderia criar uma
-- conta com o e-mail de um administrador ou do dono. A regra do app é "entrar só com Google", e aqui o banco a
-- impõe: o e-mail que vale é o da identidade Google do usuário em auth.identities. Quem não tem identidade
-- Google nunca é dono, nunca é ligado a vínculo e não recebe vínculo nenhum.

-- E-mail (minúsculas, sem espaços) da identidade Google do usuário autenticado; nulo sem identidade Google.
-- Só responde sobre auth.uid(): não há argumento, então nunca devolve o e-mail de outra pessoa.
-- identity_data ->> 'email' é onde o Supabase guarda o e-mail que o Google informou.
create function checkin.email_google() returns text
language sql stable security definer set search_path = checkin, pg_temp as $$
  select nullif(lower(trim(i.identity_data ->> 'email')), '')
    from auth.identities i
   where i.user_id = auth.uid() and i.provider = 'google'
   order by i.id
   limit 1
$$;

revoke execute on function checkin.email_google() from public, anon;
grant execute on function checkin.email_google() to authenticated, service_role;

-- Dono da plataforma: só quem tem identidade Google com o e-mail cadastrado em donos_plataforma.
create or replace function checkin.sou_dono() returns boolean
language sql stable security definer set search_path = checkin, pg_temp as $$
  select coalesce(
    (select true from checkin.donos_plataforma d
      where checkin.email_google() is not null
        and lower(trim(d.email)) = checkin.email_google()
      limit 1),
    false)
$$;

-- Igual à da 0009 (que veio da 0003), trocando o e-mail do token pelo e-mail Google.
create or replace function checkin.vincular_pessoa() returns setof checkin.vinculos
language plpgsql security definer set search_path = checkin, pg_temp as $$
declare
  v_email text := coalesce(checkin.email_google(), '');
begin
  if auth.uid() is null then
    raise exception 'Sem usuário autenticado' using errcode = '42501';
  end if;

  -- sem identidade Google: nada é ligado nem devolvido
  if v_email = '' then
    return;
  end if;

  -- o dono nunca ganha vínculo
  if exists (select 1 from checkin.donos_plataforma d where lower(trim(d.email)) = v_email) then
    return;
  end if;

  update checkin.vinculos v
     set usuario_id = auth.uid()
   where lower(trim(v.email)) = v_email
     and v.ativo
     and (v.usuario_id is null or v.usuario_id = auth.uid())
     and exists (select 1 from checkin.igrejas g where g.id = v.igreja_id and g.ativa)
     and not exists (select 1 from checkin.vinculos o
                      where o.igreja_id = v.igreja_id and o.usuario_id = auth.uid() and o.id <> v.id);

  return query
    select v.* from checkin.vinculos v
      join checkin.igrejas g on g.id = v.igreja_id and g.ativa
     where v.usuario_id = auth.uid() and v.ativo
     order by g.nome, v.criado_em;
end $$;
