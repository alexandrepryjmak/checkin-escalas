-- Check-in de Escalas: confirmação de chegada sem coordenadas guardadas.
-- Decisão de 06/12/2026: o app deixa de guardar a localização. A leitura do celular continua chegando à
-- função do servidor, que calcula a distância uma vez e descarta a leitura. No banco fica só a situação,
-- a hora e, apenas quando a pessoa tocou antes de chegar (fora_do_local), a distância arredondada de 100 em
-- 100 metros. De quem chegou (presente, atrasado) e das saídas, nenhuma distância. Quem ainda não chegou aparece
-- ao líder apenas com a distância aproximada, e só para os perfis que a igreja permitir em
-- regras_igreja.local_exato_para (a coluna mantém o nome da 0001; o sentido agora é "quem vê a distância
-- aproximada de quem ainda não chegou").
--
-- Ordem: a visão registros_visiveis depende de coordenadas_visiveis, que depende de lat e lng.
-- Primeiro sai a visão, depois as funções antigas, depois as colunas; então nascem as novas peças.

-- ---------- 1. O que dependia das coordenadas ----------
drop view checkin.registros_visiveis;
drop function checkin.coordenadas_visiveis(uuid);
drop function checkin.pode_ver_local_exato(uuid);
drop function checkin.registrar_entrada(uuid, checkin.situacao_entrada, timestamptz, int, double precision, double precision, int);

-- ---------- 2. Colunas de coordenadas ----------
-- Nenhuma migração foi aplicada a um banco real até aqui: não há coordenada antiga a preservar.
alter table checkin.registros
  drop column lat,
  drop column lng,
  drop column precisao_m;

-- A distância de quem ainda não chegou é lida só pela visão, que a esconde de quem não pode ver.
revoke select (distancia_m) on checkin.registros from authenticated;

-- Coleta mínima também na tabela: distância só em registro fora_do_local.
alter table checkin.registros
  add constraint registros_distancia_so_fora_do_local check (situacao = 'fora_do_local' or distancia_m is null);

-- ---------- 3. Quem vê a distância aproximada ----------
-- Verdadeiro quando o usuário é admin da igreja do item, ou líder do ministério do item,
-- e esse perfil está em regras_igreja.local_exato_para (sem regra gravada vale '{admin,lider}').
create function checkin.pode_ver_distancia(p_item uuid) returns boolean
language sql stable security definer set search_path = checkin, pg_temp as $$
  select coalesce((
    select (checkin.meu_perfil(i.igreja_id) = 'admin'
              and 'admin' = any (coalesce(r.local_exato_para, '{admin,lider}')))
        or (checkin.lidero(i.ministerio_id)
              and 'lider' = any (coalesce(r.local_exato_para, '{admin,lider}')))
      from checkin.itens_escala i
      left join checkin.regras_igreja r on r.igreja_id = i.igreja_id
     where i.id = p_item), false)
$$;

-- Distância de um registro como o usuário pode vê-la: só de registro fora_do_local que ele já pode ler
-- (posso_ler_item) e só quando pode_ver_distancia. Nos demais casos, nulo.
create function checkin.distancia_visivel(p_registro uuid) returns int
language sql stable security definer set search_path = checkin, pg_temp as $$
  select r.distancia_m from checkin.registros r
   where r.id = p_registro
     and r.situacao = 'fora_do_local'
     and checkin.posso_ler_item(r.item_id)
     and checkin.pode_ver_distancia(r.item_id)
$$;

revoke execute on function checkin.pode_ver_distancia(uuid), checkin.distancia_visivel(uuid) from public, anon;
grant execute on function checkin.pode_ver_distancia(uuid), checkin.distancia_visivel(uuid) to authenticated, service_role;

-- ---------- 4. Visão sem coordenadas ----------
-- security_invoker: as políticas de registros valem para quem consulta a visão.
create view checkin.registros_visiveis with (security_invoker = true) as
  select r.id, r.igreja_id, r.item_id, r.tipo, r.situacao, r.em,
         checkin.distancia_visivel(r.id) as distancia_m, r.criado_em
    from checkin.registros r;

revoke all on checkin.registros_visiveis from public, anon;
grant select on checkin.registros_visiveis to authenticated, service_role;

-- ---------- 5. Gravação atômica da chegada, sem coordenadas ----------
-- Mesma semântica da 0006: muda a entrada só se ela ainda é aguardando ou fora_do_local e, só então,
-- acrescenta o registro. Dois toques seguidos geram um registro só, e presente nunca vira atrasado.
create function checkin.registrar_entrada(
  p_item uuid,
  p_situacao checkin.situacao_entrada,
  p_em timestamptz,
  p_distancia_m int
) returns boolean
language plpgsql set search_path = checkin, pg_temp as $$
declare
  v_igreja uuid;
begin
  if p_situacao is null or p_situacao not in ('presente', 'atrasado', 'fora_do_local') then
    raise exception 'Situação de entrada inválida para um toque' using errcode = '22023';
  end if;
  if p_distancia_m is not null and p_distancia_m < 0 then
    raise exception 'Distância inválida' using errcode = '22023';
  end if;
  if p_situacao <> 'fora_do_local' and p_distancia_m is not null then
    raise exception 'A distância só é guardada quando a pessoa ainda não chegou' using errcode = '22023';
  end if;

  update checkin.itens_escala
     set entrada = p_situacao
   where id = p_item
     and entrada in ('aguardando', 'fora_do_local')
  returning igreja_id into v_igreja;
  if not found then
    return false;
  end if;

  insert into checkin.registros (igreja_id, item_id, tipo, situacao, em, distancia_m)
  values (v_igreja, p_item, 'entrada', p_situacao::text, coalesce(p_em, now()), p_distancia_m);
  return true;
end $$;

revoke all on function checkin.registrar_entrada(uuid, checkin.situacao_entrada, timestamptz, int)
  from public, anon, authenticated;
grant execute on function checkin.registrar_entrada(uuid, checkin.situacao_entrada, timestamptz, int)
  to service_role;

comment on column checkin.regras_igreja.local_exato_para is
  'Perfis que veem a distância aproximada de quem ainda não chegou (admin, lider). Nome mantido da 0001.';

-- ---------- 6. Números do dono: chegadas, sem os toques de quem ainda estava a caminho ----------
-- Substitui a função da 0009 (create or replace mantém a mesma assinatura e os privilégios: só
-- authenticated e service_role executam, e a própria função recusa quem não é dono).
--   checkins_30d (nome mantido): escalas com chegada confirmada (presente ou atrasado) nos últimos 30 dias,
--   uma por item, mesmo que a pessoa tenha tocado antes de longe.
create or replace function checkin.numeros_gerais()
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
           (select count(distinct r.item_id)::int from checkin.registros r
             where r.igreja_id = g.id and r.tipo = 'entrada' and r.situacao in ('presente', 'atrasado')
               and r.em >= now() - interval '30 days' and r.em <= now())
      from checkin.igrejas g
     order by g.nome, g.id;
end $$;
