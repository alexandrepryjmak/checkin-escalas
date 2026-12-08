-- Check-in de Escalas, versão 2: totais mensais sem nomes de pessoas além do prazo de guarda.
-- A limpeza diária (0010) passa a somar em checkin.totais_mensais os itens que vai apagar, antes de apagar,
-- na mesma transação. O painel soma esses totais aos dados vivos nos gráficos de evolução e de volume.
-- Nada de pessoa entra aqui: só o mês, o ministério e os nomes de evento, escala, local e função.

-- ---------- Tabela ----------
create table checkin.totais_mensais (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  -- primeiro dia do mês do início do item, no fuso da igreja
  mes date not null check (extract(day from mes) = 1),
  -- sem chave estrangeira: apagado o ministério, o id fica guardado sem apontar para nada (o nome continua, e
  -- lidero() deixa de valer, então só admin e consulta leem). Com "on delete set null", apagar dois ministérios
  -- homônimos do mesmo mês colidiria na chave única.
  ministerio_id uuid null,
  ministerio_nome text not null,
  tipo_evento_nome text null,
  tipo_escala_nome text null,
  local_nome text null,
  funcao_nome text null,
  escalados int not null default 0 check (escalados >= 0),
  no_horario int not null default 0 check (no_horario >= 0),
  depois_do_inicio int not null default 0 check (depois_do_inicio >= 0),
  fora_do_local int not null default 0 check (fora_do_local >= 0),
  sem_confirmacao int not null default 0 check (sem_confirmacao >= 0),
  atualizado_em timestamptz not null default now(),
  check (no_horario + depois_do_inicio + fora_do_local + sem_confirmacao = escalados),
  -- uma linha por combinação: a limpeza de outro dia soma na mesma linha
  constraint totais_mensais_chave unique nulls not distinct
    (igreja_id, mes, ministerio_id, ministerio_nome, tipo_evento_nome, tipo_escala_nome, local_nome, funcao_nome)
);
create index totais_mensais_igreja_mes_idx on checkin.totais_mensais (igreja_id, mes);
create index totais_mensais_ministerio_idx on checkin.totais_mensais (ministerio_id);

-- ---------- Privilégios e segurança por linha ----------
-- O cliente só lê. Quem grava é a limpeza (security definer).
revoke all on checkin.totais_mensais from public, anon, authenticated;
grant select on checkin.totais_mensais to authenticated;
grant all on checkin.totais_mensais to service_role;

alter table checkin.totais_mensais enable row level security;

-- Admin e consulta leem tudo da igreja; o líder lê os ministérios do seu escopo (lidero já inclui o que está
-- abaixo das unidades que ele lidera). Linha de ministério apagado (id nulo) fica só para admin e consulta.
create policy totais_mensais_ler on checkin.totais_mensais for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'consulta')
         or (ministerio_id is not null and checkin.lidero(ministerio_id)));

-- ---------- Limpeza ----------
-- Mesma assinatura, mesmo retorno (total de linhas apagadas) e mesmos cortes da 0010. Antes dos deletes, soma
-- em totais_mensais os itens com fim anterior ao corte. Situação: presente = no horário, atrasado = depois do
-- início, fora_do_local = longe do local, sem_resposta e aguardando (janela que fechou sem toque) = sem confirmação.
create or replace function checkin.limpar_registros(p_agora timestamptz default now()) returns int
language plpgsql security definer set search_path = checkin, pg_temp as $$
declare
  v_registros int;
  v_itens int;
  v_eventos int;
  v_log int;
