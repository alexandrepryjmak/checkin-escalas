-- Check-in de Escalas: avisos no celular e rotina de situações, com o relógio dentro do banco.
-- A Netlify (plano gratuito, por créditos) não agenda função a cada minuto sem custo. Aqui o pg_cron roda
-- checkin.tique_avisos() todo minuto: vira as situações vencidas (SQL puro) e, só se há aviso a mandar,
-- chama a função HTTP enviar-avisos uma vez (pg_net). Se nada vence, nada é chamado.

-- ---------- Extensões ----------
-- Em cada bloco, para uma falha não derrubar a outra. Onde não existem (banco de teste local) a migração segue.
do $$
begin
  create extension if not exists pg_cron;
exception when others then
  raise notice 'pg_cron indisponível (%): a rotina de avisos não será agendada', sqlerrm;
end $$;
do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net indisponível (%): tique_avisos não chamará a função', sqlerrm;
end $$;

-- ---------- Configuração interna ----------
-- URL da função e segredo compartilhado. Fechada para qualquer papel de cliente (e para a service_role):
-- só o dono do banco e as funções SECURITY DEFINER abaixo leem.
create table checkin.config_interna (
  chave text primary key,
  valor text not null
);
alter table checkin.config_interna enable row level security;
revoke all on checkin.config_interna from public, anon, authenticated, service_role;

-- ---------- Situações vencidas ----------
-- Entrada aguardando cuja janela fechou (início + fecha_min da igreja, 60 sem regras) vira sem_resposta.
-- A janela vai até o fechamento, inclusive (igual a avaliarEntrada): só passa a valer depois dele.
-- Saída aguardando de quem fez a entrada (presente ou atrasado) vira nao_confirmada em fim + 60 min.
-- SECURITY DEFINER: roda com os direitos do dono da tabela, que passa por travar_presenca e
-- travar_item_iniciado (elas só barram os papéis authenticated e anon). Devolve quantas linhas mudaram.
create function checkin.virar_situacoes(p_agora timestamptz default now()) returns int
language plpgsql security definer set search_path = checkin, pg_temp as $$
declare
  v_entradas int;
  v_saidas int;
begin
  update checkin.itens_escala i
     set entrada = 'sem_resposta'
   where i.entrada = 'aguardando'
     and p_agora > i.inicio + make_interval(mins => coalesce(
           (select r.fecha_min from checkin.regras_igreja r where r.igreja_id = i.igreja_id), 60));
  get diagnostics v_entradas = row_count;

  update checkin.itens_escala i
     set saida = 'nao_confirmada'
   where i.saida = 'aguardando'
     and i.entrada in ('presente', 'atrasado')
     and p_agora >= i.fim + interval '60 minutes';
  get diagnostics v_saidas = row_count;

  return v_entradas + v_saidas;
end $$;

-- ---------- Avisos devidos ----------
-- Gêmea em SQL de selecionarAvisos (src/shared/avisos.ts), usada só para decidir se vale chamar a função.
-- Mantenha as duas juntas; supabase/tests/avisos.test.sql e tests/enviar-avisos.test.ts têm os mesmos cenários.
-- Só conta item de vínculo ativo, com usuário, em igreja ativa (a função também descarta o resto).
create function checkin.avisos_a_enviar(p_agora timestamptz default now()) returns table (item_id uuid, tipo text)
language sql stable security definer set search_path = checkin, pg_temp as $$
  with base as (
    select i.id, i.inicio, i.fim, i.entrada, i.saida, i.aviso_entrada_em, i.aviso_saida_em,
           coalesce(r.aviso_min, 10) as aviso_min, coalesce(r.fecha_min, 60) as fecha_min
      from checkin.itens_escala i
      join checkin.vinculos v on v.id = i.vinculo_id and v.ativo and v.usuario_id is not null
      join checkin.igrejas g on g.id = i.igreja_id and g.ativa
      left join checkin.regras_igreja r on r.igreja_id = i.igreja_id
  )
  select b.id, 'entrada'::text
    from base b
   where b.entrada = 'aguardando' and b.aviso_entrada_em is null
     and p_agora >= b.inicio - make_interval(mins => b.aviso_min)
     and p_agora <= b.inicio + make_interval(mins => b.fecha_min)
  union all
  select b.id, 'saida'::text
    from base b
   where b.entrada in ('presente', 'atrasado') and b.saida = 'aguardando' and b.aviso_saida_em is null
     and p_agora >= b.fim
     and p_agora < b.fim + interval '60 minutes'
$$;

-- ---------- O tique de cada minuto ----------
-- Vira as situações; se há aviso a mandar, chama a função uma vez (net.http_post, assíncrono) com o segredo
-- no cabeçalho x-avisos-segredo. Sem URL ou segredo configurados, não faz nada. Falha na chamada não derruba
-- a rotina e não é registrada com o segredo. A chamada é dinâmica para compilar sem pg_net instalada.
create function checkin.tique_avisos() returns void
language plpgsql security definer set search_path = checkin, pg_temp as $$
declare
  v_url text;
  v_segredo text;
