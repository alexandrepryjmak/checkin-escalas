-- Check-in de Escalas: ligação da pessoa que entrou com Google aos vínculos cadastrados pelo admin.

-- Liga usuario_id = auth.uid() a todo vínculo ativo, de igreja ativa, cujo e-mail (minúsculas, sem espaços)
-- é o do token. Só liga vínculo sem usuário ou já ligado ao próprio chamador: nunca toma o de outra pessoa.
-- Se o chamador já tem outro vínculo na mesma igreja, o vínculo não é ligado (índice único igreja + usuário).
-- Devolve os vínculos do chamador.
create function checkin.vincular_pessoa() returns setof checkin.vinculos
language plpgsql security definer set search_path = checkin, pg_temp as $$
declare
  v_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
begin
  if auth.uid() is null then
    raise exception 'Sem usuário autenticado' using errcode = '42501';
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

revoke execute on function checkin.vincular_pessoa() from public;
grant execute on function checkin.vincular_pessoa() to authenticated, service_role;
-- sou_dono() já é executável por authenticated (0002); repetido aqui para deixar explícito que o cliente a usa.
grant execute on function checkin.sou_dono() to authenticated, service_role;
