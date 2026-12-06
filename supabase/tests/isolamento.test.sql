-- Isolamento entre igrejas, dono da plataforma, usuário sem vínculo e gravação em registros.
-- Igreja A = a0...01, Igreja B = a0...02. Todos os nomes são inventados.
begin;
select plan(102);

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

-- ---------- Admin da igreja A (Ana Souza) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);

select is((select count(*)::int from checkin.vinculos where igreja_id = 'a0000000-0000-0000-0000-000000000001'), 6, 'admin A lê os 6 vínculos da igreja A (controle positivo)');
select is((select count(*)::int from checkin.vinculos where igreja_id = 'a0000000-0000-0000-0000-000000000002'), 0, 'admin A lê 0 vínculos da igreja B');
select is((select count(*)::int from checkin.itens_escala where igreja_id = 'a0000000-0000-0000-0000-000000000002'), 0, 'admin A lê 0 itens_escala da igreja B');
select is((select count(*)::int from checkin.registros where igreja_id = 'a0000000-0000-0000-0000-000000000002'), 0, 'admin A lê 0 registros da igreja B');
select is((select count(*)::int from checkin.registros_visiveis where igreja_id = 'a0000000-0000-0000-0000-000000000002'), 0, 'admin A lê 0 linhas da igreja B em registros_visiveis');
select is((select count(*)::int from checkin.locais where igreja_id = 'a0000000-0000-0000-0000-000000000002'), 0, 'admin A lê 0 locais da igreja B');
select is((select count(*)::int from checkin.ministerios where igreja_id = 'a0000000-0000-0000-0000-000000000002'), 0, 'admin A lê 0 ministérios da igreja B');
select is((select count(*)::int from checkin.eventos where igreja_id = 'a0000000-0000-0000-0000-000000000002'), 0, 'admin A lê 0 eventos da igreja B');
select is((select count(*)::int from checkin.vinculo_ministerios where igreja_id = 'a0000000-0000-0000-0000-000000000002'), 0, 'admin A lê 0 vinculo_ministerios da igreja B');
select is((select count(*)::int from checkin.regras_igreja where igreja_id = 'a0000000-0000-0000-0000-000000000002'), 0, 'admin A lê 0 regras da igreja B');
select is((select count(*)::int from checkin.log_acoes where igreja_id = 'a0000000-0000-0000-0000-000000000002'), 0, 'admin A lê 0 log_acoes da igreja B');
select is((select count(*)::int from checkin.igrejas), 1, 'admin A vê só a própria igreja');
select is((select count(*)::int from checkin.aceites_termo), 0, 'admin A não lê aceites de termo de outras pessoas');
select is((select count(*)::int from checkin.inscricoes_push), 0, 'admin A não lê inscrições de aviso de outras pessoas');
select is_empty($$update checkin.locais set nome = 'invadido' where id = '40000000-0000-0000-0000-000000000002' returning id$$, 'admin A não altera local da igreja B');
select is_empty($$delete from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000003' returning id$$, 'admin A não apaga item da igreja B');
select throws_ok($$insert into checkin.vinculos (igreja_id, nome, email, perfil) values ('a0000000-0000-0000-0000-000000000002', 'Intrusa', 'intrusa@exemplo.com', 'admin')$$, '42501', null, 'admin A não cria vínculo na igreja B');
select throws_ok($$update checkin.vinculos set igreja_id = 'a0000000-0000-0000-0000-000000000002' where id = '20000000-0000-0000-0000-000000000005'$$, '42501', null, 'admin A não move vínculo para a igreja B');
select throws_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000001', '2026-12-13 22:00+00', '2026-12-14 00:00+00')$$, '23503', null, 'admin A não escala pessoa da igreja B num item da igreja A');
select is(checkin.meu_perfil('a0000000-0000-0000-0000-000000000002'), null, 'meu_perfil(B) é nulo para admin A');
select is(checkin.pode_ver_distancia('60000000-0000-0000-0000-000000000003'), false, 'pode_ver_distancia de item da igreja B é falso para admin A');
select is(checkin.distancia_visivel('70000000-0000-0000-0000-000000000003'), null, 'distancia_visivel de registro da igreja B é nulo para admin A');
select is(checkin.sou_dono(), false, 'admin A não é dono da plataforma');
reset role;

-- ---------- Admin da igreja B (Gabriela Pires), simetria ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000007","email":"gabriela.admin@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vinculos where igreja_id = 'a0000000-0000-0000-0000-000000000001'), 0, 'admin B lê 0 vínculos da igreja A');
select is((select count(*)::int from checkin.registros_visiveis), 1, 'admin B vê só o registro da igreja B em registros_visiveis');
reset role;

