-- Permissões por perfil dentro da mesma igreja, distância aproximada de quem ainda não chegou e e-mail normalizado.
-- Igreja A = a0...01, Igreja B = a0...02. Todos os nomes são inventados.
begin;
select plan(72);

-- ===== Dados inventados (rodam como superusuário, antes de trocar de papel) =====
insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'ana.admin@exemplo.com'),     -- Ana Souza, admin A
  ('10000000-0000-0000-0000-000000000002', 'bruno.lider@exemplo.com'),   -- Bruno Lima, líder do Louvor A
  ('10000000-0000-0000-0000-000000000003', 'carla.consulta@exemplo.com'),-- Carla Dias, consulta A
  ('10000000-0000-0000-0000-000000000004', 'diego.vol@exemplo.com'),     -- Diego Rocha, voluntário Louvor A
  ('10000000-0000-0000-0000-000000000005', 'elisa.vol@exemplo.com'),     -- Elisa Melo, voluntária Recepção A
  ('10000000-0000-0000-0000-000000000006', 'fabio.inativo@exemplo.com'), -- Fábio Nunes, admin A inativo
  ('10000000-0000-0000-0000-000000000007', 'gabriela.admin@exemplo.com'),-- Gabriela Pires, admin B
  ('10000000-0000-0000-0000-000000000008', 'hugo.vol@exemplo.com'),      -- Hugo Alves, voluntário B
  ('10000000-0000-0000-0000-000000000009', 'dono@plataforma.com'),       -- Igor Teles, dono da plataforma
  ('10000000-0000-0000-0000-000000000010', 'joao.semvinculo@exemplo.com');-- João Prado, sem vínculo

insert into checkin.igrejas (id, nome, cidade, fuso) values
  ('a0000000-0000-0000-0000-000000000001', 'Igreja A', 'Cidade A', 'America/Sao_Paulo'),
  ('a0000000-0000-0000-0000-000000000002', 'Igreja B', 'Cidade B', 'America/Sao_Paulo');

insert into checkin.donos_plataforma (email) values ('dono@plataforma.com');

insert into checkin.regras_igreja (igreja_id) values
  ('a0000000-0000-0000-0000-000000000001'), ('a0000000-0000-0000-0000-000000000002');

insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Ana Souza',      'ana.admin@exemplo.com',      'admin',      true,  '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Bruno Lima',     'bruno.lider@exemplo.com',    'lider',      true,  '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'Carla Dias',     'carla.consulta@exemplo.com', 'consulta',   true,  '10000000-0000-0000-0000-000000000003'),
  ('20000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Diego Rocha',    'diego.vol@exemplo.com',      'voluntario', true,  '10000000-0000-0000-0000-000000000004'),
  ('20000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'Elisa Melo',     'elisa.vol@exemplo.com',      'voluntario', true,  '10000000-0000-0000-0000-000000000005'),
  ('20000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000001', 'Fábio Nunes',    'fabio.inativo@exemplo.com',  'admin',      false, '10000000-0000-0000-0000-000000000006'),
  ('20000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000002', 'Gabriela Pires', 'gabriela.admin@exemplo.com', 'admin',      true,  '10000000-0000-0000-0000-000000000007'),
  ('20000000-0000-0000-0000-000000000008', 'a0000000-0000-0000-0000-000000000002', 'Hugo Alves',     'hugo.vol@exemplo.com',       'voluntario', true,  '10000000-0000-0000-0000-000000000008');

insert into checkin.ministerios (id, igreja_id, nome) values
  ('30000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Louvor A'),
  ('30000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Recepção A'),
  ('30000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 'Louvor B');

insert into checkin.vinculo_ministerios (igreja_id, vinculo_id, ministerio_id) values
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001'), -- Bruno lidera Louvor A
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000001'), -- Diego no Louvor A
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000002'), -- Elisa na Recepção A
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000001'), -- Fábio (inativo) no Louvor A
  ('a0000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000008', '30000000-0000-0000-0000-000000000003'); -- Hugo no Louvor B

insert into checkin.locais (id, igreja_id, nome, endereco, lat, lng) values
  ('40000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Templo A', 'Rua Inventada, 1', -26.2433, -48.6384),
  ('40000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'Templo B', 'Rua Fictícia, 2',  -27.0000, -49.0000);

insert into checkin.eventos (id, igreja_id, nome, repete_semanal) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Culto A', true),
  ('50000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'Culto B', true);

insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada) values
  ('60000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '2026-12-06 22:00+00', '2026-12-07 00:00+00', 'fora_do_local'),
  ('60000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', '2026-12-06 22:00+00', '2026-12-07 00:00+00', 'presente'),
  ('60000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000002', '2026-12-06 22:00+00', '2026-12-07 00:00+00', 'fora_do_local');

insert into checkin.registros (id, igreja_id, item_id, tipo, situacao, em, distancia_m) values
  ('70000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'entrada', 'fora_do_local', '2026-12-06 21:55+00', 2000),
  ('70000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000002', 'entrada', 'presente',      '2026-12-06 21:41+00', null),
  ('70000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000003', 'entrada', 'fora_do_local', '2026-12-06 21:50+00', 2500);

insert into checkin.inscricoes_push (usuario_id, endpoint, chaves) values
  ('10000000-0000-0000-0000-000000000004', 'https://push.exemplo.com/diego', '{"p256dh":"x","auth":"y"}'),
  ('10000000-0000-0000-0000-000000000008', 'https://push.exemplo.com/hugo',  '{"p256dh":"x","auth":"y"}');

insert into checkin.aceites_termo (usuario_id, igreja_id, versao) values
  ('10000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', '2026-12-v1'),
  ('10000000-0000-0000-0000-000000000008', 'a0000000-0000-0000-0000-000000000002', '2026-12-v1');

insert into checkin.log_acoes (igreja_id, usuario_id, acao, alvo) values
  ('a0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'criou', 'local Templo A'),
  ('a0000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000007', 'criou', 'local Templo B');
-- ===== fim dos dados =====

-- ---------- Líder do Louvor A (Bruno Lima) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.lider@exemplo.com","role":"authenticated"}', true);
select is((select array_agg(id order by id) from checkin.itens_escala), array['60000000-0000-0000-0000-000000000001']::uuid[], 'líder lê só os itens do ministério que lidera');
select is(checkin.lidero('30000000-0000-0000-0000-000000000001'), true, 'lidero(Louvor A) é verdadeiro');
select is(checkin.lidero('30000000-0000-0000-0000-000000000002'), false, 'lidero(Recepção A) é falso');
select is((select array_agg(id order by id) from checkin.vinculos), array['20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000004','20000000-0000-0000-0000-000000000006']::uuid[], 'líder lê o próprio vínculo e os do ministério que lidera');
select is((select array_agg(id order by id) from checkin.registros_visiveis), array['70000000-0000-0000-0000-000000000001']::uuid[], 'líder lê só registros dos itens do seu ministério');
select is((select distancia_m from checkin.registros_visiveis where id = '70000000-0000-0000-0000-000000000001'), 2000, 'líder do ministério recebe a distância do registro fora_do_local');
select is(checkin.pode_ver_distancia('60000000-0000-0000-0000-000000000001'), true, 'pode_ver_distancia verdadeiro para item do ministério que lidera');
select is(checkin.pode_ver_distancia('60000000-0000-0000-0000-000000000002'), false, 'pode_ver_distancia falso para item de outro ministério');
select throws_ok($$select distancia_m from checkin.registros$$, '42501', null, 'ninguém lê a distância direto da tabela registros');
select ok((select count(*) from checkin.locais) = 1 and (select count(*) from checkin.eventos) = 1 and (select count(*) from checkin.ministerios) = 2, 'líder lê locais, eventos e ministérios da igreja');
select lives_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '2026-12-13 22:00+00', '2026-12-14 00:00+00')$$, 'líder cria item no ministério que lidera');
select throws_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', '2026-12-13 22:00+00', '2026-12-14 00:00+00')$$, '42501', null, 'líder não cria item em ministério que não lidera');
select throws_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', '2026-12-13 22:00+00', '2026-12-14 00:00+00')$$, '42501', null, 'líder não escala pessoa de fora do seu ministério');
select is_empty($$update checkin.itens_escala set fim = fim + interval '1 hour' where id = '60000000-0000-0000-0000-000000000002' returning id$$, 'líder não altera item de ministério que não lidera');
select is_empty($$delete from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000002' returning id$$, 'líder não apaga item de ministério que não lidera');
select throws_ok($$update checkin.itens_escala set ministerio_id = '30000000-0000-0000-0000-000000000002' where id = '60000000-0000-0000-0000-000000000001'$$, '42501', null, 'líder não move item para ministério que não lidera');
select throws_ok($$update checkin.itens_escala set entrada = 'presente' where id = '60000000-0000-0000-0000-000000000001'$$, '42501', null, 'líder não altera itens_escala.entrada');
select throws_ok($$insert into checkin.locais (igreja_id, nome, lat, lng) values ('a0000000-0000-0000-0000-000000000001', 'Salão', -26.0, -48.0)$$, '42501', null, 'líder não cria local');
select lives_ok($$insert into checkin.eventos (igreja_id, nome) values ('a0000000-0000-0000-0000-000000000001', 'Evento do líder')$$, 'líder cria evento na própria igreja');
select throws_ok($$insert into checkin.eventos (igreja_id, nome) values ('a0000000-0000-0000-0000-000000000002', 'Evento invasor')$$, '42501', null, 'líder não cria evento na igreja B');
select is_empty($$update checkin.eventos set nome = 'Renomeado' where id = '50000000-0000-0000-0000-000000000001' returning id$$, 'líder não altera evento');
select is_empty($$delete from checkin.eventos where id = '50000000-0000-0000-0000-000000000001' returning id$$, 'líder não apaga evento');
reset role;

-- regra da igreja A passa a mostrar a distância aproximada só ao admin
update checkin.regras_igreja set local_exato_para = '{admin}' where igreja_id = 'a0000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.lider@exemplo.com","role":"authenticated"}', true);
select is((select distancia_m from checkin.registros_visiveis where id = '70000000-0000-0000-0000-000000000001'), null, 'líder recebe distância nula quando lider não está em local_exato_para');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select is((select distancia_m from checkin.registros_visiveis where id = '70000000-0000-0000-0000-000000000001'), 2000, 'admin continua recebendo a distância quando admin está em local_exato_para');
reset role;
update checkin.regras_igreja set local_exato_para = '{lider}' where igreja_id = 'a0000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select is((select distancia_m from checkin.registros_visiveis where id = '70000000-0000-0000-0000-000000000001'), null, 'admin recebe distância nula quando admin não está em local_exato_para');
reset role;
update checkin.regras_igreja set local_exato_para = '{admin,lider}' where igreja_id = 'a0000000-0000-0000-0000-000000000001';

-- ---------- Consulta (Carla Dias) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","email":"carla.consulta@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.itens_escala), 3, 'consulta lê os itens da igreja (2 iniciais e 1 criado pelo líder)');
select is((select count(*)::int from checkin.vinculos), 6, 'consulta lê os vínculos da igreja');
select is((select count(*)::int from checkin.registros_visiveis), 2, 'consulta lê os registros da igreja');
select is((select distancia_m from checkin.registros_visiveis where id = '70000000-0000-0000-0000-000000000001'), null, 'consulta recebe distância nula no registro fora_do_local');
select is((select distancia_m from checkin.registros_visiveis where id = '70000000-0000-0000-0000-000000000002'), null, 'consulta não recebe distância de quem chegou (nenhuma é guardada)');
select is(checkin.pode_ver_distancia('60000000-0000-0000-0000-000000000001'), false, 'pode_ver_distancia falso para consulta');
select throws_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '2026-12-13 22:00+00', '2026-12-14 00:00+00')$$, '42501', null, 'consulta não cria item');
select is_empty($$update checkin.vinculos set nome = 'Outro' returning id$$, 'consulta não altera vínculos');
select is((select count(*)::int from checkin.log_acoes), 0, 'consulta não lê log_acoes');
reset role;