begin
  perform checkin.virar_situacoes();
  if not exists (select 1 from checkin.avisos_a_enviar()) then
    return;
  end if;
  select c.valor into v_url from checkin.config_interna c where c.chave = 'url_enviar_avisos';
  select c.valor into v_segredo from checkin.config_interna c where c.chave = 'segredo_avisos';
  if coalesce(v_url, '') = '' or coalesce(v_segredo, '') = '' then
    return;
  end if;
  begin
    execute 'select net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 10000)'
      using v_url,
            jsonb_build_object('Content-Type', 'application/json', 'x-avisos-segredo', v_segredo),
            '{}'::jsonb;
  exception when others then
    raise warning 'tique_avisos: não foi possível chamar a função de avisos (sqlstate %)', sqlstate;
  end;
end $$;

revoke execute on function
  checkin.virar_situacoes(timestamptz),
  checkin.avisos_a_enviar(timestamptz),
  checkin.tique_avisos()
  from public, anon, authenticated;

-- O notificador (service_role) pede a lista de avisos devidos ao banco, que é quem decide.
grant execute on function checkin.avisos_a_enviar(timestamptz) to service_role;

-- Teto de sanidade (24 h) para aviso, abertura e fechamento: o cálculo dos avisos conta com isso.
alter table checkin.regras_igreja
  add constraint regras_igreja_minutos_max check (aviso_min <= 1440 and abre_min <= 1440 and fecha_min <= 1440);

-- ---------- Agenda ----------
do $$
begin
  perform cron.schedule('checkin-avisos', '* * * * *', 'select checkin.tique_avisos()');
exception when others then
  raise notice 'cron.schedule indisponível (%): agende checkin.tique_avisos() de outro modo (README, seção Avisos)', sqlerrm;
end $$;

-- ---------- Inscrições de aviso: o aparelho pertence a quem está logado nele agora ----------
-- inscricoes_push.endpoint é único no banco inteiro. Um insert direto revelaria que o endpoint existe
-- (erro de unicidade) e deixaria uma pessoa bloquear o aparelho de outra. O cliente passa a usar as
-- duas funções abaixo e perde o insert na tabela.
drop policy inscricoes_incluir on checkin.inscricoes_push;
revoke insert (usuario_id, endpoint, chaves) on checkin.inscricoes_push from authenticated;

-- Grava (ou reatribui) o aparelho à pessoa logada: quem entrou por último no aparelho é o dono dele.
-- Só passa para outra pessoa quem apresenta as mesmas chaves do aparelho (o navegador do aparelho as tem);
-- saber o endereço não basta, senão alguém calaria os avisos de outra pessoa. O dono atual pode trocar as chaves.
create function checkin.salvar_inscricao(p_endpoint text, p_chaves jsonb) returns void
language plpgsql security definer set search_path = checkin, pg_temp as $$
begin
  if auth.uid() is null then
    raise exception 'Entre para ativar os avisos' using errcode = '42501';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 2048 then
    raise exception 'Endereço de aviso inválido' using errcode = '22023';
  end if;
  if p_chaves is null or jsonb_typeof(p_chaves) <> 'object'
     or jsonb_typeof(p_chaves -> 'p256dh') is distinct from 'string' or p_chaves ->> 'p256dh' = ''
     or jsonb_typeof(p_chaves -> 'auth') is distinct from 'string' or p_chaves ->> 'auth' = '' then
    raise exception 'Chaves de aviso inválidas' using errcode = '22023';
  end if;
  insert into checkin.inscricoes_push (usuario_id, endpoint, chaves)
  values (auth.uid(), p_endpoint, jsonb_build_object('p256dh', p_chaves ->> 'p256dh', 'auth', p_chaves ->> 'auth'))
  on conflict (endpoint) do update set usuario_id = excluded.usuario_id, chaves = excluded.chaves
    where checkin.inscricoes_push.usuario_id = auth.uid() or checkin.inscricoes_push.chaves = excluded.chaves;
  if not found then
    raise exception 'Este aparelho já está ligado a outra pessoa' using errcode = '42501';
  end if;
end $$;

-- Remove só o aparelho da própria pessoa (a segurança por linha filtra o resto). SECURITY INVOKER.
create function checkin.remover_inscricao(p_endpoint text) returns void
language sql set search_path = checkin, pg_temp as $$
  delete from checkin.inscricoes_push where endpoint = p_endpoint and usuario_id = auth.uid()
$$;

revoke execute on function checkin.salvar_inscricao(text, jsonb), checkin.remover_inscricao(text) from public, anon;
grant execute on function checkin.salvar_inscricao(text, jsonb), checkin.remover_inscricao(text) to authenticated;
