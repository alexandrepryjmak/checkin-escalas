-- Check-in de Escalas: escalas sem duplicidade.
-- A mesma pessoa não entra duas vezes no mesmo evento, local e horário de início.
-- O app grava os itens de uma escala em um único insert ... on conflict do nothing (uma instrução,
-- portanto uma transação), e a segurança por linha (0002) continua decidindo quem pode gravar.
-- Nenhuma política nem concessão existente é alterada.
create unique index itens_escala_sem_duplicidade_uk
  on checkin.itens_escala (vinculo_id, evento_id, local_id, inicio);

-- ---------- Escala que já começou não muda pelo cliente ----------
-- "Começou" = a pessoa já tem presença (entrada diferente de aguardando) ou a janela de check-in
-- já abriu (now() >= inicio - abre_min da igreja, 30 se a igreja não gravou regras).
-- Vale só para os papéis de cliente (authenticated e anon), no mesmo estilo de travar_presenca (0002):
-- a service_role e funções de manutenção do dono da tabela (SECURITY DEFINER, como a futura rotina de
-- retenção que apaga itens antigos) não são barradas. SECURITY INVOKER, search_path fixo.
create function checkin.item_comecou(p_igreja uuid, p_entrada checkin.situacao_entrada, p_inicio timestamptz)
returns boolean
language sql stable set search_path = checkin, pg_temp as $$
  select p_entrada <> 'aguardando'
      or now() >= p_inicio - make_interval(mins => coalesce(
           (select r.abre_min from checkin.regras_igreja r where r.igreja_id = p_igreja), 30))
$$;

create function checkin.travar_item_iniciado() returns trigger
language plpgsql set search_path = checkin, pg_temp as $$
begin
  if current_user in ('authenticated', 'anon')
     and auth.role() is distinct from 'service_role'
     and checkin.item_comecou(old.igreja_id, old.entrada, old.inicio)
     and (tg_op = 'DELETE'
          or new.evento_id is distinct from old.evento_id
          or new.ministerio_id is distinct from old.ministerio_id
          or new.vinculo_id is distinct from old.vinculo_id
          or new.local_id is distinct from old.local_id
          or new.inicio is distinct from old.inicio
          or new.fim is distinct from old.fim) then
    raise exception 'Esta escala já começou e não pode ser alterada' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger itens_escala_travar_iniciado before update or delete on checkin.itens_escala
  for each row execute function checkin.travar_item_iniciado();

-- Apagar o evento apaga os itens em cascata: recusa se algum já começou ou já passou.
create function checkin.travar_evento_com_historico() returns trigger
language plpgsql set search_path = checkin, pg_temp as $$
begin
  if current_user in ('authenticated', 'anon')
     and auth.role() is distinct from 'service_role'
     and exists (select 1 from checkin.itens_escala i
                  where i.evento_id = old.id and checkin.item_comecou(i.igreja_id, i.entrada, i.inicio)) then
    raise exception 'Esta escala já começou e não pode ser alterada' using errcode = '42501';
  end if;
  return old;
end $$;

create trigger eventos_travar_historico before delete on checkin.eventos
  for each row execute function checkin.travar_evento_com_historico();

revoke execute on function
  checkin.item_comecou(uuid, checkin.situacao_entrada, timestamptz),
  checkin.travar_item_iniciado(),
  checkin.travar_evento_com_historico()
  from public;
grant execute on function checkin.item_comecou(uuid, checkin.situacao_entrada, timestamptz) to authenticated, service_role;
