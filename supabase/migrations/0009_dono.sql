-- Check-in de Escalas: o dono da plataforma cria igrejas e vê só números.
-- Regra de privacidade: o dono nunca lê pessoas, escalas, registros nem localização. Estas funções
-- (SECURITY DEFINER, só para quem passa em sou_dono()) gravam a montagem de uma igreja e devolvem
-- contagens. Nenhuma abre caminho de leitura: não devolvem nome nem e-mail de ninguém, e o único
-- e-mail que o dono conhece é o que ele mesmo digitou.
-- Qualquer outra pessoa (anon, administrador de igreja, voluntário) recebe 42501.

-- Mesma regra de e-mail para criar_igreja e convidar_admin: o que importa é não aceitar lixo; quem confirma
-- que o e-mail existe é o Google, no primeiro login.
create function checkin.email_do_dono(p_email text) returns text
language plpgsql immutable set search_path = checkin, pg_temp as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:].]+(\.[^@[:space:].]+)+$' then
    raise exception 'Informe um e-mail válido para o administrador' using errcode = '22023';
  end if;
  return v_email;
end $$;

-- O dono da plataforma não pode ser administrador (nem ter vínculo) em igreja nenhuma: senão leria nomes,
-- escalas e localização por esse caminho. Vale para o e-mail normalizado, em criar_igreja e convidar_admin;
-- vincular_pessoa (mais abaixo) é a segunda cerca.
create function checkin.recusar_dono_como_admin(p_email text) returns void
language plpgsql stable security definer set search_path = checkin, pg_temp as $$
begin
  if exists (select 1 from checkin.donos_plataforma d where lower(trim(d.email)) = p_email) then
    raise exception 'O dono da plataforma não pode ser administrador de uma igreja' using errcode = '42501';
  end if;
end $$;

-- ---------- Criar igreja ----------
-- Numa transação só (a função inteira): a igreja, as regras padrão e o vínculo do administrador.
-- O vínculo nasce sem usuário; vincular_pessoa liga quando a pessoa entrar com este e-mail.
-- O nome do vínculo é provisório (a parte do e-mail antes do @); o administrador corrige em Pessoas.
-- Os gatilhos de proteção (último administrador, presença, escala iniciada) só barram update e delete
-- feitos pelos papéis de cliente; o insert da montagem não passa por eles.
create function checkin.criar_igreja(p_nome text, p_cidade text, p_fuso text, p_email_admin text) returns uuid
language plpgsql security definer set search_path = checkin, pg_temp as $$
declare
  v_nome text := trim(coalesce(p_nome, ''));
  v_cidade text := nullif(trim(coalesce(p_cidade, '')), '');
  v_fuso text;
  v_email text;
  v_id uuid;
begin
  if not checkin.sou_dono() then
    raise exception 'Só o dono da plataforma cria igrejas' using errcode = '42501';
  end if;
  if v_nome = '' then
    raise exception 'Informe o nome da igreja' using errcode = '22023';
  end if;
  select z.name into v_fuso from pg_timezone_names z where z.name = trim(coalesce(p_fuso, ''));
  if v_fuso is null then
    raise exception 'Fuso horário inválido' using errcode = '22023';
  end if;
  v_email := checkin.email_do_dono(p_email_admin);
  perform checkin.recusar_dono_como_admin(v_email);

  insert into checkin.igrejas (nome, cidade, fuso, ativa)
  values (v_nome, v_cidade, v_fuso, true)
  returning id into v_id;

  -- os valores padrão da tabela são os da especificação: 10, 30, 15, 60, 100, 12 e {admin,lider}
  insert into checkin.regras_igreja (igreja_id) values (v_id);

  insert into checkin.vinculos (igreja_id, nome, email, perfil, ativo)
  values (v_id, split_part(v_email, '@', 1), v_email, 'admin', true);

  -- fica no Registro da igreja (log_acoes), visível ao administrador dela
  insert into checkin.log_acoes (igreja_id, usuario_id, acao, alvo)
  values (v_id, auth.uid(), 'Igreja criada pelo dono da plataforma', v_email);

  return v_id;
end $$;

-- ---------- Ativar e desativar ----------
-- Igreja inativa não concede nada: meu_perfil, lidero e sou_vinculo já exigem igreja ativa (0002) e
-- vincular_pessoa não liga vínculo de igreja inativa (0003). Reativar devolve tudo como estava.
create function checkin.definir_igreja_ativa(p_igreja uuid, p_ativa boolean) returns void
language plpgsql security definer set search_path = checkin, pg_temp as $$
begin
  if not checkin.sou_dono() then
    raise exception 'Só o dono da plataforma ativa ou desativa igrejas' using errcode = '42501';
  end if;
  if p_ativa is null then
    raise exception 'Informe se a igreja fica ativa ou inativa' using errcode = '22023';
  end if;
  update checkin.igrejas set ativa = p_ativa where id = p_igreja;
  if not found then
    raise exception 'Igreja não encontrada' using errcode = '22023';
  end if;
end $$;