-- ---------- Admin (Ana Souza) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select is((select distancia_m from checkin.registros_visiveis where id = '70000000-0000-0000-0000-000000000001'), 2000, 'admin recebe a distância com a regra padrão');
select is((select count(*)::int from checkin.log_acoes), 1, 'admin lê log_acoes da igreja');
select lives_ok($$insert into checkin.locais (igreja_id, nome, lat, lng, raio_m) values ('a0000000-0000-0000-0000-000000000001', 'Salão', -26.0, -48.0, 80)$$, 'admin cria local');
insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim)
  values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', now() + interval '3 days', now() + interval '3 days 2 hours');
select lives_ok($$update checkin.itens_escala set fim = fim + interval '30 minutes' where inicio > now() + interval '2 days'$$, 'admin altera horário de item que ainda não começou');
select lives_ok($$update checkin.regras_igreja set tolerancia_min = 20 where igreja_id = 'a0000000-0000-0000-0000-000000000001'$$, 'admin altera regras');
select lives_ok($$update checkin.igrejas set nome = 'Igreja A Renovada' where id = 'a0000000-0000-0000-0000-000000000001'$$, 'admin altera nome da igreja');
select throws_ok($$update checkin.igrejas set ativa = false where id = 'a0000000-0000-0000-0000-000000000001'$$, '42501', null, 'admin não suspende a própria igreja');
select throws_ok($$update checkin.itens_escala set entrada = 'atrasado' where id = '60000000-0000-0000-0000-000000000002'$$, '42501', null, 'admin não altera itens_escala.entrada');
select throws_ok($$update checkin.itens_escala set saida = 'confirmada', aviso_saida_em = now() where id = '60000000-0000-0000-0000-000000000002'$$, '42501', null, 'admin não altera saida nem aviso_saida_em');
select throws_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada) values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'presente')$$, '42501', null, 'admin não cria item já com presença');
select throws_ok($$update checkin.vinculos set usuario_id = '10000000-0000-0000-0000-000000000001' where id = '20000000-0000-0000-0000-000000000005'$$, '42501', null, 'admin não liga usuario_id à mão');
select lives_ok($$update checkin.vinculos set email = 'diego.novo@exemplo.com' where id = '20000000-0000-0000-0000-000000000004'$$, 'admin troca o e-mail de um vínculo');
reset role;
select is((select usuario_id from checkin.vinculos where id = '20000000-0000-0000-0000-000000000004'), null, 'trocar o e-mail desfaz a ligação com o usuário antigo');
update checkin.vinculos set email = 'diego.vol@exemplo.com' where id = '20000000-0000-0000-0000-000000000004';
update checkin.vinculos set usuario_id = '10000000-0000-0000-0000-000000000004' where id = '20000000-0000-0000-0000-000000000004';