begin
  -- uma limpeza por vez: duas chamadas simultâneas contariam os mesmos itens duas vezes
  perform pg_advisory_xact_lock(hashtext('checkin.limpar_registros'));

  insert into checkin.totais_mensais as t
    (igreja_id, mes, ministerio_id, ministerio_nome, tipo_evento_nome, tipo_escala_nome, local_nome, funcao_nome,
     escalados, no_horario, depois_do_inicio, fora_do_local, sem_confirmacao)
  select i.igreja_id,
         date_trunc('month', i.inicio at time zone coalesce(z.name, 'America/Sao_Paulo'))::date,
         i.ministerio_id, m.nome, te.nome, ts.nome, lo.nome, f.nome,
         count(*)::int,
         (count(*) filter (where i.entrada = 'presente'))::int,
         (count(*) filter (where i.entrada = 'atrasado'))::int,
         (count(*) filter (where i.entrada = 'fora_do_local'))::int,
         (count(*) filter (where i.entrada in ('sem_resposta', 'aguardando')))::int
    from checkin.itens_escala i
    join checkin.cortes_guarda(p_agora) l on l.igreja_id = i.igreja_id
    join checkin.igrejas g on g.id = i.igreja_id
    -- fuso inválido numa igreja não pode parar a limpeza de todas: vale America/Sao_Paulo, como em avisos_a_enviar
    left join pg_timezone_names z on z.name = g.fuso
    join checkin.ministerios m on m.id = i.ministerio_id
    left join checkin.eventos e on e.id = i.evento_id
    left join checkin.tipos_evento te on te.id = e.tipo_evento_id
    left join checkin.tipos_escala ts on ts.id = i.tipo_escala_id
    left join checkin.locais lo on lo.id = i.local_id
    left join checkin.funcoes f on f.id = i.funcao_id
   where i.fim < l.corte
   group by i.igreja_id, 2, i.ministerio_id, m.nome, te.nome, ts.nome, lo.nome, f.nome
  on conflict on constraint totais_mensais_chave do update set
    escalados = t.escalados + excluded.escalados,
    no_horario = t.no_horario + excluded.no_horario,
    depois_do_inicio = t.depois_do_inicio + excluded.depois_do_inicio,
    fora_do_local = t.fora_do_local + excluded.fora_do_local,
    sem_confirmacao = t.sem_confirmacao + excluded.sem_confirmacao,
    atualizado_em = now();

  delete from checkin.registros r
   using checkin.itens_escala i, checkin.cortes_guarda(p_agora) l
   where i.id = r.item_id and i.igreja_id = r.igreja_id and l.igreja_id = i.igreja_id and i.fim < l.corte;
  get diagnostics v_registros = row_count;

  delete from checkin.itens_escala i
   using checkin.cortes_guarda(p_agora) l
   where l.igreja_id = i.igreja_id and i.fim < l.corte;
  get diagnostics v_itens = row_count;

  delete from checkin.eventos e
   using checkin.cortes_guarda(p_agora) l
   where l.igreja_id = e.igreja_id and e.criado_em < l.corte
     and not exists (select 1 from checkin.itens_escala i where i.evento_id = e.id);
  get diagnostics v_eventos = row_count;

  delete from checkin.log_acoes a
   using checkin.cortes_guarda(p_agora) l
   where l.igreja_id = a.igreja_id and a.em < l.corte;
  get diagnostics v_log = row_count;

  return v_registros + v_itens + v_eventos + v_log;
end $$;

-- create or replace mantém os privilégios da 0010; repetido para deixar explícito
revoke execute on function checkin.limpar_registros(timestamptz) from public, anon, authenticated;
grant execute on function checkin.limpar_registros(timestamptz) to service_role;

-- ---------- Fuso válido na igreja ----------
-- O administrador pode alterar o fuso (0002). Nome que o PostgreSQL não conhece é recusado na gravação, como em
-- criar_igreja (0009). A limpeza e os avisos também se defendem de um valor antigo inválido.
create function checkin.validar_fuso_igreja() returns trigger
language plpgsql set search_path = checkin, pg_temp as $$
begin
  if not exists (select 1 from pg_timezone_names z where z.name = new.fuso) then
    raise exception 'Fuso horário inválido: use um nome como America/Sao_Paulo' using errcode = '22023';
  end if;
  return new;
end $$;
revoke execute on function checkin.validar_fuso_igreja() from public, anon, authenticated;
create trigger igrejas_validar_fuso before insert or update of fuso on checkin.igrejas
  for each row execute function checkin.validar_fuso_igreja();
