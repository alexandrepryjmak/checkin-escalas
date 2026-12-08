-- Totais mensais (0016): a limpeza soma os itens que vai apagar, sem nomes de pessoas, no fuso da igreja,
-- e cada perfil lê só o que pode. Igreja A = São Paulo, guarda 12 meses. Igreja B = Tóquio, guarda 12 meses.
-- A limpeza roda com datas fixas (p_agora), para os meses não dependerem do dia do teste. Nomes inventados.
begin;
select plan(45);

create function pg_temp.u(prefixo text, n int) returns uuid language sql immutable as
  $$ select format('%s0000000-0000-0000-0000-%s', prefixo, lpad(n::text, 12, '0'))::uuid $$;

-- ===== Dados =====
insert into auth.users (id, email) values
  (pg_temp.u('1', 1), 'ana.admin@exemplo.com'),
  (pg_temp.u('1', 2), 'bruno.lider@exemplo.com'),
  (pg_temp.u('1', 3), 'carla.consulta@exemplo.com'),
  (pg_temp.u('1', 4), 'diego.vol@exemplo.com'),
  (pg_temp.u('1', 5), 'lia.lider@exemplo.com'),
  (pg_temp.u('1', 7), 'gabriela.admin@exemplo.com'),
  (pg_temp.u('1', 9), 'dono@plataforma.com');
insert into checkin.donos_plataforma (email) values ('dono@plataforma.com');

insert into checkin.igrejas (id, nome, fuso) values
  (pg_temp.u('a', 1), 'Igreja A', 'America/Sao_Paulo'),
  (pg_temp.u('a', 2), 'Igreja B', 'Asia/Tokyo');
insert into checkin.regras_igreja (igreja_id, guarda_meses) values (pg_temp.u('a', 1), 12), (pg_temp.u('a', 2), 12);

insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  (pg_temp.u('2', 1), pg_temp.u('a', 1), 'Ana Souza', 'ana.admin@exemplo.com', 'admin', true, pg_temp.u('1', 1)),
  (pg_temp.u('2', 2), pg_temp.u('a', 1), 'Bruno Lima', 'bruno.lider@exemplo.com', 'lider', true, pg_temp.u('1', 2)),
  (pg_temp.u('2', 3), pg_temp.u('a', 1), 'Carla Dias', 'carla.consulta@exemplo.com', 'consulta', true, pg_temp.u('1', 3)),
  (pg_temp.u('2', 4), pg_temp.u('a', 1), 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, pg_temp.u('1', 4)),
  (pg_temp.u('2', 5), pg_temp.u('a', 1), 'Lia Prado', 'lia.lider@exemplo.com', 'lider', true, pg_temp.u('1', 5)),
  (pg_temp.u('2', 7), pg_temp.u('a', 2), 'Gabriela Pires', 'gabriela.admin@exemplo.com', 'admin', true, pg_temp.u('1', 7)),
  (pg_temp.u('2', 8), pg_temp.u('a', 2), 'Hugo Alves', 'hugo.vol@exemplo.com', 'voluntario', true, null);

-- estrutura: Culto > Música (Louvor); Recepção sem unidade. Bruno lidera a unidade Culto; Lia lidera a Recepção direto.
insert into checkin.niveis (id, igreja_id, nome, ordem) values (pg_temp.u('b', 1), pg_temp.u('a', 1), 'Área', 1), (pg_temp.u('b', 2), pg_temp.u('a', 1), 'Departamento', 2);
insert into checkin.unidades (id, igreja_id, nivel_id, pai_id, nome) values (pg_temp.u('c', 1), pg_temp.u('a', 1), pg_temp.u('b', 1), null, 'Culto');
insert into checkin.unidades (id, igreja_id, nivel_id, pai_id, nome) values (pg_temp.u('c', 2), pg_temp.u('a', 1), pg_temp.u('b', 2), pg_temp.u('c', 1), 'Música');
insert into checkin.ministerios (id, igreja_id, nome, unidade_id) values
  (pg_temp.u('3', 1), pg_temp.u('a', 1), 'Louvor', pg_temp.u('c', 2)),
  (pg_temp.u('3', 2), pg_temp.u('a', 1), 'Recepção', null),
  (pg_temp.u('3', 9), pg_temp.u('a', 2), 'Louvor B', null);
insert into checkin.liderancas (igreja_id, unidade_id, vinculo_id) values (pg_temp.u('a', 1), pg_temp.u('c', 1), pg_temp.u('2', 2));
insert into checkin.vinculo_ministerios (igreja_id, vinculo_id, ministerio_id) values
  (pg_temp.u('a', 1), pg_temp.u('2', 4), pg_temp.u('3', 1)),
  (pg_temp.u('a', 1), pg_temp.u('2', 5), pg_temp.u('3', 2)),
  (pg_temp.u('a', 2), pg_temp.u('2', 8), pg_temp.u('3', 9));

