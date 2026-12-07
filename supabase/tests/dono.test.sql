-- Dono da plataforma: criar igreja, ativar e desativar, convidar administrador e números gerais.
-- O dono só vê contagens. Todos os nomes e e-mails são inventados.
-- Igreja A = a0...01 (com dados), Igreja B = a0...02.
begin;
select plan(97);

-- ===== Dados inventados (rodam como superusuário) =====
insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'ana.admin@exemplo.com'),       -- Ana Souza, admin A
  ('10000000-0000-0000-0000-000000000007', 'gabriela.admin@exemplo.com'),  -- Gabriela Pires, admin B
  ('10000000-0000-0000-0000-000000000009', 'dono@plataforma.com'),         -- Igor Teles, dono
  ('10000000-0000-0000-0000-000000000020', 'novo.admin@igrejaexemplo.com');-- administrador da igreja nova

insert into checkin.donos_plataforma (email) values ('dono@plataforma.com');

insert into checkin.igrejas (id, nome, cidade, fuso) values
  ('a0000000-0000-0000-0000-000000000001', 'Igreja A', 'Cidade A', 'America/Sao_Paulo'),
  ('a0000000-0000-0000-0000-000000000002', 'Igreja B', 'Cidade B', 'America/Manaus');
insert into checkin.regras_igreja (igreja_id) values
  ('a0000000-0000-0000-0000-000000000001'), ('a0000000-0000-0000-0000-000000000002');

insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Ana Souza',      'ana.admin@exemplo.com',      'admin',      true,  '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Bruno Lima',     'bruno.lider@exemplo.com',    'lider',      true,  null),
  ('20000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Diego Rocha',    'diego.vol@exemplo.com',      'voluntario', false, null),
  ('20000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000002', 'Gabriela Pires', 'gabriela.admin@exemplo.com', 'admin',      true,  '10000000-0000-0000-0000-000000000007'),
  ('20000000-0000-0000-0000-000000000008', 'a0000000-0000-0000-0000-000000000002', 'Hugo Alves',     'hugo.vol@exemplo.com',       'voluntario', false, null);

insert into checkin.ministerios (id, igreja_id, nome) values
  ('30000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Louvor A'),
  ('30000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 'Louvor B');
insert into checkin.locais (id, igreja_id, nome, lat, lng) values
  ('40000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Templo A', -26.2433, -48.6384),
  ('40000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'Templo B', -27.0000, -49.0000);
insert into checkin.eventos (id, igreja_id, nome) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Culto A'),
  ('50000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'Culto B');

-- A: um item de 5 dias atrás (conta), um de 40 dias atrás e um futuro (não contam).
-- B: um item de ontem (conta). Cada igreja soma só o que é seu.
insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) values
  ('60000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', now() - interval '5 days', now() - interval '5 days' + interval '2 hours'),
  ('60000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', now() - interval '40 days', now() - interval '40 days' + interval '2 hours'),
  ('60000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', now() + interval '2 days', now() + interval '2 days' + interval '2 hours'),
  ('60000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000002', now() - interval '1 day', now() - interval '1 day' + interval '2 hours');
insert into checkin.registros (igreja_id, item_id, tipo, situacao, em, distancia_m) values
  ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'entrada', 'fora_do_local', now() - interval '5 days' - interval '20 minutes', 2000),
  ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'entrada', 'fora_do_local', now() - interval '5 days' - interval '10 minutes', 800);
insert into checkin.registros (igreja_id, item_id, tipo, situacao, em) values
  ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'entrada', 'presente', now() - interval '5 days'),
  ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'saida', 'confirmada', now() - interval '5 days' + interval '2 hours'),
  ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000002', 'entrada', 'presente', now() - interval '40 days'),
  ('a0000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000004', 'entrada', 'presente', now() - interval '1 day');
-- ===== fim dos dados =====

