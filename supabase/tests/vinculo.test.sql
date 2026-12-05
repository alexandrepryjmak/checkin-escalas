-- vincular_pessoa: liga o usuário autenticado aos vínculos ativos de igrejas ativas pelo e-mail.
-- Todos os nomes são inventados.
begin;
select plan(19);

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'Ana.Souza@Exemplo.com'),
  ('10000000-0000-0000-0000-000000000002', 'bruno.lima@exemplo.com'),
  ('10000000-0000-0000-0000-000000000003', 'carla.dias@exemplo.com'),
  ('10000000-0000-0000-0000-000000000004', 'diego.rocha@exemplo.com'),
  ('10000000-0000-0000-0000-000000000005', 'elisa.melo@exemplo.com'),
  ('10000000-0000-0000-0000-000000000006', 'nao.cadastrado@exemplo.com'),
  ('10000000-0000-0000-0000-000000000007', 'fabio.nunes@exemplo.com');

insert into checkin.igrejas (id, nome, ativa) values
  ('a0000000-0000-0000-0000-000000000001', 'Igreja A', true),
  ('a0000000-0000-0000-0000-000000000002', 'Igreja B', true),
  ('a0000000-0000-0000-0000-000000000003', 'Igreja Inativa', false);

-- o gatilho normaliza o e-mail gravado: aqui entra com maiúsculas e espaços
insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Ana Souza',  '  ANA.Souza@exemplo.com ', 'admin',      true,  null),
  ('20000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Bruno Lima', 'bruno.lima@exemplo.com',   'lider',      true,  null),
  ('20000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 'Bruno Lima', 'bruno.lima@exemplo.com',   'voluntario', true,  null),
  ('20000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Carla Dias', 'carla.dias@exemplo.com',   'voluntario', false, null),
  ('20000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000003', 'Diego Rocha','diego.rocha@exemplo.com',  'voluntario', true,  null),
  -- mesmo e-mail da Ana, mas já ligado à Elisa (outro usuário)
  ('20000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000002', 'Ana Souza',  'ana.souza@exemplo.com',    'voluntario', true,  '10000000-0000-0000-0000-000000000005');

-- 1. e-mail cadastrado com maiúsculas é vinculado
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.souza@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vincular_pessoa()), 1, 'e-mail cadastrado com maiúsculas e espaços devolve o vínculo');
reset role;
select is((select usuario_id from checkin.vinculos where id = '20000000-0000-0000-0000-000000000001'),
          '10000000-0000-0000-0000-000000000001'::uuid, 'o vínculo ficou ligado ao usuário');

-- chamar de novo é idempotente
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ANA.souza@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vincular_pessoa()), 1, 'chamar de novo devolve o mesmo vínculo');

-- 2. vínculo já ligado a outro usuário não é tomado
select is((select count(*)::int from checkin.vincular_pessoa() where id = '20000000-0000-0000-0000-000000000006'), 0,
          'vínculo ligado a outro usuário não é devolvido');
reset role;
select is((select usuario_id from checkin.vinculos where id = '20000000-0000-0000-0000-000000000006'),
          '10000000-0000-0000-0000-000000000005'::uuid, 'vínculo já ligado a outro usuário não muda de dono');

-- 3. duas igrejas
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.lima@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vincular_pessoa()), 2, 'usuário em duas igrejas recebe dois vínculos');
reset role;
select is((select count(*)::int from checkin.vinculos where usuario_id = '10000000-0000-0000-0000-000000000002'), 2, 'os dois vínculos ficaram ligados');

-- 4. vínculo inativo não é vinculado
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","email":"carla.dias@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vincular_pessoa()), 0, 'vínculo inativo não é devolvido');
reset role;
select is((select usuario_id from checkin.vinculos where id = '20000000-0000-0000-0000-000000000004'), null, 'vínculo inativo continua sem usuário');

-- 5. igreja inativa não é vinculada
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"diego.rocha@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vincular_pessoa()), 0, 'vínculo de igreja inativa não é devolvido');
reset role;
select is((select usuario_id from checkin.vinculos where id = '20000000-0000-0000-0000-000000000005'), null, 'vínculo de igreja inativa continua sem usuário');

-- 6. e-mail não cadastrado recebe zero
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000006","email":"nao.cadastrado@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vincular_pessoa()), 0, 'e-mail não cadastrado recebe zero vínculos');

-- 6b. quem já tem outro vínculo na mesma igreja não ganha um segundo
reset role;
insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  ('20000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000002', 'Fábio Nunes', 'fabio.antigo@exemplo.com', 'voluntario', true, '10000000-0000-0000-0000-000000000007'),
  ('20000000-0000-0000-0000-000000000008', 'a0000000-0000-0000-0000-000000000002', 'Fábio Nunes', 'fabio.nunes@exemplo.com',  'voluntario', true, null);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000007","email":"fabio.nunes@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.vincular_pessoa()), 1, 'só o vínculo que ele já tinha na igreja é devolvido');
reset role;
select is((select usuario_id from checkin.vinculos where id = '20000000-0000-0000-0000-000000000008'), null, 'o segundo vínculo da mesma igreja não é ligado');
select is((select count(*)::int from checkin.vinculos where igreja_id = 'a0000000-0000-0000-0000-000000000002' and usuario_id = '10000000-0000-0000-0000-000000000007'), 1, 'continua um vínculo por igreja e usuário');

-- 7. anon não chama
reset role;
set local role anon;
select set_config('request.jwt.claims', '', true);
select throws_ok($$select * from checkin.vincular_pessoa()$$, '42501', null, 'anon não executa vincular_pessoa');
reset role;

-- 7b. privilégio de execução, sem depender do erro de usuário nulo
select ok(not has_function_privilege('anon', 'checkin.vincular_pessoa()', 'execute'), 'anon não tem EXECUTE em vincular_pessoa');
select ok(not exists (select 1 from pg_proc p, aclexplode(p.proacl) a
                       where p.oid = 'checkin.vincular_pessoa()'::regprocedure and a.grantee = 0),
          'PUBLIC não tem EXECUTE em vincular_pessoa');

-- 8. sou_dono continua chamável pelo cliente
select ok(has_function_privilege('authenticated', 'checkin.sou_dono()', 'execute'), 'authenticated executa sou_dono');

select * from finish();
rollback;
