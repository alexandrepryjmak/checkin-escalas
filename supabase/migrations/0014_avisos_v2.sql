-- Check-in de Escalas, versão 2: avisos de escalado, véspera, reforço e resumo do líder.
-- Nada do que existe se perde: só colunas novas (com padrão), uma tabela nova, um gatilho novo e a função
-- avisos_a_enviar reescrita. O contrato do pg_cron (checkin-avisos roda checkin.tique_avisos() todo minuto e
-- só chama a função Netlify quando avisos_a_enviar() devolve linhas) continua o mesmo.

-- ---------- Marcas de aviso no item ----------
-- escala_alterada_em (além das colunas do plano) guarda quando o horário ou o local mudou pela última vez:
-- a véspera não sai para item criado ou alterado menos de 12 horas antes da hora do lembrete.
alter table checkin.itens_escala
  add column aviso_escalado_em timestamptz null,
  add column aviso_vespera_em timestamptz null,
  add column aviso_reforco_em timestamptz null,
  add column escala_alterada boolean not null default false,
  add column escala_alterada_em timestamptz null;

-- Itens que já existem não recebem aviso retroativo de "Você foi escalado".
-- Só os que ainda vão começar: item com início passado nunca recebe escalado (assim o histórico não é tocado
-- e o realtime não recebe uma rajada de linhas antigas).
update checkin.itens_escala set aviso_escalado_em = now() where aviso_escalado_em is null and inicio > now() - interval '1 day';

-- O cliente não ganha nenhum privilégio nas colunas novas (as concessões de 0002 são por coluna).
-- Ainda assim a trava de 0002 passa a conhecer as marcas novas, para o caso de uma concessão futura.
create or replace function checkin.travar_presenca() returns trigger
language plpgsql set search_path = checkin, pg_temp as $$
begin
  if (new.entrada is distinct from old.entrada
      or new.saida is distinct from old.saida
      or new.aviso_entrada_em is distinct from old.aviso_entrada_em
      or new.aviso_saida_em is distinct from old.aviso_saida_em
      or new.aviso_escalado_em is distinct from old.aviso_escalado_em
      or new.aviso_vespera_em is distinct from old.aviso_vespera_em
      or new.aviso_reforco_em is distinct from old.aviso_reforco_em
      or new.escala_alterada is distinct from old.escala_alterada
      or new.escala_alterada_em is distinct from old.escala_alterada_em)
     and auth.role() is distinct from 'service_role'
     and current_user in ('authenticated', 'anon') then
    raise exception 'Só o servidor altera entrada, saída e avisos do item'
      using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------- Mudança de horário ou local reinicia os avisos ----------
-- Item ainda futuro (o início antigo não chegou) que muda início, fim ou local: zera escalado, véspera,
-- entrada e reforço e marca a escala como alterada, para a pessoa receber "Sua escala mudou".
-- O nome começa por "zerar" de propósito: gatilhos BEFORE do mesmo evento rodam em ordem alfabética, e este
-- tem de rodar depois de itens_escala_travar_presenca, que recusaria ao cliente a mudança nas marcas.
create function checkin.zerar_avisos_da_escala() returns trigger
language plpgsql set search_path = checkin, pg_temp as $$
begin
  if old.inicio > now()
     and (new.inicio is distinct from old.inicio
          or new.fim is distinct from old.fim
          or new.local_id is distinct from old.local_id) then
    new.aviso_escalado_em := null;
    new.aviso_vespera_em := null;
    new.aviso_entrada_em := null;
    new.aviso_reforco_em := null;
    new.escala_alterada := true;
    new.escala_alterada_em := now();
  end if;
  return new;
end $$;

create trigger itens_escala_zerar_avisos before update of inicio, fim, local_id on checkin.itens_escala
  for each row execute function checkin.zerar_avisos_da_escala();

revoke execute on function checkin.zerar_avisos_da_escala() from public, anon, authenticated;

-- ---------- Hora do lembrete da véspera ----------
alter table checkin.regras_igreja
  add column vespera_hora smallint not null default 18 check (vespera_hora between 0 and 23);