-- ===== Privilégios =====
select is(has_function_privilege('anon', 'checkin.criar_igreja(text, text, text, text)', 'execute'), false, 'anon não executa criar_igreja');
select is(has_function_privilege('anon', 'checkin.definir_igreja_ativa(uuid, boolean)', 'execute'), false, 'anon não executa definir_igreja_ativa');
select is(has_function_privilege('anon', 'checkin.convidar_admin(uuid, text)', 'execute'), false, 'anon não executa convidar_admin');
select is(has_function_privilege('anon', 'checkin.numeros_gerais()', 'execute'), false, 'anon não executa numeros_gerais');
select is(has_function_privilege('public', 'checkin.criar_igreja(text, text, text, text)', 'execute'), false, 'PUBLIC não executa criar_igreja');
select is(has_function_privilege('public', 'checkin.numeros_gerais()', 'execute'), false, 'PUBLIC não executa numeros_gerais');

-- ===== anon recebe 42501 =====
set local role anon;
select throws_ok($$select checkin.criar_igreja('X', 'Y', 'America/Sao_Paulo', 'a@exemplo.com')$$, '42501', null, 'anon: criar_igreja recusada');
select throws_ok($$select checkin.definir_igreja_ativa('a0000000-0000-0000-0000-000000000001', false)$$, '42501', null, 'anon: definir_igreja_ativa recusada');
select throws_ok($$select checkin.convidar_admin('a0000000-0000-0000-0000-000000000001', 'a@exemplo.com')$$, '42501', null, 'anon: convidar_admin recusada');
select throws_ok($$select * from checkin.numeros_gerais()$$, '42501', null, 'anon: numeros_gerais recusada');
reset role;

-- ===== Administrador de igreja recebe 42501 =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select throws_ok($$select checkin.criar_igreja('X', 'Y', 'America/Sao_Paulo', 'a@exemplo.com')$$, '42501', null, 'admin: criar_igreja recusada');
select throws_ok($$select checkin.definir_igreja_ativa('a0000000-0000-0000-0000-000000000001', false)$$, '42501', null, 'admin: definir_igreja_ativa recusada, nem a própria igreja');
select throws_ok($$select checkin.convidar_admin('a0000000-0000-0000-0000-000000000001', 'a@exemplo.com')$$, '42501', null, 'admin: convidar_admin recusada, nem na própria igreja');
select throws_ok($$select * from checkin.numeros_gerais()$$, '42501', null, 'admin: numeros_gerais recusada');
reset role;
select is((select count(*)::int from checkin.igrejas), 2, 'as recusas não criaram igreja');

-- ===== Dono: leitura da lista de igrejas =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
select results_eq($$select nome from checkin.igrejas order by nome$$, $$values ('Igreja A'::text), ('Igreja B'::text)$$, 'o dono lê a lista de igrejas');

-- ===== Dono: números gerais com cenário conhecido =====
select results_eq(
  $$select igreja, cidade, ativa, pessoas, escalas_30d, checkins_30d from checkin.numeros_gerais() order by igreja$$,
  $$values ('Igreja A'::text, 'Cidade A'::text, true, 2, 1, 1),
           ('Igreja B'::text, 'Cidade B'::text, true, 1, 1, 1)$$,
  'numeros_gerais: pessoas ativas, itens e chegadas dos últimos 30 dias, por igreja (toques de longe não contam)');
select is(pg_get_function_result('checkin.numeros_gerais()'::regprocedure),
  'TABLE(igreja_id uuid, igreja text, cidade text, ativa boolean, pessoas integer, escalas_30d integer, checkins_30d integer)',
  'numeros_gerais devolve só estas colunas');
select is((select count(*)::int from unnest(array(select unnest(proargnames) from pg_proc where oid = 'checkin.numeros_gerais()'::regprocedure)) c
            where c ~* '(nome|mail|pessoa_|usuario|vinculo|lat|lng)' and c not in ('igreja', 'pessoas')), 0,
  'nenhuma coluna de numeros_gerais é de nome, e-mail ou local de pessoa');

