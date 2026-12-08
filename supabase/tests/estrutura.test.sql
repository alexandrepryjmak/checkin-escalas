-- Estrutura ministerial (0015): níveis, unidades em árvore, ministérios nas unidades, líderes de unidade,
-- funções e tipos. Escopo de líder de unidade: vê o que está abaixo, não vê o que está ao lado.
-- Igreja A = a0...01, Igreja B = a0...02. Todos os nomes são inventados.
begin;
select plan(80);

-- ===== Dados inventados =====
insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'ana.admin@exemplo.com'),
  ('10000000-0000-0000-0000-000000000002', 'bruno.lider@exemplo.com'),
  ('10000000-0000-0000-0000-000000000003', 'carla.consulta@exemplo.com'),
  ('10000000-0000-0000-0000-000000000004', 'diego.vol@exemplo.com'),
  ('10000000-0000-0000-0000-000000000005', 'elisa.vol@exemplo.com'),
  ('10000000-0000-0000-0000-000000000006', 'fabio.vol@exemplo.com'),
  ('10000000-0000-0000-0000-000000000007', 'gabriela.admin@exemplo.com'),
  ('10000000-0000-0000-0000-000000000011', 'lia.lider@exemplo.com'),
  ('10000000-0000-0000-0000-000000000012', 'marcos.inativo@exemplo.com');

insert into checkin.igrejas (id, nome) values
  ('a0000000-0000-0000-0000-000000000001', 'Igreja A'),
  ('a0000000-0000-0000-0000-000000000002', 'Igreja B');

insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Ana Souza',      'ana.admin@exemplo.com',      'admin',      true,  '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Bruno Lima',     'bruno.lider@exemplo.com',    'lider',      true,  '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'Carla Dias',     'carla.consulta@exemplo.com', 'consulta',   true,  '10000000-0000-0000-0000-000000000003'),
  ('20000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Diego Rocha',    'diego.vol@exemplo.com',      'voluntario', true,  '10000000-0000-0000-0000-000000000004'),
  ('20000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'Elisa Melo',     'elisa.vol@exemplo.com',      'voluntario', true,  '10000000-0000-0000-0000-000000000005'),
  ('20000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000001', 'Fábio Nunes',    'fabio.vol@exemplo.com',      'voluntario', true,  '10000000-0000-0000-0000-000000000006'),
  ('20000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000002', 'Gabriela Pires', 'gabriela.admin@exemplo.com', 'admin',      true,  '10000000-0000-0000-0000-000000000007'),
  ('20000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000001', 'Lia Prado',      'lia.lider@exemplo.com',      'lider',      true,  '10000000-0000-0000-0000-000000000011'),
  ('20000000-0000-0000-0000-000000000012', 'a0000000-0000-0000-0000-000000000001', 'Marcos Teles',   'marcos.inativo@exemplo.com', 'lider',      false, '10000000-0000-0000-0000-000000000012');

-- níveis
insert into checkin.niveis (id, igreja_id, nome, ordem) values
  ('b1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Campus', 1),
  ('b1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Área', 2),
  ('b1000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'Departamento', 3),
  ('b1000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-000000000002', 'Campus', 1);

-- Campus Centro > Culto > (Música, Técnica) ; Campus Centro > Acolhimento ; Igreja B: Campus B
insert into checkin.unidades (id, igreja_id, nivel_id, pai_id, nome) values
  ('b2000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', null, 'Campus Centro');
insert into checkin.unidades (id, igreja_id, nivel_id, pai_id, nome) values
  ('b2000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002', 'b2000000-0000-0000-0000-000000000001', 'Culto'),
  ('b2000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002', 'b2000000-0000-0000-0000-000000000001', 'Acolhimento');
insert into checkin.unidades (id, igreja_id, nivel_id, pai_id, nome) values
  ('b2000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000003', 'b2000000-0000-0000-0000-000000000002', 'Música'),
  ('b2000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000003', 'b2000000-0000-0000-0000-000000000002', 'Técnica'),
  ('b2000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000009', null, 'Campus B');

insert into checkin.ministerios (id, igreja_id, nome, unidade_id) values
  ('30000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Louvor',   'b2000000-0000-0000-0000-000000000004'),
  ('30000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Recepção', 'b2000000-0000-0000-0000-000000000003'),
  ('30000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'Mídia',    'b2000000-0000-0000-0000-000000000005'),
  ('30000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Kids',     null),
  ('30000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-000000000002', 'Louvor B', 'b2000000-0000-0000-0000-000000000009');

insert into checkin.vinculo_ministerios (igreja_id, vinculo_id, ministerio_id) values
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000001'), -- Diego no Louvor
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000002'), -- Elisa na Recepção
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000003'); -- Fábio na Mídia

-- Bruno lidera a unidade Culto (sem ligação direta com ministério nenhum)
insert into checkin.liderancas (igreja_id, unidade_id, vinculo_id) values
  ('a0000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002');

insert into checkin.funcoes (id, igreja_id, ministerio_id, nome) values
  ('b3000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Vocal'),
  ('b3000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'Porta principal'),
  ('b3000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Guitarra');

insert into checkin.tipos_evento (id, igreja_id, nome) values
  ('b4000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Culto de domingo'),
  ('b4000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-000000000002', 'Culto B');
insert into checkin.tipos_escala (id, igreja_id, nome) values
  ('b5000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Regular'),
  ('b5000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-000000000002', 'Regular B');

insert into checkin.locais (id, igreja_id, nome, lat, lng) values
  ('40000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Templo A', -26.2433, -48.6384);
insert into checkin.eventos (id, igreja_id, nome, tipo_evento_id) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Culto A', 'b4000000-0000-0000-0000-000000000001');

insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, funcao_id, tipo_escala_id) values
  ('60000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '2030-01-06 22:00+00', '2030-01-07 00:00+00', 'b3000000-0000-0000-0000-000000000001', 'b5000000-0000-0000-0000-000000000001'),
  ('60000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', '2030-01-06 22:00+00', '2030-01-07 00:00+00', 'b3000000-0000-0000-0000-000000000002', null),
  ('60000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000001', '2030-01-06 22:00+00', '2030-01-07 00:00+00', null, null);
-- ===== fim dos dados =====

-- ---------- Bruno, líder da unidade Culto: vê abaixo, não vê ao lado ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.lider@exemplo.com","role":"authenticated"}', true);
select is(checkin.lidero('30000000-0000-0000-0000-000000000001'), true, 'líder da unidade lidera o Louvor (dois níveis abaixo)');
select is(checkin.lidero('30000000-0000-0000-0000-000000000003'), true, 'líder da unidade lidera a Mídia (abaixo)');
select is(checkin.lidero('30000000-0000-0000-0000-000000000002'), false, 'líder da unidade não lidera a Recepção (ao lado)');
select is(checkin.lidero('30000000-0000-0000-0000-000000000004'), false, 'líder da unidade não lidera ministério sem unidade');
select is((select array_agg(ministerio_id order by ministerio_id) from checkin.ministerios_que_lidero('a0000000-0000-0000-0000-000000000001')),
  array['30000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000003']::uuid[], 'ministerios_que_lidero traz os dois ministérios abaixo da unidade');
select is_empty($$select * from checkin.ministerios_que_lidero('a0000000-0000-0000-0000-000000000002')$$, 'ministerios_que_lidero de outra igreja vem vazio');
select is((select array_agg(id order by id) from checkin.itens_escala),
  array['60000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000003']::uuid[], 'líder da unidade lê só os itens dos ministérios abaixo');
select is((select array_agg(id order by id) from checkin.vinculos),
  array['20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000006']::uuid[], 'líder da unidade lê o próprio vínculo e as pessoas dos ministérios abaixo');
select is(checkin.posso_ler_item('60000000-0000-0000-0000-000000000002'), false, 'posso_ler_item falso para item da Recepção');
select lives_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000001', '2030-01-13 22:00+00', '2030-01-14 00:00+00')$$, 'líder da unidade escala pessoa da Mídia');
select throws_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', '2030-01-13 22:00+00', '2030-01-14 00:00+00')$$, '42501', null, 'líder da unidade não escala na Recepção');
select lives_ok($$insert into checkin.funcoes (igreja_id, ministerio_id, nome) values ('a0000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', 'Projeção')$$, 'líder da unidade cria função na Mídia');
select throws_ok($$insert into checkin.funcoes (igreja_id, ministerio_id, nome) values ('a0000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'Acolhida')$$, '42501', null, 'líder da unidade não cria função na Recepção');
select is_empty($$update checkin.funcoes set nome = 'Porta' where id = 'b3000000-0000-0000-0000-000000000002' returning id$$, 'líder da unidade não renomeia função da Recepção');
select throws_ok($$insert into checkin.unidades (igreja_id, nivel_id, nome) values ('a0000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'Campus Sul')$$, '42501', null, 'líder não cria unidade');
select throws_ok($$insert into checkin.liderancas (igreja_id, unidade_id, vinculo_id) values ('a0000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002')$$, '42501', null, 'líder não se põe como líder de outra unidade');
select is_empty($$update checkin.ministerios set unidade_id = 'b2000000-0000-0000-0000-000000000002' where id = '30000000-0000-0000-0000-000000000002' returning id$$, 'líder não puxa ministério para a unidade dele');
select throws_ok($$insert into checkin.tipos_evento (igreja_id, nome) values ('a0000000-0000-0000-0000-000000000001', 'Vigília')$$, '42501', null, 'líder não cria tipo de evento');
select ok((select count(*) from checkin.niveis) = 3 and (select count(*) from checkin.unidades) = 5 and (select count(*) from checkin.liderancas) = 1
  and (select count(*) from checkin.tipos_evento) = 1 and (select count(*) from checkin.tipos_escala) = 1, 'líder lê níveis, unidades, lideranças e tipos só da própria igreja');
reset role;

-- ---------- Quem lidera a raiz vê todos os ministérios debaixo dela ----------
insert into checkin.liderancas (igreja_id, unidade_id, vinculo_id) values
  ('a0000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000011');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000011","email":"lia.lider@exemplo.com","role":"authenticated"}', true);
select is((select array_agg(ministerio_id order by ministerio_id) from checkin.ministerios_que_lidero('a0000000-0000-0000-0000-000000000001')),
  array['30000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000003']::uuid[], 'líder da raiz lidera todos os ministérios abaixo dela (e não o sem unidade)');
select is((select count(*)::int from checkin.itens_escala), 4, 'líder da raiz lê todos os itens dos ministérios abaixo');
reset role;

-- ---------- Admin: árvore sem ciclo e sem igreja cruzada ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select throws_ok($$update checkin.unidades set pai_id = id where id = 'b2000000-0000-0000-0000-000000000002'$$, '23514', null, 'unidade não fica abaixo dela mesma');
select throws_ok($$update checkin.unidades set pai_id = 'b2000000-0000-0000-0000-000000000004' where id = 'b2000000-0000-0000-0000-000000000002'$$, '23514', null, 'unidade não fica abaixo de uma filha (ciclo)');
select throws_ok($$update checkin.unidades set pai_id = 'b2000000-0000-0000-0000-000000000005' where id = 'b2000000-0000-0000-0000-000000000001'$$, '23514', null, 'raiz não fica abaixo de uma neta (ciclo)');
select throws_ok($$update checkin.unidades set pai_id = 'b2000000-0000-0000-0000-000000000009' where id = 'b2000000-0000-0000-0000-000000000004'$$, '23514', null, 'unidade não fica abaixo de unidade de outra igreja');
select throws_ok($$insert into checkin.unidades (igreja_id, nivel_id, nome) values ('a0000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000009', 'Campus Sul')$$, '23503', null, 'unidade não usa nível de outra igreja');
select throws_ok($$insert into checkin.unidades (igreja_id, nivel_id, nome) values ('a0000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000009', 'Invasora')$$, '42501', null, 'admin não cria unidade em outra igreja');
select throws_ok($$update checkin.ministerios set unidade_id = 'b2000000-0000-0000-0000-000000000009' where id = '30000000-0000-0000-0000-000000000004'$$, '23503', null, 'ministério não fica em unidade de outra igreja');
select throws_ok($$insert into checkin.unidades (igreja_id, nivel_id, pai_id, nome) values ('a0000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000003', 'b2000000-0000-0000-0000-000000000002', ' música ')$$, '23505', null, 'nome repetido entre irmãs é recusado');

-- mover Técnica para Acolhimento: Bruno perde a Mídia na hora
select lives_ok($$update checkin.unidades set pai_id = 'b2000000-0000-0000-0000-000000000003' where id = 'b2000000-0000-0000-0000-000000000005'$$, 'admin move Técnica para Acolhimento');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.lider@exemplo.com","role":"authenticated"}', true);
select is(checkin.lidero('30000000-0000-0000-0000-000000000003'), false, 'depois de mover, o líder do Culto não lidera mais a Mídia');
select is((select array_agg(id order by id) from checkin.itens_escala), array['60000000-0000-0000-0000-000000000001']::uuid[], 'depois de mover, o líder do Culto lê só os itens do Louvor');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);

-- apagar: recusado com filhos ou ministérios; unidade vazia leva as lideranças junto
select throws_ok($$delete from checkin.unidades where id = 'b2000000-0000-0000-0000-000000000002'$$, '23503', null, 'unidade com unidades abaixo não é apagada');
select throws_ok($$delete from checkin.unidades where id = 'b2000000-0000-0000-0000-000000000004'$$, '23503', null, 'unidade com ministério ligado não é apagada');
select lives_ok($$update checkin.ministerios set unidade_id = null where id = '30000000-0000-0000-0000-000000000001'$$, 'admin desliga o Louvor da unidade Música');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.lider@exemplo.com","role":"authenticated"}', true);
select is(checkin.lidero('30000000-0000-0000-0000-000000000001'), false, 'ministério desligado sai do escopo do líder da unidade');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select lives_ok($$insert into checkin.liderancas (igreja_id, unidade_id, vinculo_id) values ('a0000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000011')$$, 'admin põe Lia como líder da Música');
select lives_ok($$delete from checkin.unidades where id = 'b2000000-0000-0000-0000-000000000004'$$, 'unidade vazia é apagada');
select is((select count(*)::int from checkin.liderancas where unidade_id = 'b2000000-0000-0000-0000-000000000004'), 0, 'as lideranças da unidade apagada saem junto');

-- lideranças: só vínculo ativo com perfil líder ou administrador, da mesma igreja
select throws_ok($$insert into checkin.liderancas (igreja_id, unidade_id, vinculo_id) values ('a0000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000004')$$, '23514', null, 'voluntário não lidera unidade');
select throws_ok($$insert into checkin.liderancas (igreja_id, unidade_id, vinculo_id) values ('a0000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000012')$$, '23514', null, 'líder inativo não lidera unidade');
select throws_ok($$insert into checkin.liderancas (igreja_id, unidade_id, vinculo_id) values ('a0000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000007')$$, '23503', null, 'pessoa de outra igreja não lidera unidade');
select lives_ok($$insert into checkin.liderancas (igreja_id, unidade_id, vinculo_id) values ('a0000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001')$$, 'administradora lidera unidade');
select throws_ok($$insert into checkin.liderancas (igreja_id, unidade_id, vinculo_id) values ('a0000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001')$$, '23505', null, 'a mesma pessoa não lidera a mesma unidade duas vezes');

-- níveis
select throws_ok($$insert into checkin.niveis (igreja_id, nome, ordem) values ('a0000000-0000-0000-0000-000000000001', 'Equipe', 2)$$, '23505', null, 'ordem de nível repetida é recusada');
select throws_ok($$insert into checkin.niveis (igreja_id, nome, ordem) values ('a0000000-0000-0000-0000-000000000001', ' campus ', 4)$$, '23505', null, 'nome de nível repetido (sem diferenciar caixa) é recusado');
select throws_ok($$delete from checkin.niveis where id = 'b1000000-0000-0000-0000-000000000002'$$, '23503', null, 'nível com unidades não é apagado');

-- funções e tipos
select throws_ok($$insert into checkin.funcoes (igreja_id, ministerio_id, nome) values ('a0000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', ' VOCAL ')$$, '23505', null, 'função repetida no mesmo ministério é recusada');
select lives_ok($$insert into checkin.funcoes (igreja_id, ministerio_id, nome) values ('a0000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 'Vocal')$$, 'o mesmo nome de função vale em outro ministério');
select throws_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, funcao_id) values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', '2030-01-20 22:00+00', '2030-01-21 00:00+00', 'b3000000-0000-0000-0000-000000000001')$$, '23503', null, 'item não usa função de outro ministério');
select throws_ok($$update checkin.itens_escala set funcao_id = 'b3000000-0000-0000-0000-000000000002' where id = '60000000-0000-0000-0000-000000000001'$$, '23503', null, 'item não troca para função de outro ministério');
select throws_ok($$delete from checkin.funcoes where id = 'b3000000-0000-0000-0000-000000000001'$$, '23503', null, 'função em uso numa escala não é apagada');
select throws_ok($$update checkin.eventos set tipo_evento_id = 'b4000000-0000-0000-0000-000000000009' where id = '50000000-0000-0000-0000-000000000001'$$, '23503', null, 'evento não usa tipo de outra igreja');
select throws_ok($$update checkin.itens_escala set tipo_escala_id = 'b5000000-0000-0000-0000-000000000009' where id = '60000000-0000-0000-0000-000000000002'$$, '23503', null, 'item não usa tipo de escala de outra igreja');
select throws_ok($$insert into checkin.tipos_escala (igreja_id, nome) values ('a0000000-0000-0000-0000-000000000001', 'regular')$$, '23505', null, 'tipo de escala repetido é recusado');
select throws_ok($$delete from checkin.tipos_evento where id = 'b4000000-0000-0000-0000-000000000001'$$, '23503', null, 'tipo de evento em uso não é apagado');
reset role;

-- ---------- Ninguém ganha acesso por engano ----------
-- o conjunto calculado uma vez por consulta é o mesmo de lidero / ministerios_que_lidero
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000011","email":"lia.lider@exemplo.com","role":"authenticated"}', true);
select is(checkin.meus_ministerios_liderados(),
  (select array_agg(ministerio_id order by ministerio_id) from checkin.ministerios_que_lidero('a0000000-0000-0000-0000-000000000001')),
  'meus_ministerios_liderados devolve o mesmo conjunto de ministerios_que_lidero');
reset role;
-- igreja inativa não concede nada
update checkin.igrejas set ativa = false where id = 'a0000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000011","email":"lia.lider@exemplo.com","role":"authenticated"}', true);
select is(checkin.lidero('30000000-0000-0000-0000-000000000002'), false, 'igreja inativa: líder da raiz não lidera nada');
select is(checkin.meus_ministerios_liderados(), '{}'::uuid[], 'igreja inativa: conjunto de ministérios liderados vazio');
reset role;
update checkin.igrejas set ativa = true where id = 'a0000000-0000-0000-0000-000000000001';
-- rebaixar apaga as lideranças (com registro); repromover não devolve o acesso
update checkin.vinculos set perfil = 'voluntario' where id = '20000000-0000-0000-0000-000000000011';
select is((select count(*)::int from checkin.liderancas where vinculo_id = '20000000-0000-0000-0000-000000000011'), 0, 'rebaixar a voluntário apaga as lideranças de unidade');
select ok(exists (select 1 from checkin.log_acoes where acao like 'Líder de unidade removido%' and alvo = 'Lia Prado, Campus Centro'), 'a remoção fica no Registro da igreja');
update checkin.vinculos set perfil = 'lider' where id = '20000000-0000-0000-0000-000000000011';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000011","email":"lia.lider@exemplo.com","role":"authenticated"}', true);
select is_empty($$select * from checkin.ministerios_que_lidero('a0000000-0000-0000-0000-000000000001')$$, 'repromovida a líder, não volta a liderar a unidade');
reset role;
-- desativar também apaga; mudar só o nome não mexe
insert into checkin.liderancas (igreja_id, unidade_id, vinculo_id) values
  ('a0000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000011');
update checkin.vinculos set nome = 'Lia Prado Souza' where id = '20000000-0000-0000-0000-000000000011';
select is((select count(*)::int from checkin.liderancas where vinculo_id = '20000000-0000-0000-0000-000000000011'), 1, 'mudar o nome não apaga a liderança');
update checkin.vinculos set perfil = 'admin' where id = '20000000-0000-0000-0000-000000000011';
select is((select count(*)::int from checkin.liderancas where vinculo_id = '20000000-0000-0000-0000-000000000011'), 1, 'virar administradora mantém a liderança');
update checkin.vinculos set ativo = false where id = '20000000-0000-0000-0000-000000000011';
select is((select count(*)::int from checkin.liderancas where vinculo_id = '20000000-0000-0000-0000-000000000011'), 0, 'desativar apaga as lideranças de unidade');

-- ---------- Escala que já começou: função e tipo de escala travados ----------
insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, funcao_id) values
  ('60000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '2024-01-07 22:00+00', '2024-01-08 00:00+00', 'b3000000-0000-0000-0000-000000000001');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select throws_ok($$update checkin.itens_escala set funcao_id = 'b3000000-0000-0000-0000-000000000003' where id = '60000000-0000-0000-0000-000000000009'$$, '42501', null, 'função de escala que já passou não muda');
select throws_ok($$update checkin.itens_escala set tipo_escala_id = 'b5000000-0000-0000-0000-000000000001' where id = '60000000-0000-0000-0000-000000000009'$$, '42501', null, 'tipo de escala de escala que já passou não muda');
select lives_ok($$update checkin.itens_escala set tipo_escala_id = null where id = '60000000-0000-0000-0000-000000000001'$$, 'tipo de escala de escala futura muda');
reset role;

-- ---------- Consulta lê, não grava ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","email":"carla.consulta@exemplo.com","role":"authenticated"}', true);
select ok((select count(*) from checkin.unidades) = 4 and (select count(*) from checkin.funcoes) >= 4, 'consulta lê unidades e funções');
select throws_ok($$insert into checkin.funcoes (igreja_id, ministerio_id, nome) values ('a0000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000004', 'Berçário')$$, '42501', null, 'consulta não cria função');
select throws_ok($$insert into checkin.niveis (igreja_id, nome, ordem) values ('a0000000-0000-0000-0000-000000000001', 'Equipe', 9)$$, '42501', null, 'consulta não cria nível');

-- ---------- Voluntário: só a função dos próprios itens ----------
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"diego.vol@exemplo.com","role":"authenticated"}', true);
select is((select array_agg(nome) from checkin.funcoes), array['Vocal'], 'voluntário lê só a função dos próprios itens');
select ok((select count(*) from checkin.unidades) = 0 and (select count(*) from checkin.niveis) = 0 and (select count(*) from checkin.liderancas) = 0
  and (select count(*) from checkin.tipos_escala) = 0, 'voluntário não lê a estrutura nem os tipos');

-- ---------- Admin de outra igreja ----------
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000007","email":"gabriela.admin@exemplo.com","role":"authenticated"}', true);
select is((select array_agg(nome) from checkin.unidades), array['Campus B'], 'admin da igreja B lê só as próprias unidades');
reset role;

-- ---------- Permissões das funções usadas pelo cliente ----------
select is(has_function_privilege('authenticated', 'checkin.ministerios_que_lidero(uuid)', 'execute'), true, 'authenticated executa ministerios_que_lidero');
select is(has_function_privilege('anon', 'checkin.ministerios_que_lidero(uuid)', 'execute'), false, 'anon não executa ministerios_que_lidero');
select is(has_function_privilege('anon', 'checkin.lidero(uuid)', 'execute'), false, 'anon não executa lidero');
select is(has_function_privilege('anon', 'checkin.meus_ministerios_liderados()', 'execute'), false, 'anon não executa meus_ministerios_liderados');
select is(has_function_privilege('anon', 'checkin.meus_vinculos()', 'execute'), false, 'anon não executa meus_vinculos');
select is(has_function_privilege('authenticated', 'checkin.apagar_liderancas_sem_perfil()', 'execute'), false, 'authenticated não executa o gatilho de lideranças');

select * from finish();
rollback;