-- ---------- Dono da plataforma (e-mail no token com caixa e espaços diferentes) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":" Dono@Plataforma.com ","role":"authenticated"}', true);
select is(checkin.sou_dono(), true, 'sou_dono() reconhece o dono pelo e-mail, sem diferenciar caixa e espaços');
select is((select count(*)::int from checkin.igrejas), 2, 'dono lê as igrejas');
select is((select count(*)::int from checkin.vinculos), 0, 'dono lê 0 vínculos');
select is((select count(*)::int from checkin.itens_escala), 0, 'dono lê 0 itens_escala');
select is((select count(*)::int from checkin.registros), 0, 'dono lê 0 registros');
select is((select count(*)::int from checkin.registros_visiveis), 0, 'dono lê 0 registros_visiveis');
select is((select count(*)::int from checkin.locais), 0, 'dono lê 0 locais');
select is((select count(*)::int from checkin.ministerios), 0, 'dono lê 0 ministérios');
select is((select count(*)::int from checkin.eventos), 0, 'dono lê 0 eventos');
select is((select count(*)::int from checkin.inscricoes_push), 0, 'dono lê 0 inscricoes_push');
select is((select count(*)::int from checkin.aceites_termo), 0, 'dono lê 0 aceites_termo');
select throws_ok($$select * from checkin.donos_plataforma$$, '42501', null, 'cliente não lê a tabela donos_plataforma');
reset role;

-- ---------- Autenticado sem vínculo (João Prado) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000010","email":"joao.semvinculo@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.igrejas), 0, 'sem vínculo: 0 igrejas');
select is((select count(*)::int from checkin.vinculos), 0, 'sem vínculo: 0 vínculos');
select is((select count(*)::int from checkin.ministerios), 0, 'sem vínculo: 0 ministérios');
select is((select count(*)::int from checkin.vinculo_ministerios), 0, 'sem vínculo: 0 vinculo_ministerios');
select is((select count(*)::int from checkin.locais), 0, 'sem vínculo: 0 locais');
select is((select count(*)::int from checkin.regras_igreja), 0, 'sem vínculo: 0 regras_igreja');
select is((select count(*)::int from checkin.eventos), 0, 'sem vínculo: 0 eventos');
select is((select count(*)::int from checkin.itens_escala), 0, 'sem vínculo: 0 itens_escala');
select is((select count(*)::int from checkin.registros), 0, 'sem vínculo: 0 registros');
select is((select count(*)::int from checkin.registros_visiveis), 0, 'sem vínculo: 0 registros_visiveis');
select is((select count(*)::int from checkin.inscricoes_push), 0, 'sem vínculo: 0 inscricoes_push');
select is((select count(*)::int from checkin.aceites_termo), 0, 'sem vínculo: 0 aceites_termo');
select is((select count(*)::int from checkin.log_acoes), 0, 'sem vínculo: 0 log_acoes');
select is(checkin.sou_dono(), false, 'sem vínculo: sou_dono() é falso');
select throws_ok($$insert into checkin.aceites_termo (usuario_id, igreja_id, versao) values ('10000000-0000-0000-0000-000000000010', 'a0000000-0000-0000-0000-000000000001', '2026-12-v1')$$, '42501', null, 'sem vínculo não registra aceite de termo numa igreja');
reset role;