-- ===== Dono: criar igreja =====
select set_config('t.nova', checkin.criar_igreja('  Igreja Exemplo Nova ', ' Cidade Nova ', 'America/Sao_Paulo', '  Novo.Admin@IgrejaExemplo.com ')::text, true);
select ok(current_setting('t.nova')::uuid is not null, 'criar_igreja devolve o id da igreja');
select results_eq($$select nome, cidade, fuso, ativa from checkin.igrejas where id = current_setting('t.nova')::uuid$$,
  $$values ('Igreja Exemplo Nova'::text, 'Cidade Nova'::text, 'America/Sao_Paulo'::text, true)$$, 'a igreja nova entra ativa, com nome, cidade e fuso aparados');
select is((select count(*)::int from checkin.igrejas), 3, 'o dono vê a igreja nova na lista');

-- números da igreja nova: zeros (pessoas = o administrador)
select results_eq($$select igreja, pessoas, escalas_30d, checkins_30d from checkin.numeros_gerais() where igreja_id = current_setting('t.nova')::uuid$$,
  $$values ('Igreja Exemplo Nova'::text, 1, 0, 0)$$, 'a igreja nova aparece em números com zeros');

-- o dono continua sem leitura de dados de pessoas
select is((select count(*)::int from checkin.vinculos), 0, 'dono lê 0 vínculos depois de criar a igreja');
select is((select count(*)::int from checkin.itens_escala), 0, 'dono lê 0 itens_escala depois de criar a igreja');
select is((select count(*)::int from checkin.registros_visiveis), 0, 'dono lê 0 registros_visiveis depois de criar a igreja');
select is((select count(*)::int from checkin.regras_igreja), 0, 'dono lê 0 regras depois de criar a igreja');
reset role;

-- o que a função gravou
select results_eq($$select aviso_min, abre_min, tolerancia_min, fecha_min, raio_padrao_m, guarda_meses, local_exato_para from checkin.regras_igreja where igreja_id = current_setting('t.nova')::uuid$$,
  $$values (10, 30, 15, 60, 100, 12, '{admin,lider}'::text[])$$, 'as regras padrão foram criadas');
select results_eq($$select email, nome, perfil::text, ativo, usuario_id from checkin.vinculos where igreja_id = current_setting('t.nova')::uuid$$,
  $$values ('novo.admin@igrejaexemplo.com'::text, 'novo.admin'::text, 'admin'::text, true, null::uuid)$$,
  'um vínculo de administrador com o e-mail normalizado e nome provisório');

-- ===== Recusas: nada é criado =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
select throws_ok($$select checkin.criar_igreja('Igreja Z', 'Cidade Z', 'Marte/Olimpo', 'z@exemplo.com')$$, '22023', 'Fuso horário inválido', 'fuso inválido é recusado com mensagem clara');
select throws_ok($$select checkin.criar_igreja('Igreja Z', 'Cidade Z', '', 'z@exemplo.com')$$, '22023', 'Fuso horário inválido', 'fuso vazio é recusado');
select throws_ok($$select checkin.criar_igreja('Igreja Z', 'Cidade Z', null, 'z@exemplo.com')$$, '22023', 'Fuso horário inválido', 'fuso nulo é recusado');
select throws_ok($$select checkin.criar_igreja('   ', 'Cidade Z', 'America/Sao_Paulo', 'z@exemplo.com')$$, '22023', 'Informe o nome da igreja', 'nome em branco é recusado');
select throws_ok($$select checkin.criar_igreja(null, 'Cidade Z', 'America/Sao_Paulo', 'z@exemplo.com')$$, '22023', 'Informe o nome da igreja', 'nome nulo é recusado');
select throws_ok($$select checkin.criar_igreja('Igreja Z', 'Cidade Z', 'America/Sao_Paulo', 'sem-arroba')$$, '22023', 'Informe um e-mail válido para o administrador', 'e-mail sem arroba é recusado');
select throws_ok($$select checkin.criar_igreja('Igreja Z', 'Cidade Z', 'America/Sao_Paulo', 'z@semponto')$$, '22023', 'Informe um e-mail válido para o administrador', 'e-mail sem domínio completo é recusado');
select throws_ok($$select checkin.criar_igreja('Igreja Z', 'Cidade Z', 'America/Sao_Paulo', 'dois espacos@exemplo.com')$$, '22023', 'Informe um e-mail válido para o administrador', 'e-mail com espaço no meio é recusado');
select throws_ok($$select checkin.criar_igreja('Igreja Z', 'Cidade Z', 'America/Sao_Paulo', null)$$, '22023', 'Informe um e-mail válido para o administrador', 'e-mail nulo é recusado');
select is((select count(*)::int from checkin.igrejas), 3, 'as recusas não criaram igreja');
reset role;
select is((select count(*)::int from checkin.vinculos), 6, 'as recusas não criaram vínculo (5 de antes mais o administrador da igreja nova)');
select is((select count(*)::int from checkin.regras_igreja), 3, 'as recusas não criaram regras');

