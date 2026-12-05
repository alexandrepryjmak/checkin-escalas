-- Check-in de Escalas: segurança por linha.
-- Regra de ouro: uma igreja nunca lê dados de outra. O dono da plataforma lê só a lista de igrejas
-- (contagens virão por função security definer em tarefa posterior). Nenhum cliente grava em registros.
--
-- As funções auxiliares são security definer para que as políticas não se chamem em círculo.
-- Igreja com ativa = false não concede nada: meu_perfil, lidero e sou_vinculo exigem igreja ativa,
-- e todas as políticas e demais auxiliares passam por elas.
-- Cada uma responde só sobre o próprio usuário autenticado (auth.uid() / e-mail do token):
-- passar o id de algo de outra igreja devolve falso ou nulo, sem revelar se o id existe.

-- ---------- Funções auxiliares ----------
create function checkin.sou_dono() returns boolean
language sql stable security definer set search_path = checkin, pg_temp as $$
  select coalesce(
    (select true from checkin.donos_plataforma d
      where lower(trim(d.email)) = lower(trim(auth.jwt() ->> 'email'))
        and coalesce(trim(auth.jwt() ->> 'email'), '') <> ''
      limit 1),
    false)
$$;

-- Perfil do usuário autenticado na igreja, só com vínculo ativo.
create function checkin.meu_perfil(p_igreja uuid) returns checkin.perfil_igreja
language sql stable security definer set search_path = checkin, pg_temp as $$
  select v.perfil from checkin.vinculos v
    join checkin.igrejas g on g.id = v.igreja_id and g.ativa
   where v.igreja_id = p_igreja and v.usuario_id = auth.uid() and v.ativo
   limit 1
$$;

-- Verdadeiro quando o usuário autenticado é líder (vínculo ativo) ligado ao ministério.
create function checkin.lidero(p_ministerio uuid) returns boolean
language sql stable security definer set search_path = checkin, pg_temp as $$
  select exists (
    select 1 from checkin.vinculo_ministerios vm
      join checkin.vinculos v on v.id = vm.vinculo_id
      join checkin.igrejas g on g.id = v.igreja_id and g.ativa
     where vm.ministerio_id = p_ministerio
       and v.usuario_id = auth.uid() and v.ativo and v.perfil = 'lider')
$$;

-- Verdadeiro quando o vínculo é do próprio usuário autenticado e está ativo.
create function checkin.sou_vinculo(p_vinculo uuid) returns boolean
language sql stable security definer set search_path = checkin, pg_temp as $$
  select exists (
    select 1 from checkin.vinculos v
      join checkin.igrejas g on g.id = v.igreja_id and g.ativa
     where v.id = p_vinculo and v.usuario_id = auth.uid() and v.ativo)
$$;

-- Verdadeiro quando o vínculo pertence a algum ministério que o usuário autenticado lidera.
create function checkin.lidero_vinculo(p_vinculo uuid) returns boolean
language sql stable security definer set search_path = checkin, pg_temp as $$
  select exists (
    select 1 from checkin.vinculo_ministerios vm
     where vm.vinculo_id = p_vinculo and checkin.lidero(vm.ministerio_id))
$$;

-- Verdadeiro quando o local (ou evento) aparece em algum item do próprio usuário autenticado.
create function checkin.no_meu_item(p_local uuid, p_evento uuid) returns boolean
language sql stable security definer set search_path = checkin, pg_temp as $$
  select exists (
    select 1 from checkin.itens_escala i
     where (i.local_id = p_local or i.evento_id = p_evento)
       and checkin.sou_vinculo(i.vinculo_id))
$$;

-- Quem pode ler o registro: admin ou consulta da igreja, líder do ministério do item, ou o próprio voluntário.
create function checkin.posso_ler_item(p_item uuid) returns boolean
language sql stable security definer set search_path = checkin, pg_temp as $$
  select exists (
    select 1 from checkin.itens_escala i
     where i.id = p_item
       and (checkin.meu_perfil(i.igreja_id) in ('admin', 'consulta')
            or checkin.lidero(i.ministerio_id)
            or checkin.sou_vinculo(i.vinculo_id)))
$$;

-- Verdadeiro quando o usuário é admin da igreja do item, ou líder do ministério do item,
-- e esse perfil está em regras_igreja.local_exato_para (sem regra gravada vale '{admin,lider}').
create function checkin.pode_ver_local_exato(p_item uuid) returns boolean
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

-- Coordenadas de um registro, só quando pode_ver_local_exato. Usada pela visão registros_visiveis,
-- porque as colunas lat e lng da tabela não são legíveis pelo cliente.
create function checkin.coordenadas_visiveis(p_registro uuid)
returns table (lat double precision, lng double precision)
language sql stable security definer set search_path = checkin, pg_temp as $$
  select r.lat, r.lng from checkin.registros r
   where r.id = p_registro and checkin.pode_ver_local_exato(r.item_id)
$$;