-- ---------- Vínculo inativo (Fábio Nunes, admin desativado) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000006","email":"fabio.inativo@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.igrejas), 0, 'inativo: 0 igrejas');
select is((select count(*)::int from checkin.vinculos), 0, 'inativo: 0 vínculos, nem o próprio');
select is((select count(*)::int from checkin.itens_escala), 0, 'inativo: 0 itens_escala');
select is((select count(*)::int from checkin.registros_visiveis), 0, 'inativo: 0 registros_visiveis');
select is((select count(*)::int from checkin.locais), 0, 'inativo: 0 locais');
select is(checkin.meu_perfil('a0000000-0000-0000-0000-000000000001'), null, 'inativo: meu_perfil é nulo');
select is(checkin.lidero('30000000-0000-0000-0000-000000000001'), false, 'inativo: lidero é falso');
select is_empty($$update checkin.vinculos set perfil = 'admin' returning id$$, 'inativo não altera vínculos');
reset role;

-- ---------- Igreja A desativada: ninguém dela acessa nada ----------
update checkin.igrejas set ativa = false where id = 'a0000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vinculos), 0, 'igreja inativa: admin lê 0 vínculos');
select is((select count(*)::int from checkin.itens_escala), 0, 'igreja inativa: admin lê 0 itens_escala');
select is((select count(*)::int from checkin.registros_visiveis), 0, 'igreja inativa: admin lê 0 registros_visiveis');
select is((select count(*)::int from checkin.locais), 0, 'igreja inativa: admin lê 0 locais');
select is((select count(*)::int from checkin.regras_igreja), 0, 'igreja inativa: admin lê 0 regras_igreja');
select throws_ok($$insert into checkin.locais (igreja_id, nome, lat, lng) values ('a0000000-0000-0000-0000-000000000001', 'Salão', -26.0, -48.0)$$, '42501', null, 'igreja inativa: admin não cria local');
select is_empty($$update checkin.vinculos set nome = 'X' returning id$$, 'igreja inativa: admin não altera vínculos');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.lider@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vinculos), 0, 'igreja inativa: líder lê 0 vínculos');
select is((select count(*)::int from checkin.itens_escala), 0, 'igreja inativa: líder lê 0 itens_escala');
select is((select count(*)::int from checkin.registros_visiveis), 0, 'igreja inativa: líder lê 0 registros_visiveis');
select is((select count(*)::int from checkin.locais), 0, 'igreja inativa: líder lê 0 locais');
select is((select count(*)::int from checkin.regras_igreja), 0, 'igreja inativa: líder lê 0 regras_igreja');
select throws_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '2026-12-13 22:00+00', '2026-12-14 00:00+00')$$, '42501', null, 'igreja inativa: líder não cria item');
select throws_ok($$insert into checkin.eventos (igreja_id, nome) values ('a0000000-0000-0000-0000-000000000001', 'Evento')$$, '42501', null, 'igreja inativa: líder não cria evento');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","email":"carla.consulta@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vinculos), 0, 'igreja inativa: consulta lê 0 vínculos');
select is((select count(*)::int from checkin.itens_escala), 0, 'igreja inativa: consulta lê 0 itens_escala');
select is((select count(*)::int from checkin.registros_visiveis), 0, 'igreja inativa: consulta lê 0 registros_visiveis');
select is((select count(*)::int from checkin.locais), 0, 'igreja inativa: consulta lê 0 locais');
select is((select count(*)::int from checkin.regras_igreja), 0, 'igreja inativa: consulta lê 0 regras_igreja');
select is_empty($$update checkin.itens_escala set fim = fim + interval '1 hour' returning id$$, 'igreja inativa: consulta não altera itens');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"diego.vol@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vinculos), 0, 'igreja inativa: voluntário lê 0 vínculos');
select is((select count(*)::int from checkin.itens_escala), 0, 'igreja inativa: voluntário lê 0 itens_escala');
select is((select count(*)::int from checkin.registros_visiveis), 0, 'igreja inativa: voluntário lê 0 registros_visiveis');
select is((select count(*)::int from checkin.locais), 0, 'igreja inativa: voluntário lê 0 locais');
select is((select count(*)::int from checkin.regras_igreja), 0, 'igreja inativa: voluntário lê 0 regras_igreja');
select throws_ok($$insert into checkin.aceites_termo (usuario_id, igreja_id, versao) values ('10000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', '2026-12-v2')$$, '42501', null, 'igreja inativa: voluntário não registra aceite');
reset role;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
set local role authenticated;
select is((select ativa from checkin.igrejas where id = 'a0000000-0000-0000-0000-000000000001'), false, 'dono ainda lê a igreja inativa');
reset role;
update checkin.igrejas set ativa = true where id = 'a0000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select ok((select count(*) from checkin.itens_escala) > 0 and (select count(*) from checkin.vinculos) > 0, 'igreja reativada: admin volta a ler');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.lider@exemplo.com","role":"authenticated"}', true);
select ok((select count(*) from checkin.itens_escala) > 0 and (select count(*) from checkin.vinculos) > 0, 'igreja reativada: líder volta a ler');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","email":"carla.consulta@exemplo.com","role":"authenticated"}', true);
select ok((select count(*) from checkin.itens_escala) > 0 and (select count(*) from checkin.vinculos) > 0, 'igreja reativada: consulta volta a ler');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"diego.vol@exemplo.com","role":"authenticated"}', true);
select ok((select count(*) from checkin.itens_escala) > 0 and (select count(*) from checkin.vinculos) > 0, 'igreja reativada: voluntário volta a ler');
reset role;

