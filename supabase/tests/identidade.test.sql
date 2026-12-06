-- Identidade: vale o e-mail da identidade Google (auth.identities), nunca o e-mail do token.
-- O stub cria uma identidade Google para cada usuário novo; aqui trocamos onde o cenário pede.
begin;
select plan(21);

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'ana.admin@exemplo.com'),
  ('10000000-0000-0000-0000-000000000002', 'bruno.vol@exemplo.com'),   -- conta de e-mail e senha
  ('10000000-0000-0000-0000-000000000003', 'outro.nome@exemplo.com'),  -- Google do Bruno, token com outro e-mail
  ('10000000-0000-0000-0000-000000000004', 'zeca@exemplo.com'),        -- Google do Zeca, token com o e-mail da Carla
  ('10000000-0000-0000-0000-000000000005', 'dono@plataforma.com'),     -- só e-mail e senha com o e-mail do dono
  ('10000000-0000-0000-0000-000000000006', 'dono@plataforma.com'),     -- Google do dono
  ('10000000-0000-0000-0000-000000000007', 'dono@plataforma.com');     -- sem nenhuma identidade

-- ajustes das identidades
delete from auth.identities where user_id in ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000007');
insert into auth.identities (user_id, provider, identity_data) values
  ('10000000-0000-0000-0000-000000000001', 'google', '{"email":" Ana.Admin@Exemplo.COM "}'),
  ('10000000-0000-0000-0000-000000000002', 'email',  '{"email":"bruno.vol@exemplo.com"}'),
  ('10000000-0000-0000-0000-000000000003', 'google', '{"email":"bruno.vol@exemplo.com"}'),
  ('10000000-0000-0000-0000-000000000005', 'email',  '{"email":"dono@plataforma.com"}');

insert into checkin.donos_plataforma (email) values ('dono@plataforma.com');
insert into checkin.igrejas (id, nome) values ('a0000000-0000-0000-0000-000000000001', 'Igreja A');
insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo) values
  ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Ana Souza',  'ana.admin@exemplo.com', 'admin',      true),
  ('20000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Bruno Lima', 'bruno.vol@exemplo.com',  'voluntario', true),
  ('20000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'Carla Dias', 'carla@exemplo.com',      'voluntario', true);

select is(has_function_privilege('anon', 'checkin.email_google()', 'execute'), false, 'anon não executa email_google');
select is(has_function_privilege('public', 'checkin.email_google()', 'execute'), false, 'PUBLIC não executa email_google');

-- ===== Identidade Google com o e-mail do vínculo: é ligada (e o e-mail do token só confere) =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select is(checkin.email_google(), 'ana.admin@exemplo.com', 'email_google devolve o e-mail da identidade, em minúsculas e sem espaços');
select is((select count(*)::int from checkin.vincular_pessoa() where perfil = 'admin'), 1, 'identidade Google com o e-mail do vínculo: ligada');
select is((select count(*)::int from checkin.vinculos), 3, 'e lê os vínculos da igreja como administradora');
reset role;

-- ===== Conta de e-mail e senha com o mesmo e-mail no token: nada =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.vol@exemplo.com","role":"authenticated"}', true);
select is(checkin.email_google(), null, 'sem identidade Google, email_google é nulo');
select is((select count(*)::int from checkin.vincular_pessoa()), 0, 'e-mail e senha com o e-mail do vínculo: nada ligado nem devolvido');
select is((select count(*)::int from checkin.vinculos), 0, 'e lê 0 vínculos');
select is((select count(*)::int from checkin.igrejas), 0, 'e lê 0 igrejas');
reset role;
select is((select usuario_id from checkin.vinculos where id = '20000000-0000-0000-0000-000000000002'), null, 'o vínculo continua sem usuário');

-- ===== Identidade Google X com token dizendo Y: vale X =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","email":"outro.nome@exemplo.com","role":"authenticated"}', true);
select is(checkin.email_google(), 'bruno.vol@exemplo.com', 'email_google ignora o e-mail do token');
select is((select count(*)::int from checkin.vincular_pessoa() where nome = 'Bruno Lima'), 1, 'Google X, token Y: é tratado como X e ligado ao vínculo de X');
reset role;

-- ===== Token com o e-mail de outro vínculo, Google diferente: nada =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"carla@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vincular_pessoa()), 0, 'token com o e-mail da Carla, Google do Zeca: não liga o vínculo da Carla');
reset role;
select is((select usuario_id from checkin.vinculos where id = '20000000-0000-0000-0000-000000000003'), null, 'o vínculo da Carla continua livre');

-- ===== Dono =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000005","email":"dono@plataforma.com","role":"authenticated"}', true);
select is(checkin.sou_dono(), false, 'identidade só de e-mail e senha com o e-mail do dono não é dono');
select is((select count(*)::int from checkin.igrejas), 0, 'e não lê a lista de igrejas');
select throws_ok($$select * from checkin.numeros_gerais()$$, '42501', null, 'e não chama funções do dono');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000007","email":"dono@plataforma.com","role":"authenticated"}', true);
select is(checkin.sou_dono(), false, 'token com o e-mail do dono e nenhuma identidade não é dono');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000006","email":"dono@plataforma.com","role":"authenticated"}', true);
select is(checkin.sou_dono(), true, 'identidade Google com o e-mail do dono é dono');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000006","email":"qualquer@exemplo.com","role":"authenticated"}', true);
select is(checkin.sou_dono(), true, 'o dono continua dono com outro e-mail no token (vale o Google)');
select is((select count(*)::int from checkin.igrejas), 1, 'e lê a lista de igrejas');
reset role;

select * from finish();
rollback;