insert into checkin.locais (id, igreja_id, nome, lat, lng) values
  (pg_temp.u('4', 1), pg_temp.u('a', 1), 'Templo São José', -26.2433, -48.6384),
  (pg_temp.u('4', 9), pg_temp.u('a', 2), 'Templo B', 35.0, 139.0);
insert into checkin.tipos_evento (id, igreja_id, nome) values (pg_temp.u('d', 1), pg_temp.u('a', 1), 'Culto de domingo');
insert into checkin.tipos_escala (id, igreja_id, nome) values (pg_temp.u('e', 1), pg_temp.u('a', 1), 'Regular');
insert into checkin.funcoes (id, igreja_id, ministerio_id, nome) values (pg_temp.u('f', 1), pg_temp.u('a', 1), pg_temp.u('3', 1), 'Vocal');
insert into checkin.eventos (id, igreja_id, nome, tipo_evento_id) values
  (pg_temp.u('5', 1), pg_temp.u('a', 1), 'Culto da manhã', pg_temp.u('d', 1)),
  (pg_temp.u('5', 2), pg_temp.u('a', 1), 'Ação de graças', null),
  (pg_temp.u('5', 9), pg_temp.u('a', 2), 'Culto B', null);

-- itens do Louvor no culto de domingo, função Vocal, tipo Regular, em dezembro de 2024 (São Paulo).
-- O primeiro começa em 01/01/2025 01:00 UTC, que é 31/12/2024 22:00 em São Paulo: entra em dezembro.
insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada, funcao_id, tipo_escala_id)
select pg_temp.u('6', n), pg_temp.u('a', 1), pg_temp.u('5', 1), pg_temp.u('3', 1), pg_temp.u('2', ((n - 1) % 5) + 1), pg_temp.u('4', 1),
       i, i + interval '2 hours', e::checkin.situacao_entrada, pg_temp.u('f', 1), pg_temp.u('e', 1)
  from (values (1, timestamptz '2025-01-01 01:00+00', 'presente'), (2, '2024-12-08 12:00+00', 'presente'), (3, '2024-12-08 12:00+00', 'atrasado'),
               (4, '2024-12-15 12:00+00', 'fora_do_local'), (5, '2024-12-15 12:00+00', 'sem_resposta'), (6, '2024-12-22 12:00+00', 'aguardando')) v(n, i, e);
-- Recepção, sem tipo nem função, em janeiro de 2025
insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada) values
  (pg_temp.u('6', 11), pg_temp.u('a', 1), pg_temp.u('5', 2), pg_temp.u('3', 2), pg_temp.u('2', 5), pg_temp.u('4', 1), '2025-01-05 12:00+00', '2025-01-05 14:00+00', 'presente'),
-- depois do corte da primeira limpeza (2025-06-15): fica
  (pg_temp.u('6', 12), pg_temp.u('a', 1), pg_temp.u('5', 2), pg_temp.u('3', 2), pg_temp.u('2', 5), pg_temp.u('4', 1), '2025-07-01 12:00+00', '2025-07-01 14:00+00', 'presente');
-- Igreja B: 31/12/2024 16:00 UTC é 01/01/2025 01:00 em Tóquio: entra em janeiro
insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada) values
  (pg_temp.u('6', 91), pg_temp.u('a', 2), pg_temp.u('5', 9), pg_temp.u('3', 9), pg_temp.u('2', 8), pg_temp.u('4', 9), '2024-12-31 16:00+00', '2024-12-31 18:00+00', 'atrasado');
insert into checkin.registros (igreja_id, item_id, tipo, situacao, em) values
  (pg_temp.u('a', 1), pg_temp.u('6', 2), 'entrada', 'presente', '2024-12-08 11:50+00'),
  (pg_temp.u('a', 1), pg_temp.u('6', 3), 'entrada', 'atrasado', '2024-12-08 12:20+00');
-- ===== fim dos dados =====

