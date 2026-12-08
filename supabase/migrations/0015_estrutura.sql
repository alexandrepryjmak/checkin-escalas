-- Check-in de Escalas, versão 2: estrutura ministerial, funções e classificações.
-- Tudo é opcional para quem já usa o app: tabelas novas e colunas novas nulas. Igreja sem estrutura continua
-- exatamente como antes (o ministério segue sendo a folha onde as pessoas são escaladas).
--
-- Peças:
--   niveis        nomes livres e ordem (Campus 1, Área 2, Departamento 3...).
--   unidades      árvore por pai_id; gatilho recusa ciclo e pai de outra igreja; apagar com filhos ou
--                 ministérios ligados é recusado (chaves estrangeiras com restrict).
--   ministerios.unidade_id   o ministério pode ficar debaixo de uma unidade.
--   liderancas    quem lidera cada unidade (vínculo ativo com perfil lider ou admin).
--   funcoes       por ministério; itens_escala.funcao_id só aceita função do mesmo ministério do item.
--   tipos_evento, tipos_escala   classificações livres; eventos.tipo_evento_id e itens_escala.tipo_escala_id.
--
-- Escopo do líder: checkin.lidero (0002) é trocada por create or replace. Continua valendo o vínculo direto
-- com o ministério e passa a valer também liderar qualquer unidade acima do ministério. Todas as políticas e
-- funções que já usam lidero (itens, vínculos, ligações, registros, distância visível) herdam o escopo novo
-- sem serem reescritas. A regra é lida a cada consulta: mover ou apagar unidade, desligar ministério, rebaixar
-- ou desativar o líder e desativar a igreja mudam o acesso na hora.

-- ---------- Níveis ----------
create table checkin.niveis (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  ordem int not null check (ordem between 1 and 99),
  criado_em timestamptz not null default now(),
  unique (igreja_id, ordem),
  unique (id, igreja_id)
);
create unique index niveis_igreja_nome_uk on checkin.niveis (igreja_id, lower(trim(nome)));

-- ---------- Unidades ----------
create table checkin.unidades (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  nivel_id uuid not null,
  pai_id uuid null,
  nome text not null check (length(trim(nome)) > 0),
  criado_em timestamptz not null default now(),
  unique (id, igreja_id),
  foreign key (nivel_id, igreja_id) references checkin.niveis (id, igreja_id) on delete restrict,
  -- pai nulo não é conferido (MATCH SIMPLE); com pai, tem de ser da mesma igreja
  foreign key (pai_id, igreja_id) references checkin.unidades (id, igreja_id) on delete restrict
);
create index unidades_igreja_idx on checkin.unidades (igreja_id);
create index unidades_pai_idx on checkin.unidades (pai_id);
create index unidades_nivel_idx on checkin.unidades (nivel_id);
-- o mesmo nome não se repete entre irmãs (raízes contam como irmãs entre si)
create unique index unidades_irmas_nome_uk
  on checkin.unidades (igreja_id, coalesce(pai_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(trim(nome)));

-- Recusa pai de outra igreja (ou inexistente), a própria unidade como pai e qualquer unidade abaixo dela.
-- Trava a árvore da igreja durante a conferência: dois movimentos ao mesmo tempo (A para baixo de B e B para
-- baixo de A) não passam os dois. SECURITY DEFINER para enxergar a árvore inteira; não devolve dado nenhum.
create function checkin.validar_unidade() returns trigger
language plpgsql security definer set search_path = checkin, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('checkin.unidades:' || new.igreja_id::text, 0));
  if new.pai_id is null then
    return new;
  end if;
  if new.pai_id = new.id then
    raise exception 'Uma unidade não pode ficar abaixo dela mesma nem de uma unidade que está abaixo dela.'
      using errcode = '23514';
  end if;
  if not exists (select 1 from checkin.unidades p where p.id = new.pai_id and p.igreja_id = new.igreja_id) then
    raise exception 'A unidade acima não existe nesta igreja.' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and exists (
    with recursive acima (id, pai_id) as (
      select p.id, p.pai_id from checkin.unidades p where p.id = new.pai_id
      union
      select u.id, u.pai_id from checkin.unidades u join acima a on u.id = a.pai_id
    )
    select 1 from acima where acima.id = new.id
  ) then
    raise exception 'Uma unidade não pode ficar abaixo dela mesma nem de uma unidade que está abaixo dela.'
      using errcode = '23514';
  end if;
  return new;