-- trava de colunas por gatilho (defesa extra, caso alguém conceda update amplo no futuro)
grant update on checkin.itens_escala to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select throws_ok($$update checkin.itens_escala set entrada = 'atrasado' where id = '60000000-0000-0000-0000-000000000002'$$, '42501', null, 'gatilho barra cliente alterando entrada mesmo com privilégio amplo');
reset role;
revoke update on checkin.itens_escala from authenticated;
grant update (evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) on checkin.itens_escala to authenticated;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select lives_ok($$update checkin.itens_escala set entrada = 'presente', aviso_entrada_em = now() where id = '60000000-0000-0000-0000-000000000001'$$, 'service_role altera entrada e aviso_entrada_em');
reset role;

-- ---------- Voluntário (Diego Rocha) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"diego.vol@exemplo.com","role":"authenticated"}', true);
select is((select array_agg(distinct vinculo_id) from checkin.itens_escala), array['20000000-0000-0000-0000-000000000004']::uuid[], 'voluntário lê só os próprios itens');
select is((select count(*)::int from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000002'), 0, 'voluntário não lê o item de outra voluntária');
select is((select array_agg(id) from checkin.vinculos), array['20000000-0000-0000-0000-000000000004']::uuid[], 'voluntário lê só o próprio vínculo');
select is((select array_agg(id) from checkin.registros_visiveis), array['70000000-0000-0000-0000-000000000001']::uuid[], 'voluntário lê só os próprios registros');
select is((select distancia_m from checkin.registros_visiveis where id = '70000000-0000-0000-0000-000000000001'), null, 'voluntário não recebe a distância do próprio registro fora_do_local');
select ok((select count(*) from checkin.locais) = 1 and (select count(*) from checkin.eventos) = 1, 'voluntário lê o local e o evento dos próprios itens');
select throws_ok($$update checkin.itens_escala set entrada = 'presente' where id = '60000000-0000-0000-0000-000000000001'$$, '42501', null, 'voluntário não forja presença no próprio item');
select is_empty($$update checkin.itens_escala set fim = fim + interval '1 hour' where id = '60000000-0000-0000-0000-000000000001' returning id$$, 'voluntário não altera horário do próprio item');
select is((select count(*)::int from checkin.inscricoes_push), 1, 'voluntário lê só a própria inscrição de aviso');
select lives_ok($$select checkin.salvar_inscricao('https://push.exemplo.com/diego-2', '{"p256dh":"x","auth":"y"}')$$, 'voluntário cria a própria inscrição pela função salvar_inscricao');
select throws_ok($$insert into checkin.inscricoes_push (usuario_id, endpoint, chaves) values ('10000000-0000-0000-0000-000000000005', 'https://push.exemplo.com/falsa', '{}')$$, '42501', null, 'voluntário não insere inscrição direto na tabela (nem em nome de outra pessoa)');
select lives_ok($$delete from checkin.inscricoes_push where endpoint = 'https://push.exemplo.com/diego-2'$$, 'voluntário apaga a própria inscrição');
select is_empty($$delete from checkin.inscricoes_push where endpoint = 'https://push.exemplo.com/hugo' returning id$$, 'voluntário não apaga inscrição de outra pessoa');
select lives_ok($$update checkin.aceites_termo set revogado_em = now() where usuario_id = '10000000-0000-0000-0000-000000000004'$$, 'voluntário revoga o próprio aceite');
select throws_ok($$update checkin.aceites_termo set versao = 'falsa'$$, '42501', null, 'voluntário não altera a versão aceita');
select lives_ok($$insert into checkin.aceites_termo (usuario_id, igreja_id, versao) values ('10000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', '2026-12-v2')$$, 'voluntário registra o próprio aceite');
select throws_ok($$insert into checkin.aceites_termo (usuario_id, igreja_id, versao) values ('10000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', '2026-12-v1')$$, '42501', null, 'voluntário não registra aceite em igreja onde não tem vínculo');
select throws_ok($$insert into checkin.aceites_termo (usuario_id, igreja_id, versao) values ('10000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', '2026-12-v1')$$, '42501', null, 'voluntário não registra aceite em nome de outra pessoa');
select is((select count(*)::int from checkin.aceites_termo), 2, 'voluntário lê só os próprios aceites');
reset role;

-- ---------- E-mail normalizado ----------
insert into checkin.vinculos (igreja_id, nome, email, perfil) values ('a0000000-0000-0000-0000-000000000002', 'Ana Souza', 'Ana.Souza@Gmail.com ', 'voluntario');
select is((select count(*)::int from checkin.vinculos where igreja_id = 'a0000000-0000-0000-0000-000000000002' and lower(trim(email)) = lower(trim('ana.souza@gmail.com'))), 1, 'vínculo com e-mail "Ana.Souza@Gmail.com " é encontrado por ana.souza@gmail.com');
select is((select email from checkin.vinculos where igreja_id = 'a0000000-0000-0000-0000-000000000002' and nome = 'Ana Souza'), 'ana.souza@gmail.com', 'e-mail é guardado em minúsculas e sem espaços');
select throws_ok($$insert into checkin.vinculos (igreja_id, nome, email, perfil) values ('a0000000-0000-0000-0000-000000000002', 'Ana S.', ' ANA.SOUZA@gmail.com', 'voluntario')$$, '23505', null, 'o mesmo e-mail com outra caixa não se repete na mesma igreja');
select lives_ok($$insert into checkin.vinculos (igreja_id, nome, email, perfil) values ('a0000000-0000-0000-0000-000000000001', 'Ana Souza', 'ana.souza@gmail.com', 'voluntario')$$, 'o mesmo e-mail pode ter vínculo em outra igreja');

select * from finish();
rollback;