-- ---------- Resumo do líder: um por evento, ministério e início ----------
-- Sem acesso de cliente: só o notificador (service_role) grava, para não mandar o mesmo resumo duas vezes.
create table checkin.resumos_lider (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  evento_id uuid not null references checkin.eventos (id) on delete cascade,
  ministerio_id uuid not null references checkin.ministerios (id) on delete cascade,
  inicio timestamptz not null,
  enviado_em timestamptz not null default now(),
  unique (evento_id, ministerio_id, inicio)
);
create index resumos_lider_igreja_idx on checkin.resumos_lider (igreja_id);
alter table checkin.resumos_lider enable row level security;
revoke all on checkin.resumos_lider from public, anon, authenticated;
grant all on checkin.resumos_lider to service_role;

-- ---------- Avisos devidos ----------
-- Gêmea em SQL de selecionarAvisos (src/shared/avisos.ts). Mantenha as duas juntas: supabase/tests/avisos.test.sql
-- e src/shared/avisos.test.ts têm os mesmos cenários. A coluna ministerio_id é nova, por isso a função é
-- apagada e criada de novo (com os mesmos privilégios de 0007).
--
-- Avisos pessoais (vínculo ativo, com usuário, em igreja ativa):
--  escalado: marca vazia, início no futuro e janela de entrada ainda fechada (se já abriu, o de entrada cobre).
--  vespera:  no fuso da igreja, de vespera_hora do dia anterior ao início até a meia-noite; marca vazia; item
--            criado ou alterado pelo menos 12 h antes da hora do lembrete (senão o de escalado já cobriu).
--  entrada:  como em 0007, valendo também para fora_do_local.
--  reforco:  do início ao fechamento, aguardando ou fora_do_local, marca vazia e aviso de entrada já enviado
--            há 5 min ou mais. Sem aviso de entrada enviado, vai o de entrada (nunca os dois juntos).
--  saida:    como em 0007.
-- Resumo do líder (vínculo ativo, com ou sem usuário, em igreja ativa): do início até 30 min depois, uma linha
-- por evento, ministério e início, ainda sem registro em resumos_lider. item_id é o de menor id do grupo.
-- Fuso inválido na igreja vale como America/Sao_Paulo (igual ao notificador).
create index itens_escala_fim_idx on checkin.itens_escala (fim);

