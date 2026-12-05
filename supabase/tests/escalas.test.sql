-- Escalas: itens únicos por pessoa, evento, local e início; líder só no próprio ministério; evento só o admin altera.
-- Igreja A = a0...01, Igreja B = a0...02. Todos os nomes são inventados.
begin;
select plan(14);

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'ana.admin@exemplo.com'),
  ('10000000-0000-0000-0000-000000000002', 'bruno.lider@exemplo.com'),
  ('10000000-0000-0000-0000-000000000004', 'diego.vol@exemplo.com');

insert into checkin.igrejas (id, nome) values
  ('a0000000-0000-0000-0000-000000000001', 'Igreja A'),
  ('a0000000-0000-0000-0000-000000000002', 'Igreja B');

insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Ana Souza',  'ana.admin@exemplo.com',   'admin',      true, '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Bruno Lima', 'bruno.lider@exemplo.com', 'lider',      true, '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Diego Rocha','diego.vol@exemplo.com',   'voluntario', true, '10000000-0000-0000-0000-000000000004'),
  ('20000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'Elisa Melo', 'elisa@exemplo.com',      'voluntario', true, null);

insert into checkin.ministerios (id, igreja_id, nome) values
  ('30000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Louvor'),
  ('30000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Recepção');

insert into checkin.vinculo_ministerios (igreja_id, vinculo_id, ministerio_id) values
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000002');

insert into checkin.locais (id, igreja_id, nome, lat, lng) values
  ('40000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Templo', -26.2433, -48.6384),
  ('40000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Salão',  -26.2434, -48.6385);

-- ===== Líder cria evento e itens do próprio ministério =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"bruno.lider@exemplo.com","role":"authenticated"}', true);

select lives_ok($$insert into checkin.eventos (id, igreja_id, nome) values ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Culto de domingo, 19h')$$,
  'líder cria evento');
select lives_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim)
  values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
          '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '2030-01-06 22:00+00', '2030-01-07 00:00+00')$$,
  'líder escala pessoa do próprio ministério');

-- mesma pessoa, mesmo evento, local e início: duplicidade recusada
select throws_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim)
  values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
          '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '2030-01-06 22:00+00', '2030-01-07 01:00+00')$$,
  '23505', null, 'o mesmo item duas vezes é recusado');

-- o insert em lote que o app usa pula o repetido e grava o novo, numa instrução só
select lives_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim)
  values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
          '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '2030-01-06 22:00+00', '2030-01-07 00:00+00'),
         ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
          '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '2030-01-13 22:00+00', '2030-01-14 00:00+00')
  on conflict (vinculo_id, evento_id, local_id, inicio) do nothing$$, 'insert em lote com on conflict do nothing não falha');
select is((select count(*)::int from checkin.itens_escala where vinculo_id = '20000000-0000-0000-0000-000000000004' and local_id = '40000000-0000-0000-0000-000000000001'), 2, 'o repetido foi pulado e só o novo entrou');

-- a mesma pessoa pode ter dois itens no mesmo dia em locais diferentes
select lives_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim)
  values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
          '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000002', '2030-01-06 22:00+00', '2030-01-07 00:00+00')$$,
  'mesma pessoa em outro local no mesmo horário é permitida');

-- ===== Limites do líder =====
select throws_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim)
  values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002',
          '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', '2030-01-20 22:00+00', '2030-01-21 00:00+00')$$,
  '42501', null, 'líder não escala em ministério que não lidera');
select throws_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim)
  values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
          '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', '2030-01-20 22:00+00', '2030-01-21 00:00+00')$$,
  '42501', null, 'líder não escala pessoa de fora do ministério');
update checkin.eventos set nome = 'Outro nome' where id = '50000000-0000-0000-0000-000000000001';
select is((select nome from checkin.eventos where id = '50000000-0000-0000-0000-000000000001'), 'Culto de domingo, 19h', 'líder não renomeia evento');
delete from checkin.eventos where id = '50000000-0000-0000-0000-000000000001';
select is((select count(*)::int from checkin.eventos where id = '50000000-0000-0000-0000-000000000001'), 1, 'líder não apaga evento');
delete from checkin.itens_escala where ministerio_id = '30000000-0000-0000-0000-000000000001' and inicio = '2030-01-13 22:00+00';
select is((select count(*)::int from checkin.itens_escala where inicio = '2030-01-13 22:00+00'), 0, 'líder apaga item do próprio ministério');

-- ===== Voluntário não escala =====
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"diego.vol@exemplo.com","role":"authenticated"}', true);
select throws_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim)
  values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
          '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', '2030-02-03 22:00+00', '2030-02-04 00:00+00')$$,
  '42501', null, 'voluntário não cria item');

-- ===== Admin gerencia todos os ministérios e o evento =====
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select lives_ok($$insert into checkin.itens_escala (igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim)
  values ('a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002',
          '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', '2030-01-20 22:00+00', '2030-01-21 00:00+00')$$,
  'admin escala em qualquer ministério');
update checkin.eventos set nome = 'Culto de domingo, 18h' where id = '50000000-0000-0000-0000-000000000001';
select is((select nome from checkin.eventos where id = '50000000-0000-0000-0000-000000000001'), 'Culto de domingo, 18h', 'admin renomeia evento');

select * from finish();
rollback;