-- ---------- Convidar outro administrador ----------
-- Para quando o e-mail do primeiro administrador foi digitado errado. Não devolve nada e não consulta
-- outras igrejas: o mesmo e-mail pode ser administrador em várias igrejas, então a resposta é a mesma
-- seja o e-mail novo, conhecido em outra igreja ou já cadastrado nesta (nos dois últimos casos nada vaza).
-- Quem já tem vínculo nesta igreja passa a administrador ativo (sem trocar o nome nem duplicar).
create function checkin.convidar_admin(p_igreja uuid, p_email text) returns void
language plpgsql security definer set search_path = checkin, pg_temp as $$
declare
  v_email text;
begin
  if not checkin.sou_dono() then
    raise exception 'Só o dono da plataforma convida administradores' using errcode = '42501';
  end if;
  v_email := checkin.email_do_dono(p_email);
  perform checkin.recusar_dono_como_admin(v_email);
  if not exists (select 1 from checkin.igrejas where id = p_igreja) then
    raise exception 'Igreja não encontrada' using errcode = '22023';
  end if;
  insert into checkin.vinculos (igreja_id, nome, email, perfil, ativo)
  values (p_igreja, split_part(v_email, '@', 1), v_email, 'admin', true)
  on conflict (igreja_id, (lower(trim(email)))) do update set perfil = 'admin', ativo = true;

  -- todo convite fica no Registro da igreja, seja e-mail novo ou já cadastrado
  insert into checkin.log_acoes (igreja_id, usuario_id, acao, alvo)
  values (p_igreja, auth.uid(), 'Administrador adicionado pelo dono da plataforma', v_email);
end $$;

-- ---------- Números gerais ----------
-- Só contagens, uma linha por igreja (inclusive as inativas). Nenhuma coluna de pessoa.
--   pessoas: vínculos ativos.
--   escalas_30d: itens de escala com início nos últimos 30 dias (até agora).
--   checkins_30d: registros de entrada feitos nos últimos 30 dias.
create function checkin.numeros_gerais()
returns table (igreja_id uuid, igreja text, cidade text, ativa boolean, pessoas int, escalas_30d int, checkins_30d int)
language plpgsql stable security definer set search_path = checkin, pg_temp as $$
#variable_conflict use_column
begin
  if not checkin.sou_dono() then
    raise exception 'Só o dono da plataforma vê os números' using errcode = '42501';
  end if;
  return query
    select g.id, g.nome, g.cidade, g.ativa,
           (select count(*)::int from checkin.vinculos v where v.igreja_id = g.id and v.ativo),
           (select count(*)::int from checkin.itens_escala i
             where i.igreja_id = g.id and i.inicio >= now() - interval '30 days' and i.inicio <= now()),
           (select count(*)::int from checkin.registros r
             where r.igreja_id = g.id and r.tipo = 'entrada'
               and r.em >= now() - interval '30 days' and r.em <= now())
      from checkin.igrejas g
     order by g.nome, g.id;
end $$;

-- ---------- vincular_pessoa: o dono nunca ganha vínculo ----------
-- Segunda cerca: mesmo que um administrador de igreja cadastre o e-mail do dono em Pessoas, o dono não é
-- ligado a nenhum vínculo e a função não devolve nenhum para ele. Igual à da 0003 para todas as outras pessoas.
create or replace function checkin.vincular_pessoa() returns setof checkin.vinculos
language plpgsql security definer set search_path = checkin, pg_temp as $$
declare
  v_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
begin
  if auth.uid() is null then
    raise exception 'Sem usuário autenticado' using errcode = '42501';
  end if;

  if v_email <> '' and exists (select 1 from checkin.donos_plataforma d where lower(trim(d.email)) = v_email) then
    return;
  end if;

  if v_email <> '' then
    update checkin.vinculos v
       set usuario_id = auth.uid()
     where lower(trim(v.email)) = v_email
       and v.ativo
       and (v.usuario_id is null or v.usuario_id = auth.uid())
       and exists (select 1 from checkin.igrejas g where g.id = v.igreja_id and g.ativa)
       and not exists (select 1 from checkin.vinculos o
                        where o.igreja_id = v.igreja_id and o.usuario_id = auth.uid() and o.id <> v.id);
  end if;

  return query
    select v.* from checkin.vinculos v
      join checkin.igrejas g on g.id = v.igreja_id and g.ativa
     where v.usuario_id = auth.uid() and v.ativo
     order by g.nome, v.criado_em;
end $$;

-- ---------- Privilégios ----------
-- Funções novas nascem executáveis por PUBLIC: fechar já, e abrir só para quem precisa.
revoke execute on function
  checkin.email_do_dono(text),
  checkin.recusar_dono_como_admin(text),
  checkin.criar_igreja(text, text, text, text),
  checkin.definir_igreja_ativa(uuid, boolean),
  checkin.convidar_admin(uuid, text),
  checkin.numeros_gerais()
  from public, anon, authenticated;
-- o cliente do dono chama as quatro (e é a própria função que confere sou_dono()); email_do_dono é interna
grant execute on function
  checkin.criar_igreja(text, text, text, text),
  checkin.definir_igreja_ativa(uuid, boolean),
  checkin.convidar_admin(uuid, text),
  checkin.numeros_gerais()
  to authenticated, service_role;