end $$;

create trigger unidades_validar before insert or update of pai_id, igreja_id on checkin.unidades
  for each row execute function checkin.validar_unidade();

-- ---------- Ministério debaixo de uma unidade ----------
alter table checkin.ministerios add column unidade_id uuid null;
alter table checkin.ministerios
  add constraint ministerios_unidade_fk foreign key (unidade_id, igreja_id)
  references checkin.unidades (id, igreja_id) on delete restrict;
create index ministerios_unidade_idx on checkin.ministerios (unidade_id);

-- ---------- Lideranças de unidade ----------
create table checkin.liderancas (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  unidade_id uuid not null,
  vinculo_id uuid not null,
  criado_em timestamptz not null default now(),
  unique (unidade_id, vinculo_id),
  foreign key (unidade_id, igreja_id) references checkin.unidades (id, igreja_id) on delete cascade,
  foreign key (vinculo_id, igreja_id) references checkin.vinculos (id, igreja_id) on delete cascade
);
create index liderancas_vinculo_idx on checkin.liderancas (vinculo_id);
create index liderancas_igreja_idx on checkin.liderancas (igreja_id);

-- Só vínculo ativo com perfil lider ou admin entra como líder. Vínculo de outra igreja fica para a chave
-- estrangeira recusar. Mudar o perfil depois não dá acesso: lidero confere o perfil a cada consulta.
create function checkin.validar_lideranca() returns trigger
language plpgsql security definer set search_path = checkin, pg_temp as $$
begin
  if exists (select 1 from checkin.vinculos v
              where v.id = new.vinculo_id and v.igreja_id = new.igreja_id
                and not (v.ativo and v.perfil in ('lider', 'admin'))) then
    raise exception 'Só pessoas ativas com perfil líder ou administrador podem liderar uma unidade.'
      using errcode = '23514';
  end if;
  return new;
end $$;

create trigger liderancas_validar before insert or update on checkin.liderancas
  for each row execute function checkin.validar_lideranca();

-- ---------- Funções ----------
create table checkin.funcoes (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  ministerio_id uuid not null,
  nome text not null check (length(trim(nome)) > 0),
  criado_em timestamptz not null default now(),
  unique (id, igreja_id),
  unique (id, ministerio_id),
  foreign key (ministerio_id, igreja_id) references checkin.ministerios (id, igreja_id) on delete cascade
);
create unique index funcoes_ministerio_nome_uk on checkin.funcoes (ministerio_id, lower(trim(nome)));
create index funcoes_igreja_idx on checkin.funcoes (igreja_id);

-- ---------- Tipos ----------
create table checkin.tipos_evento (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  criado_em timestamptz not null default now(),
  unique (id, igreja_id)
);
create unique index tipos_evento_igreja_nome_uk on checkin.tipos_evento (igreja_id, lower(trim(nome)));

create table checkin.tipos_escala (
  id uuid primary key default gen_random_uuid(),
  igreja_id uuid not null references checkin.igrejas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  criado_em timestamptz not null default now(),
  unique (id, igreja_id)
);
create unique index tipos_escala_igreja_nome_uk on checkin.tipos_escala (igreja_id, lower(trim(nome)));

-- ---------- Colunas novas em eventos e itens (todas nulas) ----------
alter table checkin.eventos add column tipo_evento_id uuid null;
alter table checkin.eventos
  add constraint eventos_tipo_evento_fk foreign key (tipo_evento_id, igreja_id)
  references checkin.tipos_evento (id, igreja_id) on delete restrict;
