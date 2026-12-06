-- Gestão de pessoas e ministérios: salvar_pessoa, importar_pessoas, último admin, nome de ministério único.
-- Igreja A = a0...01, Igreja B = a0...02. Todos os nomes são inventados.
begin;
select plan(32);

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'ana.admin@exemplo.com'),
  ('10000000-0000-0000-0000-000000000002', 'bruno.lider@exemplo.com'),
  ('10000000-0000-0000-0000-000000000004', 'diego.vol@exemplo.com'),
  ('10000000-0000-0000-0000-000000000007', 'gabriela.admin@exemplo.com');

insert into checkin.igrejas (id, nome) values
  ('a0000000-0000-0000-0000-000000000001', 'Igreja A'),
  ('a0000000-0000-0000-0000-000000000002', 'Igreja B');

insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Ana Souza',      'ana.admin@exemplo.com',      'admin',      true, '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Bruno Lima',     'bruno.lider@exemplo.com',    'lider',      true, '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Diego Rocha',    'diego.vol@exemplo.com',      'voluntario', true, '10000000-0000-0000-0000-000000000004'),
  ('20000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000002', 'Gabriela Pires', 'gabriela.admin@exemplo.com', 'admin',      true, '10000000-0000-0000-0000-000000000007');

insert into checkin.ministerios (id, igreja_id, nome) values
  ('30000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Louvor'),
  ('30000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Recepção'),
  ('30000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 'Louvor B');

-- ===== Admin A salva pessoa com dois ministérios =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);

select lives_ok($$select checkin.salvar_pessoa('a0000000-0000-0000-0000-000000000001', null, 'Elisa Melo', '  Elisa.Melo@Exemplo.com ', 'voluntario', true,
  array['30000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000002']::uuid[])$$, 'admin salva pessoa nova com dois ministérios');
select is((select count(*)::int from checkin.vinculo_ministerios vm join checkin.vinculos v on v.id = vm.vinculo_id where v.nome = 'Elisa Melo'), 2, 'os dois ministérios foram ligados');
select is((select email from checkin.vinculos where nome = 'Elisa Melo'), 'elisa.melo@exemplo.com', 'e-mail normalizado');

-- atualizar troca os ministérios
select lives_ok($$select checkin.salvar_pessoa('a0000000-0000-0000-0000-000000000001', (select id from checkin.vinculos where nome = 'Elisa Melo'), 'Elisa Melo', 'elisa.melo@exemplo.com', 'lider', true,
  array['30000000-0000-0000-0000-000000000002']::uuid[])$$, 'admin atualiza a pessoa');
select is((select count(*)::int from checkin.vinculo_ministerios vm join checkin.vinculos v on v.id = vm.vinculo_id where v.nome = 'Elisa Melo'), 1, 'ministérios substituídos');
select is((select perfil::text from checkin.vinculos where nome = 'Elisa Melo'), 'lider', 'perfil atualizado');

-- ===== Falha não deixa vínculo pela metade =====
select throws_ok($$select checkin.salvar_pessoa('a0000000-0000-0000-0000-000000000001', null, 'Fábio Nunes', 'fabio@exemplo.com', 'voluntario', true,
  array['30000000-0000-0000-0000-000000000003']::uuid[])$$, '42501', null, 'ministério de outra igreja é recusado');
select is((select count(*)::int from checkin.vinculos where nome = 'Fábio Nunes'), 0, 'a falha não deixa vínculo para trás');
select throws_ok($$select checkin.salvar_pessoa('a0000000-0000-0000-0000-000000000001', null, 'Outra Elisa', 'ELISA.MELO@exemplo.com', 'voluntario', true, '{}')$$,
  '23505', null, 'e-mail repetido na igreja é recusado');

-- ===== Admin A não escreve na igreja B =====
select throws_ok($$select checkin.salvar_pessoa('a0000000-0000-0000-0000-000000000002', null, 'Intruso', 'intruso@exemplo.com', 'admin', true, '{}')$$,
  '42501', null, 'admin A não cria pessoa na igreja B');
select throws_ok($$select checkin.salvar_pessoa('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000007', 'Gabriela', 'gabriela.admin@exemplo.com', 'voluntario', true, '{}')$$,
  '42501', null, 'admin A não altera pessoa da igreja B (nem passando a igreja A)');
select throws_ok($$select checkin.importar_pessoas('a0000000-0000-0000-0000-000000000002', '[{"nome":"Intruso","email":"intruso@exemplo.com","ministerio":"Louvor B"}]'::jsonb)$$,
  '42501', null, 'admin A não importa para a igreja B');

