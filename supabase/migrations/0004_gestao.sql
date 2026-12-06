-- Check-in de Escalas: gestão de pessoas e ministérios em uma transação só.
-- As funções são SECURITY INVOKER: a segurança por linha (0002) decide quem pode gravar.

-- ---------- Nome de ministério único na igreja (sem diferenciar caixa nem espaços das pontas) ----------
create unique index ministerios_igreja_nome_uk on checkin.ministerios (igreja_id, lower(trim(nome)));

-- ---------- Nunca deixar a igreja sem administrador ativo ----------
-- Vale para os clientes (authenticated, anon). A service_role e a montagem de uma igreja nova
-- (insert do primeiro admin, que não passa por update) não são barradas.
create function checkin.proteger_ultimo_admin() returns trigger
language plpgsql set search_path = checkin, pg_temp as $$
begin
  if old.perfil = 'admin' and old.ativo
     and (tg_op = 'DELETE' or new.perfil <> 'admin' or not new.ativo)
     and current_user in ('authenticated', 'anon') then
    -- trava os outros admins ativos: dois admins que se desativam ao mesmo tempo não passam os dois
    perform 1 from checkin.vinculos o
      where o.igreja_id = old.igreja_id and o.id <> old.id and o.perfil = 'admin' and o.ativo
      for update;
    if not found then
      raise exception 'A igreja precisa de pelo menos uma pessoa administradora ativa'
        using errcode = '23514';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger vinculos_proteger_ultimo_admin before update of perfil, ativo or delete on checkin.vinculos
  for each row execute function checkin.proteger_ultimo_admin();

-- Cliente nunca apaga pessoa: só desativa. (0002 já não concede delete nem cria a política; repetido por segurança.)
revoke delete on checkin.vinculos from authenticated;
drop policy if exists vinculos_admin_apagar on checkin.vinculos;

-- ---------- Salvar uma pessoa com os ministérios ----------
-- p_vinculo nulo cria; senão atualiza. Os ministérios da pessoa passam a ser exatamente p_ministerios.
create function checkin.salvar_pessoa(
  p_igreja uuid, p_vinculo uuid, p_nome text, p_email text,
  p_perfil checkin.perfil_igreja, p_ativo boolean, p_ministerios uuid[]
) returns uuid
language plpgsql security invoker set search_path = checkin, pg_temp as $$
declare
  v_id uuid;
  v_min uuid[] := coalesce(
    (select array_agg(distinct m) from unnest(coalesce(p_ministerios, '{}')) m), '{}');
begin
  if (select count(*) from checkin.ministerios
       where igreja_id = p_igreja and id = any (v_min)) <> cardinality(v_min) then
    raise exception 'Ministério de outra igreja ou inexistente' using errcode = '42501';
  end if;

  if p_vinculo is null then
    insert into checkin.vinculos (igreja_id, nome, email, perfil, ativo)
    values (p_igreja, p_nome, p_email, p_perfil, p_ativo)
    returning id into v_id;
  else
    update checkin.vinculos
       set nome = p_nome, email = p_email, perfil = p_perfil, ativo = p_ativo
     where id = p_vinculo and igreja_id = p_igreja
    returning id into v_id;
    if v_id is null then
      raise exception 'Pessoa não encontrada nesta igreja' using errcode = '42501';
    end if;
  end if;

  delete from checkin.vinculo_ministerios where vinculo_id = v_id and not (ministerio_id = any (v_min));
  insert into checkin.vinculo_ministerios (igreja_id, vinculo_id, ministerio_id)
  select p_igreja, v_id, m from unnest(v_min) m
  on conflict (vinculo_id, ministerio_id) do nothing;
  return v_id;
end $$;

-- ---------- Importar pessoas ----------
-- p_pessoas: [{ "nome": "...", "email": "...", "ministerio": "..." }]
-- Pula e-mail que já existe na igreja (também repetido dentro do próprio lote); cria só os ministérios
-- usados por quem entra; todos entram como voluntário.
create function checkin.importar_pessoas(p_igreja uuid, p_pessoas jsonb) returns jsonb
language plpgsql security invoker set search_path = checkin, pg_temp as $$
declare
  r record;
  v_email text;
  v_min uuid;
  v_vinculo uuid;
  v_criadas int := 0;
  v_puladas int := 0;
  v_novos int := 0;
begin
  if jsonb_typeof(p_pessoas) is distinct from 'array' then
    raise exception 'A lista de pessoas deve ser um array' using errcode = '22023';
  end if;

  for r in select e ->> 'nome' as nome, e ->> 'email' as email, e ->> 'ministerio' as ministerio
             from jsonb_array_elements(p_pessoas) e
  loop
    v_email := lower(trim(coalesce(r.email, '')));
    if exists (select 1 from checkin.vinculos where igreja_id = p_igreja and lower(trim(email)) = v_email) then
      v_puladas := v_puladas + 1;
      continue;
    end if;

    insert into checkin.vinculos (igreja_id, nome, email, perfil, ativo)
    values (p_igreja, r.nome, v_email, 'voluntario', true)
    returning id into v_vinculo;
    v_criadas := v_criadas + 1;

    if trim(coalesce(r.ministerio, '')) <> '' then
      select id into v_min from checkin.ministerios
       where igreja_id = p_igreja and lower(trim(nome)) = lower(trim(r.ministerio));
      if v_min is null then
        insert into checkin.ministerios (igreja_id, nome) values (p_igreja, trim(r.ministerio))
        returning id into v_min;
        v_novos := v_novos + 1;
      end if;
      insert into checkin.vinculo_ministerios (igreja_id, vinculo_id, ministerio_id)
      values (p_igreja, v_vinculo, v_min);
    end if;
  end loop;

  return jsonb_build_object('criadas', v_criadas, 'ja_cadastradas', v_puladas, 'ministerios_criados', v_novos);
end $$;

revoke execute on function
  checkin.proteger_ultimo_admin(),
  checkin.salvar_pessoa(uuid, uuid, text, text, checkin.perfil_igreja, boolean, uuid[]),
  checkin.importar_pessoas(uuid, jsonb)
  from public;
grant execute on function
  checkin.salvar_pessoa(uuid, uuid, text, text, checkin.perfil_igreja, boolean, uuid[]),
  checkin.importar_pessoas(uuid, jsonb)
  to authenticated, service_role;