-- Só a service_role (funções do servidor) muda presença e marcas de aviso.
create function checkin.travar_presenca() returns trigger
language plpgsql set search_path = checkin, pg_temp as $$
begin
  if (new.entrada is distinct from old.entrada
      or new.saida is distinct from old.saida
      or new.aviso_entrada_em is distinct from old.aviso_entrada_em
      or new.aviso_saida_em is distinct from old.aviso_saida_em)
     and auth.role() is distinct from 'service_role'
     and current_user in ('authenticated', 'anon') then
    raise exception 'Só o servidor altera entrada, saída e avisos do item'
      using errcode = '42501';
  end if;
  return new;
end $$;

create trigger itens_escala_travar_presenca before update on checkin.itens_escala
  for each row execute function checkin.travar_presenca();

-- ---------- Privilégios de execução ----------
revoke execute on all functions in schema checkin from public;
grant execute on function
  checkin.sou_dono(), checkin.meu_perfil(uuid), checkin.lidero(uuid), checkin.sou_vinculo(uuid),
  checkin.lidero_vinculo(uuid), checkin.no_meu_item(uuid, uuid), checkin.posso_ler_item(uuid),
  checkin.pode_ver_local_exato(uuid), checkin.coordenadas_visiveis(uuid)
  to authenticated, service_role;

-- ---------- Privilégios de tabela (nada para anon) ----------
revoke all on all tables in schema checkin from public, anon, authenticated;
grant all on all tables in schema checkin to service_role;

grant select on checkin.igrejas to authenticated;
grant update (nome, cidade, fuso) on checkin.igrejas to authenticated;   -- ativa fica com o dono, via função futura
-- donos_plataforma: nenhum privilégio de cliente (use sou_dono())

grant select on checkin.vinculos to authenticated;
grant insert (igreja_id, nome, email, perfil, ativo) on checkin.vinculos to authenticated;
grant update (nome, email, perfil, ativo) on checkin.vinculos to authenticated;  -- usuario_id só por vincular_pessoa
grant delete on checkin.vinculos to authenticated;

grant select, insert, update, delete on checkin.ministerios, checkin.vinculo_ministerios,
  checkin.locais, checkin.eventos to authenticated;
grant select, insert, update on checkin.regras_igreja to authenticated;

grant select, delete on checkin.itens_escala to authenticated;
grant insert (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) on checkin.itens_escala to authenticated;
grant update (evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) on checkin.itens_escala to authenticated;

-- registros: leitura sem lat e lng; nenhuma gravação
grant select (id, igreja_id, item_id, tipo, situacao, em, distancia_m, precisao_m, criado_em)
  on checkin.registros to authenticated;

grant select, delete on checkin.inscricoes_push to authenticated;
grant insert (usuario_id, endpoint, chaves) on checkin.inscricoes_push to authenticated;

grant select on checkin.aceites_termo to authenticated;
grant insert (usuario_id, igreja_id, versao) on checkin.aceites_termo to authenticated;
grant update (revogado_em) on checkin.aceites_termo to authenticated;

grant select on checkin.log_acoes to authenticated;
grant insert (igreja_id, acao, alvo) on checkin.log_acoes to authenticated;

-- ---------- Segurança por linha em todas as tabelas ----------
alter table checkin.igrejas enable row level security;
alter table checkin.donos_plataforma enable row level security;
alter table checkin.vinculos enable row level security;
alter table checkin.ministerios enable row level security;
alter table checkin.vinculo_ministerios enable row level security;
alter table checkin.locais enable row level security;
alter table checkin.regras_igreja enable row level security;
alter table checkin.eventos enable row level security;
alter table checkin.itens_escala enable row level security;
alter table checkin.registros enable row level security;
alter table checkin.inscricoes_push enable row level security;
alter table checkin.aceites_termo enable row level security;
alter table checkin.log_acoes enable row level security;

-- igrejas
create policy igrejas_ler on checkin.igrejas for select to authenticated
  using (checkin.sou_dono() or checkin.meu_perfil(id) is not null);
create policy igrejas_admin_alterar on checkin.igrejas for update to authenticated
  using (checkin.meu_perfil(id) = 'admin') with check (checkin.meu_perfil(id) = 'admin');

-- donos_plataforma: sem políticas (fechada para clientes)

-- vinculos
create policy vinculos_ler on checkin.vinculos for select to authenticated
  using (checkin.sou_vinculo(id)
         or checkin.meu_perfil(igreja_id) in ('admin', 'consulta')
         or checkin.lidero_vinculo(id));
create policy vinculos_admin_incluir on checkin.vinculos for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy vinculos_admin_alterar on checkin.vinculos for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin') with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy vinculos_admin_apagar on checkin.vinculos for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin');

-- ministerios
create policy ministerios_ler on checkin.ministerios for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'lider', 'consulta'));
create policy ministerios_admin_incluir on checkin.ministerios for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy ministerios_admin_alterar on checkin.ministerios for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin') with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy ministerios_admin_apagar on checkin.ministerios for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin');