-- ===== O administrador criado entra como administrador da igreja nova =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000020","email":"novo.admin@igrejaexemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vincular_pessoa() where perfil = 'admin' and igreja_id = current_setting('t.nova')::uuid), 1, 'o e-mail digitado pelo dono liga ao entrar e vira administrador da igreja nova');
select is(checkin.meu_perfil(current_setting('t.nova')::uuid)::text, 'admin', 'meu_perfil da igreja nova é administrador');
select is((select count(*)::int from checkin.vinculos where igreja_id = 'a0000000-0000-0000-0000-000000000001'), 0, 'o novo administrador não lê vínculos de outra igreja');
select lives_ok($$insert into checkin.ministerios (igreja_id, nome) values (current_setting('t.nova')::uuid, 'Louvor')$$, 'o novo administrador já configura a própria igreja');
reset role;

-- ===== Convidar administrador =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
select lives_ok($$select checkin.convidar_admin(current_setting('t.nova')::uuid, ' Segundo.Admin@IgrejaExemplo.com ')$$, 'o dono convida outro administrador');
-- e-mail que já é de outra igreja: mesma resposta, sem revelar nada
select lives_ok($$select checkin.convidar_admin(current_setting('t.nova')::uuid, 'ana.admin@exemplo.com')$$, 'e-mail de outra igreja é aceito sem aviso nem erro');
select is((select count(*)::int from (select checkin.convidar_admin(current_setting('t.nova')::uuid, 'terceiro.admin@igrejaexemplo.com')) x), 1,
  'convidar_admin devolve uma linha vazia (void), igual com e-mail novo ou conhecido');
select is(pg_get_function_result('checkin.convidar_admin(uuid, text)'::regprocedure), 'void', 'convidar_admin não devolve dados');
select lives_ok($$select checkin.convidar_admin('a0000000-0000-0000-0000-000000000002', 'hugo.vol@exemplo.com')$$, 'convidar quem já é da igreja (inativo) também não dá erro');
select throws_ok($$select checkin.convidar_admin(current_setting('t.nova')::uuid, 'sem-arroba')$$, '22023', 'Informe um e-mail válido para o administrador', 'convidar_admin recusa e-mail malformado');
select throws_ok($$select checkin.convidar_admin('a0000000-0000-0000-0000-0000000000ff', 'x@exemplo.com')$$, '22023', 'Igreja não encontrada', 'convidar_admin recusa igreja que não existe');
reset role;
select is((select count(*)::int from checkin.vinculos where igreja_id = current_setting('t.nova')::uuid and perfil = 'admin' and ativo), 4, 'a igreja nova tem quatro administradores ativos (o primeiro e os três convidados)');
select is((select count(*)::int from checkin.vinculos where lower(email) = 'ana.admin@exemplo.com'), 2, 'o mesmo e-mail pode ser administrador em duas igrejas');
select results_eq($$select perfil::text, ativo from checkin.vinculos where id = '20000000-0000-0000-0000-000000000008'$$, $$values ('admin'::text, true)$$, 'quem já era da igreja passa a administrador ativo, sem duplicar');
select is((select count(*)::int from checkin.vinculos where igreja_id = 'a0000000-0000-0000-0000-000000000002'), 2, 'sem vínculo duplicado na igreja B');