create index eventos_tipo_evento_idx on checkin.eventos (tipo_evento_id);

alter table checkin.itens_escala add column funcao_id uuid null, add column tipo_escala_id uuid null;
-- a função é do mesmo ministério do item (e, por consequência, da mesma igreja)
alter table checkin.itens_escala
  add constraint itens_escala_funcao_fk foreign key (funcao_id, ministerio_id)
  references checkin.funcoes (id, ministerio_id) on delete restrict;
alter table checkin.itens_escala
  add constraint itens_escala_tipo_escala_fk foreign key (tipo_escala_id, igreja_id)
  references checkin.tipos_escala (id, igreja_id) on delete restrict;
create index itens_escala_funcao_idx on checkin.itens_escala (funcao_id);
create index itens_escala_tipo_escala_idx on checkin.itens_escala (tipo_escala_id);

-- ---------- Escopo do líder ----------
-- Mesma assinatura e mesmos privilégios da 0002. Verdadeiro quando o usuário autenticado, com vínculo ativo de
-- perfil lider em igreja ativa, está ligado ao ministério (como antes) ou lidera alguma unidade acima dele.
-- A subida pela árvore usa union (não union all): termina mesmo se um ciclo escapasse do gatilho.
create or replace function checkin.lidero(p_ministerio uuid) returns boolean
language sql stable security definer set search_path = checkin, pg_temp as $$
  select exists (
    select 1 from checkin.vinculo_ministerios vm
      join checkin.vinculos v on v.id = vm.vinculo_id
      join checkin.igrejas g on g.id = v.igreja_id and g.ativa
     where vm.ministerio_id = p_ministerio
       and v.usuario_id = auth.uid() and v.ativo and v.perfil = 'lider')
  or exists (
    with recursive acima (id, pai_id) as (
      select u.id, u.pai_id from checkin.ministerios m
        join checkin.unidades u on u.id = m.unidade_id and u.igreja_id = m.igreja_id
       where m.id = p_ministerio
      union
      select u.id, u.pai_id from checkin.unidades u join acima a on u.id = a.pai_id
    )
    select 1 from acima a
      join checkin.liderancas l on l.unidade_id = a.id
      join checkin.vinculos v on v.id = l.vinculo_id
      join checkin.igrejas g on g.id = v.igreja_id and g.ativa
     where v.usuario_id = auth.uid() and v.ativo and v.perfil = 'lider')
$$;

-- Ministérios da igreja no escopo do líder autenticado: ligados diretamente e abaixo das unidades que ele
-- lidera. O app usa para filtrar telas; a segurança continua nas políticas (que usam lidero).
create function checkin.ministerios_que_lidero(p_igreja uuid) returns table (ministerio_id uuid)
language sql stable security definer set search_path = checkin, pg_temp as $$
  select m.id from checkin.ministerios m
   where m.igreja_id = p_igreja and checkin.lidero(m.id)
   order by m.id
$$;

-- A função aparece em algum item do próprio usuário autenticado? (voluntário lê a função das próprias escalas)
create function checkin.funcao_no_meu_item(p_funcao uuid) returns boolean
language sql stable security definer set search_path = checkin, pg_temp as $$
  select exists (
    select 1 from checkin.itens_escala i
     where i.funcao_id = p_funcao and checkin.sou_vinculo(i.vinculo_id))
$$;

-- ---------- Privilégios ----------
revoke execute on function
  checkin.validar_unidade(), checkin.validar_lideranca(),
  checkin.ministerios_que_lidero(uuid), checkin.funcao_no_meu_item(uuid)
  from public, anon, authenticated;
grant execute on function checkin.ministerios_que_lidero(uuid), checkin.funcao_no_meu_item(uuid)
  to authenticated, service_role;