-- ---------- anon não entra no schema ----------
set local role anon;
select throws_ok($$select count(*) from checkin.igrejas$$, '42501', null, 'anon não acessa o schema checkin');
reset role;

-- ---------- insert direto em registros falha para todos ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select throws_ok($$insert into checkin.registros (igreja_id, item_id, tipo, situacao, distancia_m) values ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'entrada', 'presente', 5)$$, '42501', null, 'admin não insere em registros');
select throws_ok($$update checkin.registros set situacao = 'presente'$$, '42501', null, 'admin não altera registros');
select throws_ok($$delete from checkin.registros$$, '42501', null, 'admin não apaga registros');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.lider@exemplo.com","role":"authenticated"}', true);
select throws_ok($$insert into checkin.registros (igreja_id, item_id, tipo, situacao, distancia_m) values ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'entrada', 'presente', 5)$$, '42501', null, 'líder não insere em registros');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","email":"carla.consulta@exemplo.com","role":"authenticated"}', true);
select throws_ok($$insert into checkin.registros (igreja_id, item_id, tipo, situacao, distancia_m) values ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'entrada', 'presente', 5)$$, '42501', null, 'consulta não insere em registros');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"diego.vol@exemplo.com","role":"authenticated"}', true);
select throws_ok($$insert into checkin.registros (igreja_id, item_id, tipo, situacao, distancia_m) values ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'entrada', 'presente', 5)$$, '42501', null, 'voluntário não insere em registros, nem no próprio item');
select throws_ok($$update checkin.registros set situacao = 'presente' where item_id = '60000000-0000-0000-0000-000000000001'$$, '42501', null, 'voluntário não altera o próprio registro');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
select throws_ok($$insert into checkin.registros (igreja_id, item_id, tipo, situacao, distancia_m) values ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'entrada', 'presente', 5)$$, '42501', null, 'dono não insere em registros');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000010","email":"joao.semvinculo@exemplo.com","role":"authenticated"}', true);
select throws_ok($$insert into checkin.registros (igreja_id, item_id, tipo, situacao, distancia_m) values ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'entrada', 'presente', 5)$$, '42501', null, 'sem vínculo não insere em registros');
reset role;
set local role anon;
select throws_ok($$insert into checkin.registros (igreja_id, item_id, tipo, situacao, distancia_m) values ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'entrada', 'presente', 5)$$, '42501', null, 'anon não insere em registros');
reset role;

select * from finish();
rollback;