-- ===== Desativar e reativar =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
select lives_ok($$select checkin.definir_igreja_ativa(current_setting('t.nova')::uuid, false)$$, 'o dono desativa a igreja');
select is((select ativa from checkin.igrejas where id = current_setting('t.nova')::uuid), false, 'a igreja aparece como inativa');
select results_eq($$select ativa from checkin.numeros_gerais() where igreja_id = current_setting('t.nova')::uuid$$, $$values (false)$$, 'números mostra a igreja inativa');
select throws_ok($$select checkin.definir_igreja_ativa(current_setting('t.nova')::uuid, null)$$, '22023', null, 'situação nula é recusada');
select throws_ok($$select checkin.definir_igreja_ativa('a0000000-0000-0000-0000-0000000000ff', false)$$, '22023', 'Igreja não encontrada', 'igreja que não existe é recusada');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000020","email":"novo.admin@igrejaexemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vinculos where igreja_id = current_setting('t.nova')::uuid), 0, 'igreja desativada: o administrador lê 0 vínculos');
select is((select count(*)::int from checkin.igrejas), 0, 'igreja desativada: o administrador não lê nem a igreja');
select is((select count(*)::int from checkin.ministerios), 0, 'igreja desativada: o administrador lê 0 ministérios');
select is((select count(*)::int from checkin.vincular_pessoa()), 0, 'igreja desativada: o login não devolve vínculo');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
select lives_ok($$select checkin.definir_igreja_ativa(current_setting('t.nova')::uuid, true)$$, 'o dono reativa a igreja');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000020","email":"novo.admin@igrejaexemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vincular_pessoa() where igreja_id = current_setting('t.nova')::uuid), 1, 'igreja reativada: o login devolve o vínculo de novo');
select is((select count(*)::int from checkin.ministerios), 1, 'igreja reativada: o administrador volta a ler os dados da igreja');
select is((select count(*)::int from checkin.vinculos where igreja_id = current_setting('t.nova')::uuid), 4, 'igreja reativada: o administrador lê os 4 vínculos');
reset role;

-- ===== O dono continua sem caminho de leitura depois de tudo =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vinculos), 0, 'dono lê 0 vínculos no fim');
select is((select count(*)::int from checkin.itens_escala), 0, 'dono lê 0 itens_escala no fim');
select is((select count(*)::int from checkin.registros_visiveis), 0, 'dono lê 0 registros_visiveis no fim');
select is((select count(*)::int from checkin.ministerios), 0, 'dono lê 0 ministérios no fim');
select is_empty($$select usuario_id from checkin.vinculos$$, 'dono não lê usuario_id nem por coluna');
select throws_ok($$update checkin.igrejas set ativa = false where id = 'a0000000-0000-0000-0000-000000000001'$$, '42501', null, 'ativa só muda pela função: nem o dono altera a coluna direto');
reset role;

-- ===== O dono não vira administrador de igreja =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
select throws_ok($$select checkin.convidar_admin('a0000000-0000-0000-0000-000000000001', 'dono@plataforma.com')$$, '42501', 'O dono da plataforma não pode ser administrador de uma igreja', 'convidar_admin recusa o e-mail do próprio dono');
select throws_ok($$select checkin.convidar_admin('a0000000-0000-0000-0000-000000000001', '  Dono@Plataforma.COM ')$$, '42501', 'O dono da plataforma não pode ser administrador de uma igreja', 'convidar_admin recusa o e-mail do dono com caixa e espaços');
select throws_ok($$select checkin.criar_igreja('Igreja Dono', 'Cidade', 'America/Sao_Paulo', 'DONO@plataforma.com')$$, '42501', 'O dono da plataforma não pode ser administrador de uma igreja', 'criar_igreja recusa o e-mail do próprio dono');
select is((select count(*)::int from checkin.igrejas where nome = 'Igreja Dono'), 0, 'a recusa não criou igreja');
reset role;
select is((select count(*)::int from checkin.vinculos where lower(trim(email)) = 'dono@plataforma.com'), 0, 'a recusa não criou vínculo para o dono');
select is((select count(*)::int from checkin.log_acoes where alvo ilike '%dono@plataforma.com%'), 0, 'a recusa não gravou registro');