-- ===== Estrutura e privilégios =====
select has_table('checkin', 'totais_mensais', 'tabela totais_mensais existe');
select hasnt_column('checkin', 'totais_mensais', 'vinculo_id', 'totais sem vínculo de pessoa');
select hasnt_column('checkin', 'totais_mensais', 'pessoa_nome', 'totais sem nome de pessoa');
select is((select relrowsecurity from pg_class where oid = 'checkin.totais_mensais'::regclass), true, 'RLS ligada em totais_mensais');
select is(has_table_privilege('authenticated', 'checkin.totais_mensais', 'select'), true, 'authenticated lê (as políticas filtram)');
select is(has_table_privilege('authenticated', 'checkin.totais_mensais', 'insert'), false, 'authenticated não grava');
select is(has_table_privilege('authenticated', 'checkin.totais_mensais', 'update'), false, 'authenticated não altera');
select is(has_table_privilege('authenticated', 'checkin.totais_mensais', 'delete'), false, 'authenticated não apaga');
select is(has_table_privilege('anon', 'checkin.totais_mensais', 'select'), false, 'anon não lê');
select is(has_function_privilege('authenticated', 'checkin.limpar_registros(timestamptz)', 'execute'), false, 'authenticated continua sem executar a limpeza');
select is(has_function_privilege('service_role', 'checkin.limpar_registros(timestamptz)', 'execute'), true, 'service_role executa a limpeza');

-- ===== Primeira limpeza: corte em 2025-06-15 =====
select is((select count(*)::int from checkin.totais_mensais), 0, 'antes da limpeza não há totais');
set local role service_role;
select is(checkin.limpar_registros('2026-06-15 12:00+00'), 10, 'apaga 2 registros e 8 itens; o retorno não conta os totais');
reset role;

select results_eq(
  $$select mes, ministerio_nome, tipo_evento_nome, tipo_escala_nome, local_nome, funcao_nome, escalados, no_horario, depois_do_inicio, fora_do_local, sem_confirmacao
      from checkin.totais_mensais where igreja_id = pg_temp.u('a', 1) order by mes, ministerio_nome$$,
  $$values (date '2024-12-01', 'Louvor'::text, 'Culto de domingo'::text, 'Regular'::text, 'Templo São José'::text, 'Vocal'::text, 6, 2, 1, 1, 2),
           (date '2025-01-01', 'Recepção'::text, null::text, null::text, 'Templo São José'::text, null::text, 1, 1, 0, 0, 0)$$,
  'A: dezembro no fuso de São Paulo (o item das 22h de 31/12 entra), aguardando e sem_resposta somam em sem confirmação');
select is((select mes from checkin.totais_mensais where igreja_id = pg_temp.u('a', 2)), date '2025-01-01', 'B: o mês segue o fuso de Tóquio');
select is((select escalados + depois_do_inicio from checkin.totais_mensais where igreja_id = pg_temp.u('a', 2)), 2, 'B: um item depois do início');
select is((select count(*)::int from checkin.itens_escala where igreja_id = pg_temp.u('a', 1)), 1, 'A: só o item depois do corte fica');
select is((select ministerio_id from checkin.totais_mensais where ministerio_nome = 'Louvor'), pg_temp.u('3', 1), 'o id do ministério fica guardado');
select is((select count(*)::int from checkin.totais_mensais t where row(t.*)::text ~* 'diego|lia prado|hugo|bruno|ana souza|@'), 0, 'nenhum nome nem e-mail de pessoa nos totais');

-- ===== Segunda limpeza: soma na mesma linha, inclusive com colunas nulas =====
insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada) values
  (pg_temp.u('6', 13), pg_temp.u('a', 1), pg_temp.u('5', 2), pg_temp.u('3', 2), pg_temp.u('2', 5), pg_temp.u('4', 1), '2025-01-12 12:00+00', '2025-01-12 14:00+00', 'sem_resposta');
set local role service_role;
select is(checkin.limpar_registros('2026-06-15 12:00+00'), 1, 'segunda limpeza apaga só o item novo');
reset role;
select is((select count(*)::int from checkin.totais_mensais where igreja_id = pg_temp.u('a', 1)), 2, 'a combinação com nulos soma na linha que já existia');
select is((select (escalados, no_horario, sem_confirmacao)::text from checkin.totais_mensais where ministerio_nome = 'Recepção'), '(2,1,1)', 'Recepção de janeiro: 2 escalados, 1 no horário, 1 sem confirmação');
set local role service_role;
select is(checkin.limpar_registros('2026-06-15 12:00+00'), 0, 'limpeza repetida sem nada a apagar não muda os totais');
reset role;
select is((select sum(escalados)::int from checkin.totais_mensais where igreja_id = pg_temp.u('a', 1)), 8, 'A: 8 itens somados, nenhum contado duas vezes');