-- vinculo_ministerios
create policy vinculo_ministerios_ler on checkin.vinculo_ministerios for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'consulta')
         or checkin.lidero(ministerio_id)
         or checkin.sou_vinculo(vinculo_id));
create policy vinculo_ministerios_admin_incluir on checkin.vinculo_ministerios for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy vinculo_ministerios_admin_alterar on checkin.vinculo_ministerios for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin') with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy vinculo_ministerios_admin_apagar on checkin.vinculo_ministerios for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin');

-- locais
create policy locais_ler on checkin.locais for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'lider', 'consulta')
         or checkin.no_meu_item(id, null));
create policy locais_admin_incluir on checkin.locais for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy locais_admin_alterar on checkin.locais for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin') with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy locais_admin_apagar on checkin.locais for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin');

-- regras_igreja: todo vínculo ativo lê (o app mostra a janela de check-in); só admin grava
create policy regras_ler on checkin.regras_igreja for select to authenticated
  using (checkin.meu_perfil(igreja_id) is not null);
create policy regras_admin_incluir on checkin.regras_igreja for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy regras_admin_alterar on checkin.regras_igreja for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin') with check (checkin.meu_perfil(igreja_id) = 'admin');

-- eventos
create policy eventos_ler on checkin.eventos for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'lider', 'consulta')
         or checkin.no_meu_item(null, id));
-- líder também cria eventos da própria igreja (Task 6); alterar e apagar ficam com o admin
create policy eventos_incluir on checkin.eventos for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) in ('admin', 'lider'));
create policy eventos_admin_alterar on checkin.eventos for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin') with check (checkin.meu_perfil(igreja_id) = 'admin');
create policy eventos_admin_apagar on checkin.eventos for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin');

-- itens_escala
create policy itens_ler on checkin.itens_escala for select to authenticated
  using (checkin.meu_perfil(igreja_id) in ('admin', 'consulta')
         or checkin.lidero(ministerio_id)
         or checkin.sou_vinculo(vinculo_id));
-- líder só escala, no ministério que lidera, pessoas ligadas a esse ministério
create policy itens_incluir on checkin.itens_escala for insert to authenticated
  with check (checkin.meu_perfil(igreja_id) = 'admin'
              or (checkin.lidero(ministerio_id)
                  and exists (select 1 from checkin.vinculo_ministerios vm
                               where vm.vinculo_id = itens_escala.vinculo_id
                                 and vm.ministerio_id = itens_escala.ministerio_id)));
create policy itens_alterar on checkin.itens_escala for update to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin' or checkin.lidero(ministerio_id))
  with check (checkin.meu_perfil(igreja_id) = 'admin'
              or (checkin.lidero(ministerio_id)
                  and exists (select 1 from checkin.vinculo_ministerios vm
                               where vm.vinculo_id = itens_escala.vinculo_id
                                 and vm.ministerio_id = itens_escala.ministerio_id)));
create policy itens_apagar on checkin.itens_escala for delete to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin' or checkin.lidero(ministerio_id));

-- registros: só leitura; nenhuma política de insert, update ou delete
create policy registros_ler on checkin.registros for select to authenticated
  using (checkin.posso_ler_item(item_id));

-- inscricoes_push: cada usuário só as próprias
create policy inscricoes_ler on checkin.inscricoes_push for select to authenticated
  using (usuario_id = auth.uid());
create policy inscricoes_incluir on checkin.inscricoes_push for insert to authenticated
  with check (usuario_id = auth.uid());
create policy inscricoes_apagar on checkin.inscricoes_push for delete to authenticated
  using (usuario_id = auth.uid());

-- aceites_termo: cada usuário só os próprios, e só em igreja onde tem vínculo ativo
create policy aceites_ler on checkin.aceites_termo for select to authenticated
  using (usuario_id = auth.uid());
create policy aceites_incluir on checkin.aceites_termo for insert to authenticated
  with check (usuario_id = auth.uid() and checkin.meu_perfil(igreja_id) is not null);
create policy aceites_alterar on checkin.aceites_termo for update to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

-- log_acoes: admin lê; admin e líder acrescentam a própria ação (registrarAcao, Task 5); ninguém altera
create policy log_admin_ler on checkin.log_acoes for select to authenticated
  using (checkin.meu_perfil(igreja_id) = 'admin');
create policy log_incluir on checkin.log_acoes for insert to authenticated
  with check (usuario_id = auth.uid() and checkin.meu_perfil(igreja_id) in ('admin', 'lider'));

-- ---------- Visão com coordenadas protegidas ----------
-- security_invoker: as políticas de registros valem para quem consulta a visão.
create view checkin.registros_visiveis with (security_invoker = true) as
  select r.id, r.igreja_id, r.item_id, r.tipo, r.situacao, r.em, r.distancia_m,
         c.lat, c.lng, r.precisao_m, r.criado_em
    from checkin.registros r
    left join lateral checkin.coordenadas_visiveis(r.id) c on true;

revoke all on checkin.registros_visiveis from public, anon;
grant select on checkin.registros_visiveis to authenticated, service_role;