drop function checkin.avisos_a_enviar(timestamptz);
create function checkin.avisos_a_enviar(p_agora timestamptz default now())
returns table (item_id uuid, tipo text, ministerio_id uuid)
language sql stable security definer set search_path = checkin, pg_temp as $$
  with igrejas_ativas as (
    select g.id, coalesce(z.name, 'America/Sao_Paulo') as fuso,
           coalesce(r.aviso_min, 10) as aviso_min, coalesce(r.fecha_min, 60) as fecha_min,
           coalesce(r.vespera_hora, 18)::int as vespera_hora
      from checkin.igrejas g
      left join pg_timezone_names z on z.name = g.fuso
      left join checkin.regras_igreja r on r.igreja_id = g.id
     where g.ativa
  ),
  itens as (
    select i.id, i.evento_id, i.ministerio_id, i.inicio, i.fim, i.entrada, i.saida,
           i.aviso_entrada_em, i.aviso_saida_em, i.aviso_escalado_em, i.aviso_vespera_em, i.aviso_reforco_em,
           greatest(i.criado_em, coalesce(i.escala_alterada_em, i.criado_em)) as marco,
           v.usuario_id is not null as com_usuario,
           g.fuso, g.aviso_min, g.fecha_min, g.vespera_hora
      from checkin.itens_escala i
      join checkin.vinculos v on v.id = i.vinculo_id and v.ativo
      join igrejas_ativas g on g.id = i.igreja_id
     -- nenhum aviso precisa de item que terminou há mais de 25 h (entrada e reforço vão até início + 24 h,
     -- saída até fim + 60 min, e fim > início); o recorte poupa a varredura do histórico a cada minuto
     where i.fim > p_agora - interval '25 hours'
  ),
  base as (
    select t.*,
           (t.entrada in ('aguardando', 'fora_do_local') and t.aviso_entrada_em is null
            and p_agora >= t.inicio - make_interval(mins => t.aviso_min)
            and p_agora <= t.inicio + make_interval(mins => t.fecha_min)) as entrada_devida,
           (((t.inicio at time zone t.fuso)::date - 1) + make_interval(hours => t.vespera_hora)) at time zone t.fuso as vespera_de,
           ((t.inicio at time zone t.fuso)::date)::timestamp at time zone t.fuso as vespera_ate
      from itens t
     where t.com_usuario
  )
  select b.id, 'escalado'::text, b.ministerio_id
    from base b
   where b.aviso_escalado_em is null and p_agora < b.inicio
     and p_agora < b.inicio - make_interval(mins => b.aviso_min)
  union all
  select b.id, 'vespera'::text, b.ministerio_id
    from base b
   where b.aviso_vespera_em is null
     and p_agora >= b.vespera_de and p_agora < b.vespera_ate
     and b.marco <= b.vespera_de - interval '12 hours'
  union all
  select b.id, 'entrada'::text, b.ministerio_id
    from base b
   where b.entrada_devida
  union all
  select b.id, 'reforco'::text, b.ministerio_id
    from base b
   where b.entrada in ('aguardando', 'fora_do_local') and b.aviso_reforco_em is null
     and p_agora >= b.inicio and p_agora <= b.inicio + make_interval(mins => b.fecha_min)
     and b.aviso_entrada_em is not null and b.aviso_entrada_em <= p_agora - interval '5 minutes'
  union all
  select b.id, 'saida'::text, b.ministerio_id
    from base b
   where b.entrada in ('presente', 'atrasado') and b.saida = 'aguardando' and b.aviso_saida_em is null
     and p_agora >= b.fim
     and p_agora < b.fim + interval '60 minutes'
  union all
  select min(t.id::text collate "C")::uuid, 'resumo_lider'::text, t.ministerio_id
    from itens t
   where p_agora >= t.inicio and p_agora <= t.inicio + interval '30 minutes'
     and not exists (select 1 from checkin.resumos_lider rl
                      where rl.evento_id = t.evento_id and rl.ministerio_id = t.ministerio_id and rl.inicio = t.inicio)
   group by t.evento_id, t.ministerio_id, t.inicio
$$;

revoke execute on function checkin.avisos_a_enviar(timestamptz) from public, anon, authenticated;
grant execute on function checkin.avisos_a_enviar(timestamptz) to service_role;

-- ---------- Aviso de teste: no máximo um a cada 30 s por pessoa ----------
-- Sem tabela nova: a marca fica nos aparelhos da pessoa. O cliente lê a coluna (só dos próprios aparelhos,
-- pela segurança por linha) mas não a altera: inscricoes_push não tem update para authenticated.
alter table checkin.inscricoes_push add column ultimo_teste_em timestamptz null;

-- Devolve quantos segundos faltam para o próximo teste (0 = liberado, e então já marca). Trava os aparelhos
-- da pessoa durante a conferência, para dois pedidos ao mesmo tempo não passarem juntos. Só a service_role
-- (função aviso-teste) chama.
create function checkin.marcar_aviso_teste(p_usuario uuid, p_agora timestamptz default now()) returns int
language plpgsql security definer set search_path = checkin, pg_temp as $$
declare
  v_ultimo timestamptz;
begin
  perform 1 from checkin.inscricoes_push where usuario_id = p_usuario for update;
  select max(ultimo_teste_em) into v_ultimo from checkin.inscricoes_push where usuario_id = p_usuario;
  if v_ultimo is not null and p_agora < v_ultimo + interval '30 seconds' then
    return ceil(extract(epoch from (v_ultimo + interval '30 seconds' - p_agora)))::int;
  end if;
  update checkin.inscricoes_push set ultimo_teste_em = p_agora where usuario_id = p_usuario;
  return 0;
end $$;

revoke execute on function checkin.marcar_aviso_teste(uuid, timestamptz) from public, anon, authenticated;
grant execute on function checkin.marcar_aviso_teste(uuid, timestamptz) to service_role;