-- ===== Leitura por perfil =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.totais_mensais), 2, 'admin A lê os totais da igreja A');
select is((select count(*)::int from checkin.totais_mensais where igreja_id = pg_temp.u('a', 2)), 0, 'admin A não lê a igreja B');
select throws_ok($$insert into checkin.totais_mensais (igreja_id, mes, ministerio_nome) values ('a0000000-0000-0000-0000-000000000001', '2025-01-01', 'X')$$, '42501', null, 'admin não grava totais');
select throws_ok($$update checkin.totais_mensais set escalados = 0$$, '42501', null, 'admin não altera totais');
select throws_ok($$delete from checkin.totais_mensais$$, '42501', null, 'admin não apaga totais');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","email":"carla.consulta@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.totais_mensais), 2, 'consulta lê os totais da igreja');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.lider@exemplo.com","role":"authenticated"}', true);
select results_eq($$select ministerio_nome from checkin.totais_mensais$$, $$values ('Louvor'::text)$$, 'líder da unidade Culto lê o Louvor (abaixo dela) e não a Recepção');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000005","email":"lia.lider@exemplo.com","role":"authenticated"}', true);
select results_eq($$select ministerio_nome from checkin.totais_mensais$$, $$values ('Recepção'::text)$$, 'líder direta da Recepção lê só a Recepção');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"diego.vol@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.totais_mensais), 0, 'voluntário não lê totais');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.totais_mensais), 0, 'dono da plataforma não lê totais');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000007","email":"gabriela.admin@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.totais_mensais), 1, 'admin B lê só a igreja B');
reset role;
set local role anon;
select throws_ok($$select count(*) from checkin.totais_mensais$$, '42501', null, 'anon não lê totais');
reset role;

-- ===== Ministério apagado: o nome fica, só admin e consulta leem =====
delete from checkin.itens_escala where ministerio_id = pg_temp.u('3', 2);
delete from checkin.vinculo_ministerios where ministerio_id = pg_temp.u('3', 2);
delete from checkin.ministerios where id = pg_temp.u('3', 2);
select is((select count(*)::int from checkin.totais_mensais t where ministerio_nome = 'Recepção' and ministerio_id = pg_temp.u('3', 2)
             and not exists (select 1 from checkin.ministerios m where m.id = t.ministerio_id)), 1, 'ministério apagado: o total fica, com o nome e o id antigo');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.totais_mensais where ministerio_nome = 'Recepção'), 1, 'admin ainda lê o total do ministério apagado');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000005","email":"lia.lider@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.totais_mensais), 0, 'a líder do ministério apagado não lê mais');
reset role;

-- ===== Fuso inválido numa igreja não para a limpeza de nenhuma (vale America/Sao_Paulo) =====
-- simula um valor antigo inválido: o gatilho novo recusaria a gravação
alter table checkin.igrejas disable trigger igrejas_validar_fuso;
update checkin.igrejas set fuso = 'Marte/Base' where id = pg_temp.u('a', 2);
alter table checkin.igrejas enable trigger igrejas_validar_fuso;
insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada) values
  (pg_temp.u('6', 92), pg_temp.u('a', 2), pg_temp.u('5', 9), pg_temp.u('3', 9), pg_temp.u('2', 8), pg_temp.u('4', 9), '2025-03-01 02:00+00', '2025-03-01 04:00+00', 'presente');
insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada) values
  (pg_temp.u('6', 14), pg_temp.u('a', 1), pg_temp.u('5', 1), pg_temp.u('3', 1), pg_temp.u('2', 4), pg_temp.u('4', 1), '2025-03-09 12:00+00', '2025-03-09 14:00+00', 'presente');
set local role service_role;
select lives_ok($$select checkin.limpar_registros('2026-06-15 12:00+00')$$, 'limpeza segue com uma igreja de fuso inválido');
reset role;
select is((select mes from checkin.totais_mensais where igreja_id = pg_temp.u('a', 2) and mes >= '2025-02-01'), date '2025-02-01',
  'fuso inválido: o mês segue America/Sao_Paulo (01/03 02:00 UTC é 28/02 em São Paulo)');
select is((select count(*)::int from checkin.itens_escala where id in (pg_temp.u('6', 92), pg_temp.u('6', 14))), 0, 'os itens das duas igrejas foram apagados');

-- ===== Gravação de fuso e trava da limpeza =====
select throws_ok($$update checkin.igrejas set fuso = 'Marte/Base' where id = 'a0000000-0000-0000-0000-000000000001'$$, '22023', null, 'fuso inexistente é recusado na gravação');
select lives_ok($$update checkin.igrejas set fuso = 'America/Manaus' where id = 'a0000000-0000-0000-0000-000000000001'$$, 'fuso válido é aceito');
select ok(pg_get_functiondef('checkin.limpar_registros(timestamptz)'::regprocedure) ~ 'pg_advisory_xact_lock', 'a limpeza pega uma trava: duas ao mesmo tempo não contam em dobro');

select * from finish();
rollback;