-- lidero mantém os privilégios da 0002 (create or replace não mexe); repetido para deixar explícito
revoke execute on function checkin.lidero(uuid) from public, anon;
grant execute on function checkin.lidero(uuid) to authenticated, service_role;

revoke all on checkin.niveis, checkin.unidades, checkin.liderancas, checkin.funcoes,
  checkin.tipos_evento, checkin.tipos_escala from public, anon, authenticated;
grant all on checkin.niveis, checkin.unidades, checkin.liderancas, checkin.funcoes,
  checkin.tipos_evento, checkin.tipos_escala to service_role;

grant select, delete on checkin.niveis, checkin.unidades, checkin.liderancas, checkin.funcoes,
  checkin.tipos_evento, checkin.tipos_escala to authenticated;
grant insert (igreja_id, nome, ordem) on checkin.niveis to authenticated;
grant update (nome, ordem) on checkin.niveis to authenticated;
grant insert (igreja_id, nivel_id, pai_id, nome) on checkin.unidades to authenticated;
grant update (nivel_id, pai_id, nome) on checkin.unidades to authenticated;
grant insert (igreja_id, unidade_id, vinculo_id) on checkin.liderancas to authenticated;
grant insert (igreja_id, ministerio_id, nome) on checkin.funcoes to authenticated;
grant update (nome) on checkin.funcoes to authenticated;
grant insert (igreja_id, nome) on checkin.tipos_evento, checkin.tipos_escala to authenticated;
grant update (nome) on checkin.tipos_evento, checkin.tipos_escala to authenticated;

-- itens_escala tem concessões por coluna (0002): as colunas novas entram no insert e no update do cliente
grant insert (funcao_id, tipo_escala_id) on checkin.itens_escala to authenticated;
grant update (funcao_id, tipo_escala_id) on checkin.itens_escala to authenticated;
-- eventos e ministerios já têm insert e update na tabela inteira (0002): tipo_evento_id e unidade_id entram junto

-- ---------- Segurança por linha ----------
alter table checkin.niveis enable row level security;
alter table checkin.unidades enable row level security;
alter table checkin.liderancas enable row level security;
alter table checkin.funcoes enable row level security;
alter table checkin.tipos_evento enable row level security;
alter table checkin.tipos_escala enable row level security;

-- Leitura: admin, líder e consulta da igreja. Escrita: só admin.
create policy niveis_ler on checkin.niveis for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'lider', 'consulta'));
create policy niveis_admin_incluir on checkin.niveis for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy niveis_admin_alterar on checkin.niveis for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin') with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy niveis_admin_apagar on checkin.niveis for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin');

create policy unidades_ler on checkin.unidades for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'lider', 'consulta'));
create policy unidades_admin_incluir on checkin.unidades for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy unidades_admin_alterar on checkin.unidades for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin') with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy unidades_admin_apagar on checkin.unidades for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin');

create policy liderancas_ler on checkin.liderancas for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'lider', 'consulta'));
create policy liderancas_admin_incluir on checkin.liderancas for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy liderancas_admin_apagar on checkin.liderancas for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin');

create policy tipos_evento_ler on checkin.tipos_evento for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'lider', 'consulta'));
create policy tipos_evento_admin_incluir on checkin.tipos_evento for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy tipos_evento_admin_alterar on checkin.tipos_evento for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin') with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy tipos_evento_admin_apagar on checkin.tipos_evento for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin');

create policy tipos_escala_ler on checkin.tipos_escala for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'lider', 'consulta'));
create policy tipos_escala_admin_incluir on checkin.tipos_escala for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy tipos_escala_admin_alterar on checkin.tipos_escala for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin') with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy tipos_escala_admin_apagar on checkin.tipos_escala for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin');

-- Funções: leitura de admin, líder e consulta, e do voluntário só a dos próprios itens.
-- Escrita: admin e o líder do ministério (inclusive quem lidera uma unidade acima dele).
create policy funcoes_ler on checkin.funcoes for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'lider', 'consulta')
         or checkin.funcao_no_meu_item(id));