-- ===== Importação =====
select is((select checkin.importar_pessoas('a0000000-0000-0000-0000-000000000001', $j$[
  {"nome":"Hugo Alves","email":"Hugo@exemplo.com","ministerio":"Coral"},
  {"nome":"Iara Pires","email":"iara@exemplo.com","ministerio":"  CORAL "},
  {"nome":"Jonas Reis","email":"jonas@exemplo.com","ministerio":"louvor"},
  {"nome":"Lia Farias","email":"lia@exemplo.com","ministerio":""},
  {"nome":"Ana de novo","email":"ANA.admin@exemplo.com","ministerio":"Teatro"}
]$j$::jsonb)), '{"criadas": 4, "ja_cadastradas": 1, "ministerios_criados": 1}'::jsonb, 'importação devolve as contagens');
select is((select count(*)::int from checkin.ministerios where igreja_id = 'a0000000-0000-0000-0000-000000000001' and lower(nome) = 'coral'), 1, 'ministério novo criado uma vez só');
select is((select count(*)::int from checkin.ministerios where igreja_id = 'a0000000-0000-0000-0000-000000000001' and lower(nome) = 'teatro'), 0, 'ministério de quem foi pulado não é criado');
select is((select count(*)::int from checkin.ministerios where igreja_id = 'a0000000-0000-0000-0000-000000000001' and lower(nome) = 'louvor'), 1, 'ministério existente é reaproveitado (caixa e espaços)');
select is((select perfil::text from checkin.vinculos where nome = 'Hugo Alves'), 'voluntario', 'importados entram como voluntário');
select is((select checkin.importar_pessoas('a0000000-0000-0000-0000-000000000001', '[{"nome":"Hugo Alves","email":"hugo@exemplo.com","ministerio":"Coral"}]'::jsonb)),
  '{"criadas": 0, "ja_cadastradas": 1, "ministerios_criados": 0}'::jsonb, 'importar de novo pula e-mails já cadastrados');

-- ===== Nome de ministério único =====
select throws_ok($$insert into checkin.ministerios (igreja_id, nome) values ('a0000000-0000-0000-0000-000000000001', '  LOUVOR ')$$,
  '23505', null, 'nome de ministério repetido (caixa e espaços) é recusado');

-- ===== Último admin ativo =====
select throws_ok($$update checkin.vinculos set ativo = false where id = '20000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'o único admin ativo não pode ser desativado');
select throws_ok($$update checkin.vinculos set perfil = 'lider' where id = '20000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'o único admin ativo não pode ser rebaixado');
select lives_ok($$select checkin.salvar_pessoa('a0000000-0000-0000-0000-000000000001', null, 'Marta Dias', 'marta@exemplo.com', 'admin', true, '{}')$$, 'um segundo admin ativo é criado');
select lives_ok($$update checkin.vinculos set ativo = false where id = '20000000-0000-0000-0000-000000000001'$$,
  'com outro admin ativo, o primeiro pode ser desativado');

-- ===== Ninguém apaga pessoa pelo cliente =====
-- (nesta altura Ana está inativa e Marta é a única admin ativa; quem escreve é Marta, sem usuário: usa-se a Gabriela na igreja B e o gatilho em Ana abaixo)
reset role;
update checkin.vinculos set ativo = true where id = '20000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select throws_ok($$delete from checkin.vinculos where id = '20000000-0000-0000-0000-000000000004'$$, '42501', null, 'admin não tem privilégio para apagar pessoa da própria igreja');
select throws_ok($$delete from checkin.vinculos where id = '20000000-0000-0000-0000-000000000001'$$, '42501', null, 'admin não apaga a si mesmo');
reset role;
select is((select count(*)::int from checkin.vinculos where id in ('20000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001')), 2, 'as linhas continuam existindo');
select is((select has_table_privilege('authenticated', 'checkin.vinculos', 'DELETE')), false, 'authenticated não tem DELETE em vinculos');

-- segunda cerca: mesmo que um dia concedam DELETE e política, o gatilho barra apagar o único admin ativo
reset role;
update checkin.vinculos set ativo = false where email = 'marta@exemplo.com';
grant delete on checkin.vinculos to authenticated;
create policy teste_apagar on checkin.vinculos for delete to authenticated using (true);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select throws_ok($$delete from checkin.vinculos where id = '20000000-0000-0000-0000-000000000001'$$, '23514', null, 'gatilho barra apagar o único admin ativo');

-- ===== Líder e voluntário não gravam =====
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.lider@exemplo.com","role":"authenticated"}', true);
select throws_ok($$select checkin.salvar_pessoa('a0000000-0000-0000-0000-000000000001', null, 'Nova', 'nova@exemplo.com', 'voluntario', true, '{}')$$,
  '42501', null, 'líder não salva pessoa');
select throws_ok($$select checkin.importar_pessoas('a0000000-0000-0000-0000-000000000001', '[{"nome":"Nova","email":"nova@exemplo.com","ministerio":""}]'::jsonb)$$,
  '42501', null, 'líder não importa');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"diego.vol@exemplo.com","role":"authenticated"}', true);
select throws_ok($$select checkin.salvar_pessoa('a0000000-0000-0000-0000-000000000001', null, 'Nova', 'nova@exemplo.com', 'voluntario', true, '{}')$$,
  '42501', null, 'voluntário não salva pessoa');
select throws_ok($$select checkin.importar_pessoas('a0000000-0000-0000-0000-000000000001', '[{"nome":"Nova","email":"nova@exemplo.com","ministerio":""}]'::jsonb)$$,
  '42501', null, 'voluntário não importa');

select * from finish();
rollback;