-- segunda cerca: o cadastro de Pessoas recusa o e-mail do dono (0013)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select throws_ok($$insert into checkin.vinculos (igreja_id, nome, email, perfil, ativo) values ('a0000000-0000-0000-0000-000000000001', 'Igor Teles', 'dono@plataforma.com', 'admin', true)$$, '22023', 'Este e-mail é do dono da plataforma e não pode ser cadastrado em uma igreja', 'o administrador da igreja A não consegue cadastrar o e-mail do dono em Pessoas');
reset role;
-- terceira cerca: um vínculo antigo, gravado antes da recusa existir, continua sem dar acesso ao dono
alter table checkin.vinculos disable trigger vinculos_recusar_email_do_dono;
insert into checkin.vinculos (igreja_id, nome, email, perfil, ativo) values ('a0000000-0000-0000-0000-000000000001', 'Igor Teles', 'dono@plataforma.com', 'admin', true);
alter table checkin.vinculos enable trigger vinculos_recusar_email_do_dono;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vincular_pessoa()), 0, 'vincular_pessoa não devolve vínculo ao dono');
select is((select count(*)::int from checkin.vinculos), 0, 'dono lê 0 vínculos mesmo com o e-mail cadastrado');
select is((select count(*)::int from checkin.itens_escala), 0, 'dono lê 0 itens_escala mesmo com o e-mail cadastrado');
select is((select count(*)::int from checkin.registros_visiveis), 0, 'dono lê 0 registros_visiveis mesmo com o e-mail cadastrado');
select is(checkin.meu_perfil('a0000000-0000-0000-0000-000000000001')::text, null, 'dono não tem perfil na igreja A');
reset role;
select is((select usuario_id from checkin.vinculos where lower(email) = 'dono@plataforma.com'), null, 'o vínculo com o e-mail do dono ficou sem usuário');
-- quem não é dono continua sendo ligado normalmente (mesma função)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000007","email":"gabriela.admin@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vincular_pessoa()), 1, 'vincular_pessoa segue devolvendo o vínculo de quem não é dono');
reset role;

-- ===== Convites ficam no Registro da igreja =====
select is((select count(*)::int from checkin.log_acoes where igreja_id = current_setting('t.nova')::uuid and acao = 'Igreja criada pelo dono da plataforma' and alvo = 'novo.admin@igrejaexemplo.com'), 1, 'criar_igreja registrou a criação com o e-mail do administrador');
select is((select count(*)::int from checkin.log_acoes where igreja_id = current_setting('t.nova')::uuid and acao = 'Administrador adicionado pelo dono da plataforma'), 3, 'os três convites da igreja nova ficaram registrados');
select is((select count(*)::int from checkin.log_acoes where igreja_id = 'a0000000-0000-0000-0000-000000000002'), 1, 'o convite à igreja B (e-mail já cadastrado) também foi registrado, uma linha');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
select lives_ok($$select checkin.convidar_admin('a0000000-0000-0000-0000-000000000002', 'quarto.admin@igrejaexemplo.com')$$, 'novo convite à igreja B');
select is((select count(*)::int from checkin.log_acoes), 0, 'o dono não lê o Registro de nenhuma igreja');
reset role;
select results_eq($$select acao, alvo, usuario_id from checkin.log_acoes where igreja_id = 'a0000000-0000-0000-0000-000000000002' and alvo = 'quarto.admin@igrejaexemplo.com'$$,
  $$values ('Administrador adicionado pelo dono da plataforma'::text, 'quarto.admin@igrejaexemplo.com'::text, '10000000-0000-0000-0000-000000000009'::uuid)$$,
  'um convite grava exatamente uma linha, com o e-mail e o dono como autor');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000007","email":"gabriela.admin@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.log_acoes where alvo = 'quarto.admin@igrejaexemplo.com'), 1, 'o administrador da igreja B lê o registro do convite');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.log_acoes where alvo = 'quarto.admin@igrejaexemplo.com'), 0, 'o administrador de outra igreja não lê o registro');
reset role;

select * from finish();
rollback;
