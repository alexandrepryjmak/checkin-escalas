-- Chegada e saída: só a service_role grava, uma vez por item, e nenhum registro guarda coordenadas.
-- Todos os nomes são inventados.
begin;
select plan(27);

insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000004', 'diego.vol@exemplo.com');

insert into checkin.igrejas (id, nome) values ('a0000000-0000-0000-0000-000000000001', 'Igreja A');

insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  ('20000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, '10000000-0000-0000-0000-000000000004');
insert into checkin.ministerios (id, igreja_id, nome) values
  ('30000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Louvor');
insert into checkin.locais (id, igreja_id, nome, lat, lng) values
  ('40000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Templo', -26.2433, -48.6384);
insert into checkin.eventos (id, igreja_id, nome) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Culto de domingo, 19h');
insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) values
  ('60000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', now() + interval '10 minutes', now() + interval '2 hours'),
  ('60000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', now() + interval '1 day', now() + interval '1 day 2 hours'),
  ('60000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000001', now() + interval '2 days', now() + interval '2 days 2 hours');

-- ===== Privilégios: só a service_role executa =====
select is(has_function_privilege('authenticated', 'checkin.registrar_entrada(uuid, checkin.situacao_entrada, timestamptz, int)', 'execute'), false, 'authenticated não executa registrar_entrada');
select is(has_function_privilege('anon', 'checkin.registrar_entrada(uuid, checkin.situacao_entrada, timestamptz, int)', 'execute'), false, 'anon não executa registrar_entrada');
select is(has_function_privilege('authenticated', 'checkin.registrar_saida(uuid, checkin.situacao_saida, timestamptz)', 'execute'), false, 'authenticated não executa registrar_saida');
select is(has_function_privilege('anon', 'checkin.registrar_saida(uuid, checkin.situacao_saida, timestamptz)', 'execute'), false, 'anon não executa registrar_saida');
select is(has_function_privilege('service_role', 'checkin.registrar_entrada(uuid, checkin.situacao_entrada, timestamptz, int)', 'execute'), true, 'service_role executa registrar_entrada');
select is(has_function_privilege('service_role', 'checkin.registrar_saida(uuid, checkin.situacao_saida, timestamptz)', 'execute'), true, 'service_role executa registrar_saida');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"diego.vol@exemplo.com","role":"authenticated"}', true);
select throws_ok($$select checkin.registrar_entrada('60000000-0000-0000-0000-000000000001', 'presente', now(), null)$$,
  '42501', null, 'o voluntário não chama registrar_entrada pela API');
select throws_ok($$select checkin.registrar_saida('60000000-0000-0000-0000-000000000001', 'confirmada', now())$$,
  '42501', null, 'o voluntário não chama registrar_saida pela API');
reset role;
set local role anon;
select throws_ok($$select checkin.registrar_entrada('60000000-0000-0000-0000-000000000001', 'presente', now(), null)$$,
  '42501', null, 'anon não chama registrar_entrada');
reset role;

-- ===== Como o servidor (service_role) =====
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- saída antes de qualquer entrada não tem efeito
select is(checkin.registrar_saida('60000000-0000-0000-0000-000000000001', 'confirmada', now()), false, 'saída sem entrada devolve falso');
select is((select count(*)::int from checkin.registros where item_id = '60000000-0000-0000-0000-000000000001'), 0, 'saída sem entrada não grava registro');

-- distância negativa é recusada pelo próprio banco
select throws_ok($$select checkin.registrar_entrada('60000000-0000-0000-0000-000000000001', 'presente', now(), -1)$$,
  '22023', null, 'distância negativa é recusada');
select throws_ok($$select checkin.registrar_entrada('60000000-0000-0000-0000-000000000001', 'presente', now(), 12)$$,
  '22023', null, 'distância com presente é recusada');
select throws_ok($$select checkin.registrar_entrada('60000000-0000-0000-0000-000000000001', 'atrasado', now(), 12, -26.2433, -48.6384, 8)$$,
  '42883', null, 'a assinatura antiga, com coordenadas, não existe mais');
select throws_ok($$select checkin.registrar_entrada('60000000-0000-0000-0000-000000000001', 'sem_resposta', now(), null)$$,
  '22023', null, 'situação que não vem do toque é recusada');

-- fora do local, depois presente: dois registros, só com situação, hora e distância
select is(checkin.registrar_entrada('60000000-0000-0000-0000-000000000001', 'fora_do_local', now(), 2000), true, 'fora do local tem efeito');
select is((select entrada::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000001'), 'fora_do_local', 'item fica fora do local');
select is(checkin.registrar_entrada('60000000-0000-0000-0000-000000000001', 'presente', now(), null), true, 'presente depois de fora do local tem efeito');
select is((select entrada::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000001'), 'presente', 'item fica presente');
select is((select count(*)::int from checkin.registros where item_id = '60000000-0000-0000-0000-000000000001' and tipo = 'entrada'), 2, 'dois registros de entrada');
select results_eq(
  $$select situacao, distancia_m from checkin.registros where item_id = '60000000-0000-0000-0000-000000000001' order by situacao$$,
  $$values ('fora_do_local'::text, 2000), ('presente'::text, null::int)$$,
  'só o registro fora_do_local guarda distância; a chegada guarda nula');

-- segunda entrada no mesmo item: sem efeito, sem registro novo, presente não vira atrasado
select is(checkin.registrar_entrada('60000000-0000-0000-0000-000000000001', 'atrasado', now(), null), false, 'segunda entrada devolve falso');
select is((select entrada::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000001'), 'presente', 'presente não vira atrasado');
select is((select count(*)::int from checkin.registros where item_id = '60000000-0000-0000-0000-000000000001'), 2, 'nenhum registro novo');

-- saída depois da entrada; a segunda não tem efeito
select is(checkin.registrar_saida('60000000-0000-0000-0000-000000000001', 'encerrada_antes', now()), true, 'saída depois da entrada tem efeito');
select is(checkin.registrar_saida('60000000-0000-0000-0000-000000000001', 'confirmada', now()), false, 'segunda saída devolve falso');
select results_eq(
  $$select saida::text, (select count(*)::int from checkin.registros r where r.item_id = i.id and r.tipo = 'saida' and r.distancia_m is null)
      from checkin.itens_escala i where id = '60000000-0000-0000-0000-000000000001'$$,
  $$values ('encerrada_antes'::text, 1)$$,
  'saída gravada uma vez, sem distância');

select * from finish();
rollback;
