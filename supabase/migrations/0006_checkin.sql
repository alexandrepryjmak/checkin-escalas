-- Check-in de Escalas: gravação atômica de check-in e check-out.
-- Só a função do servidor (Netlify, chave de serviço) chama estas funções. Cada uma faz, numa instrução
-- de atualização condicional, a mudança de situação do item e só grava o registro se a linha mudou:
-- dois toques seguidos ou em dois aparelhos geram um check-in só, e presente nunca vira atrasado.
-- SECURITY INVOKER: quem chama é a service_role, que já tem os privilégios de tabela (0002).
-- Privacidade também no banco: coordenadas e precisão só são aceitas quando a situação é fora_do_local.

create function checkin.registrar_entrada(
  p_item uuid,
  p_situacao checkin.situacao_entrada,
  p_em timestamptz,
  p_distancia_m int,
  p_lat double precision,
  p_lng double precision,
  p_precisao_m int
) returns boolean
language plpgsql set search_path = checkin, pg_temp as $$
declare
  v_igreja uuid;
begin
  if p_situacao is null or p_situacao not in ('presente', 'atrasado', 'fora_do_local') then
    raise exception 'Situação de entrada inválida para um toque' using errcode = '22023';
  end if;
  if p_situacao <> 'fora_do_local' and (p_lat is not null or p_lng is not null or p_precisao_m is not null) then
    raise exception 'Coordenadas só são guardadas quando a pessoa está fora do local' using errcode = '22023';
  end if;
  if p_situacao = 'fora_do_local' and (p_lat is null or p_lng is null) then
    raise exception 'Fora do local exige as coordenadas do toque' using errcode = '22023';
  end if;

  update checkin.itens_escala
     set entrada = p_situacao
   where id = p_item
     and entrada in ('aguardando', 'fora_do_local')
  returning igreja_id into v_igreja;
  if not found then
    return false;
  end if;

  insert into checkin.registros (igreja_id, item_id, tipo, situacao, em, distancia_m, lat, lng, precisao_m)
  values (v_igreja, p_item, 'entrada', p_situacao::text, coalesce(p_em, now()), p_distancia_m, p_lat, p_lng, p_precisao_m);
  return true;
end $$;

create function checkin.registrar_saida(
  p_item uuid,
  p_situacao checkin.situacao_saida,
  p_em timestamptz
) returns boolean
language plpgsql set search_path = checkin, pg_temp as $$
declare
  v_igreja uuid;
begin
  if p_situacao is null or p_situacao not in ('confirmada', 'encerrada_antes') then
    raise exception 'Situação de saída inválida para um toque' using errcode = '22023';
  end if;

  update checkin.itens_escala
     set saida = p_situacao
   where id = p_item
     and saida = 'aguardando'
     and entrada in ('presente', 'atrasado')
  returning igreja_id into v_igreja;
  if not found then
    return false;
  end if;

  insert into checkin.registros (igreja_id, item_id, tipo, situacao, em)
  values (v_igreja, p_item, 'saida', p_situacao::text, coalesce(p_em, now()));
  return true;
end $$;

revoke all on function
  checkin.registrar_entrada(uuid, checkin.situacao_entrada, timestamptz, int, double precision, double precision, int),
  checkin.registrar_saida(uuid, checkin.situacao_saida, timestamptz)
  from public, anon, authenticated;
grant execute on function
  checkin.registrar_entrada(uuid, checkin.situacao_entrada, timestamptz, int, double precision, double precision, int),
  checkin.registrar_saida(uuid, checkin.situacao_saida, timestamptz)
  to service_role;