create policy funcoes_incluir on checkin.funcoes for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin' or checkin.lidero(ministerio_id));
create policy funcoes_alterar on checkin.funcoes for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin' or checkin.lidero(ministerio_id))
  with check (checkin.meu_perfil(igreja_id) = 'admin' or checkin.lidero(ministerio_id));
create policy funcoes_apagar on checkin.funcoes for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin' or checkin.lidero(ministerio_id));

-- ---------- Escala que já começou: função e tipo de escala também ficam travados ----------
-- Mesma regra da 0005 (create or replace mantém o gatilho), agora com as colunas novas: o histórico que
-- alimenta os relatórios por função e por tipo de escala não é reescrito pelo cliente.
create or replace function checkin.travar_item_iniciado() returns trigger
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
          or new.fim is distinct from old.fim
          or new.funcao_id is distinct from old.funcao_id
          or new.tipo_escala_id is distinct from old.tipo_escala_id) then
    raise exception 'Esta escala já começou e não pode ser alterada' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- ---------- Pessoa que deixa de poder liderar perde as lideranças de unidade ----------
-- Desativar a pessoa ou mudar o perfil para algo que não seja lider ou admin apaga as lideranças dela, com
-- uma linha no Registro da igreja por unidade. Assim, reativar ou repromover a pessoa depois não devolve,
-- sem ninguém pedir, o acesso aos ministérios das unidades que ela liderava.
create function checkin.apagar_liderancas_sem_perfil() returns trigger
language plpgsql security definer set search_path = checkin, pg_temp as $$
begin
  if not (new.ativo and new.perfil in ('lider', 'admin')) then
    with apagadas as (
      delete from checkin.liderancas l where l.vinculo_id = new.id returning l.unidade_id
    )
    insert into checkin.log_acoes (igreja_id, usuario_id, acao, alvo)
    select new.igreja_id, auth.uid(), 'Líder de unidade removido (perfil ou pessoa desativada)', new.nome || ', ' || u.nome
      from apagadas a join checkin.unidades u on u.id = a.unidade_id;
  end if;
  return null;
end $$;

create trigger vinculos_apagar_liderancas after update of perfil, ativo on checkin.vinculos
  for each row execute function checkin.apagar_liderancas_sem_perfil();

-- ---------- Escopo do líder calculado uma vez por consulta ----------
-- As políticas abaixo chamavam lidero(ministerio_id) linha a linha. Agora comparam com o conjunto devolvido
-- por meus_ministerios_liderados(), dentro de (select ...) não correlacionado: o planejador calcula uma vez por
-- consulta (InitPlan). O conjunto é exatamente o dos ministérios em que lidero() é verdadeiro, das igrejas
-- onde a pessoa tem vínculo ativo de líder; o resultado das políticas não muda.
create function checkin.meus_ministerios_liderados() returns uuid[]
language sql stable security definer set search_path = checkin, pg_temp as $$
  select coalesce(array_agg(m.id order by m.id), '{}'::uuid[])
    from checkin.ministerios m
   where m.igreja_id in (select v.igreja_id from checkin.vinculos v
                          where v.usuario_id = auth.uid() and v.ativo and v.perfil = 'lider')
     and checkin.lidero(m.id)
$$;

-- Vínculos ativos do próprio usuário em igrejas ativas: o mesmo que sou_vinculo, como conjunto.
create function checkin.meus_vinculos() returns uuid[]
language sql stable security definer set search_path = checkin, pg_temp as $$
  select coalesce(array_agg(v.id order by v.id), '{}'::uuid[])
    from checkin.vinculos v
    join checkin.igrejas g on g.id = v.igreja_id and g.ativa
   where v.usuario_id = auth.uid() and v.ativo
$$;

revoke execute on function checkin.apagar_liderancas_sem_perfil(), checkin.meus_ministerios_liderados(), checkin.meus_vinculos()
  from public, anon, authenticated;
grant execute on function checkin.meus_ministerios_liderados(), checkin.meus_vinculos() to authenticated, service_role;

drop policy vinculos_ler on checkin.vinculos;
create policy vinculos_ler on checkin.vinculos for select to authenticated
  using (id = any ((select checkin.meus_vinculos())::uuid[])
         or checkin.meu_perfil(igreja_id) in ('admin', 'consulta')
         -- exists correlacionado: o custo depende das linhas pedidas, não do tamanho da tabela inteira
         or exists (select 1 from checkin.vinculo_ministerios vm
                     where vm.vinculo_id = vinculos.id
                       and vm.ministerio_id = any ((select checkin.meus_ministerios_liderados())::uuid[])));

drop policy vinculo_ministerios_ler on checkin.vinculo_ministerios;
create policy vinculo_ministerios_ler on checkin.vinculo_ministerios for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'consulta')
         or ministerio_id = any ((select checkin.meus_ministerios_liderados())::uuid[])
         or vinculo_id = any ((select checkin.meus_vinculos())::uuid[]));

drop policy itens_ler on checkin.itens_escala;
create policy itens_ler on checkin.itens_escala for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'consulta')
         or ministerio_id = any ((select checkin.meus_ministerios_liderados())::uuid[])
         or vinculo_id = any ((select checkin.meus_vinculos())::uuid[]));

drop policy itens_incluir on checkin.itens_escala;
create policy itens_incluir on checkin.itens_escala for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin'
              or (ministerio_id = any ((select checkin.meus_ministerios_liderados())::uuid[])
                  and exists (select 1 from checkin.vinculo_ministerios vm
                               where vm.vinculo_id = itens_escala.vinculo_id
                                 and vm.ministerio_id = itens_escala.ministerio_id)));

drop policy itens_alterar on checkin.itens_escala;
create policy itens_alterar on checkin.itens_escala for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin' or ministerio_id = any ((select checkin.meus_ministerios_liderados())::uuid[]))
  with check (checkin.meu_perfil(igreja_id) = 'admin'
              or (ministerio_id = any ((select checkin.meus_ministerios_liderados())::uuid[])
                  and exists (select 1 from checkin.vinculo_ministerios vm
                               where vm.vinculo_id = itens_escala.vinculo_id
                                 and vm.ministerio_id = itens_escala.ministerio_id)));

drop policy itens_apagar on checkin.itens_escala;
create policy itens_apagar on checkin.itens_escala for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin' or ministerio_id = any ((select checkin.meus_ministerios_liderados())::uuid[]));

-- registros: mesma regra de posso_ler_item (admin, consulta, líder do ministério do item ou o próprio voluntário),
-- com os conjuntos calculados uma vez
drop policy registros_ler on checkin.registros;
create policy registros_ler on checkin.registros for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'consulta')
         -- exists correlacionado pelo id do item: sem varrer itens_escala de todas as igrejas a cada leitura
         or exists (select 1 from checkin.itens_escala i
                     where i.id = registros.item_id
                       and (i.ministerio_id = any ((select checkin.meus_ministerios_liderados())::uuid[])
                            or i.vinculo_id = any ((select checkin.meus_vinculos())::uuid[]))));

drop policy funcoes_incluir on checkin.funcoes;
drop policy funcoes_alterar on checkin.funcoes;
drop policy funcoes_apagar on checkin.funcoes;
create policy funcoes_incluir on checkin.funcoes for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin' or ministerio_id = any ((select checkin.meus_ministerios_liderados())::uuid[]));
create policy funcoes_alterar on checkin.funcoes for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin' or ministerio_id = any ((select checkin.meus_ministerios_liderados())::uuid[]))
  with check (checkin.meu_perfil(igreja_id) = 'admin' or ministerio_id = any ((select checkin.meus_ministerios_liderados())::uuid[]));
create policy funcoes_apagar on checkin.funcoes for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin' or ministerio_id = any ((select checkin.meus_ministerios_liderados())::uuid[]));
