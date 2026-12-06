-- Confirmação de chegada (0012): nenhum registro guarda coordenadas, e a distância aproximada de quem
-- ainda não chegou só aparece para o administrador e o líder daquele ministério, como a igreja permitir.
-- Todos os nomes são inventados.
begin;
select plan(31);

-- ===== As colunas e as funções antigas não existem mais =====
select hasnt_column('checkin', 'registros', 'lat', 'registros não tem a coluna lat');
select hasnt_column('checkin', 'registros', 'lng', 'registros não tem a coluna lng');
select hasnt_column('checkin', 'registros', 'precisao_m', 'registros não tem a coluna precisao_m');
select hasnt_column('checkin', 'registros_visiveis', 'lat', 'a visão não tem a coluna lat');
select hasnt_column('checkin', 'registros_visiveis', 'lng', 'a visão não tem a coluna lng');
select hasnt_function('checkin', 'registrar_entrada',
  array['uuid', 'checkin.situacao_entrada', 'timestamp with time zone', 'integer', 'double precision', 'double precision', 'integer'],
  'registrar_entrada com coordenadas (7 argumentos) não existe');
select has_function('checkin', 'registrar_entrada',
  array['uuid', 'checkin.situacao_entrada', 'timestamp with time zone', 'integer'],
  'registrar_entrada existe com 4 argumentos, sem coordenadas');
select hasnt_function('checkin', 'coordenadas_visiveis', 'coordenadas_visiveis não existe');
select hasnt_function('checkin', 'pode_ver_local_exato', 'pode_ver_local_exato foi trocada por pode_ver_distancia');

-- ===== Só a service_role executa a gravação =====
select is(has_function_privilege('authenticated', 'checkin.registrar_entrada(uuid, checkin.situacao_entrada, timestamptz, int)', 'execute'), false, 'authenticated não executa registrar_entrada');
select is(has_function_privilege('anon', 'checkin.registrar_entrada(uuid, checkin.situacao_entrada, timestamptz, int)', 'execute'), false, 'anon não executa registrar_entrada');
select is(has_function_privilege('service_role', 'checkin.registrar_entrada(uuid, checkin.situacao_entrada, timestamptz, int)', 'execute'), true, 'service_role executa registrar_entrada');
select is(has_column_privilege('authenticated', 'checkin.registros', 'distancia_m', 'select'), false, 'cliente não lê a distância direto da tabela');

-- ===== Dados =====
insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'rita.admin@exemplo.com'),     -- Rita Campos, admin
  ('10000000-0000-0000-0000-000000000002', 'saulo.lider@exemplo.com'),    -- Saulo Vieira, líder do Som
  ('10000000-0000-0000-0000-000000000003', 'tania.lider@exemplo.com'),    -- Tânia Faria, líder da Acolhida
  ('10000000-0000-0000-0000-000000000004', 'ulisses.consulta@exemplo.com'),-- Ulisses Moura, consulta
  ('10000000-0000-0000-0000-000000000005', 'vera.vol@exemplo.com');       -- Vera Lopes, voluntária do Som

insert into checkin.igrejas (id, nome) values ('a0000000-0000-0000-0000-000000000001', 'Igreja Exemplo');
insert into checkin.regras_igreja (igreja_id) values ('a0000000-0000-0000-0000-000000000001');
insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  ('20000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Rita Campos',   'rita.admin@exemplo.com',       'admin',      true, '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Saulo Vieira',  'saulo.lider@exemplo.com',      'lider',      true, '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'Tânia Faria',   'tania.lider@exemplo.com',      'lider',      true, '10000000-0000-0000-0000-000000000003'),
  ('20000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Ulisses Moura', 'ulisses.consulta@exemplo.com', 'consulta',   true, '10000000-0000-0000-0000-000000000004'),
  ('20000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'Vera Lopes',    'vera.vol@exemplo.com',         'voluntario', true, '10000000-0000-0000-0000-000000000005');
insert into checkin.ministerios (id, igreja_id, nome) values
  ('30000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Som'),
  ('30000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Acolhida');
insert into checkin.vinculo_ministerios (igreja_id, vinculo_id, ministerio_id) values
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001'),
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000002'),
  ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000001');
insert into checkin.locais (id, igreja_id, nome, lat, lng) values
  ('40000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Templo', -26.2433, -48.6384);
insert into checkin.eventos (id, igreja_id, nome) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Culto de domingo');
insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim) values
  ('60000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000001', now() + interval '10 minutes', now() + interval '2 hours');

-- ===== O servidor grava a tentativa de longe: só situação, hora e distância arredondada =====
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select is(checkin.registrar_entrada('60000000-0000-0000-0000-000000000001', 'fora_do_local', '2026-12-06 21:50+00', 2400), true, 'a tentativa de longe tem efeito');
reset role;
select results_eq(
  $$select igreja_id, item_id, tipo, situacao, em, distancia_m from checkin.registros where item_id = '60000000-0000-0000-0000-000000000001'$$,
  $$values ('a0000000-0000-0000-0000-000000000001'::uuid, '60000000-0000-0000-0000-000000000001'::uuid, 'entrada'::text, 'fora_do_local'::text, '2026-12-06 21:50+00'::timestamptz, 2400)$$,
  'o registro fora_do_local guarda só igreja, item, tipo, situação, hora e a distância arredondada');
select is(
  (select array_agg(column_name::text order by ordinal_position) from information_schema.columns where table_schema = 'checkin' and table_name = 'registros'),
  array['id', 'igreja_id', 'item_id', 'tipo', 'situacao', 'em', 'distancia_m', 'criado_em'],
  'registros tem só estas colunas');

-- ===== Quem vê a distância de quem ainda não chegou =====
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"ulisses.consulta@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.registros_visiveis), 1, 'consulta lê o registro');
select is((select distancia_m from checkin.registros_visiveis), null, 'consulta recebe distância nula para quem ainda não chegou');

select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"saulo.lider@exemplo.com","role":"authenticated"}', true);
select is((select distancia_m from checkin.registros_visiveis), 2400, 'o líder do ministério recebe a distância aproximada');

select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","email":"tania.lider@exemplo.com","role":"authenticated"}', true);
select is((select count(*)::int from checkin.registros_visiveis), 0, 'líder de outro ministério não lê o registro');
select is(checkin.distancia_visivel((select id from checkin.registros limit 1)), null, 'líder de outro ministério não recebe a distância nem chamando a função');

select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"rita.admin@exemplo.com","role":"authenticated"}', true);
select is((select distancia_m from checkin.registros_visiveis), 2400, 'o administrador recebe a distância aproximada');
reset role;

-- a igreja tira o líder da regra: ele passa a ver só "a caminho"
update checkin.regras_igreja set local_exato_para = '{admin}' where igreja_id = 'a0000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"saulo.lider@exemplo.com","role":"authenticated"}', true);
select is((select distancia_m from checkin.registros_visiveis), null, 'sem lider na regra, o líder do ministério recebe distância nula');
reset role;

-- quem chegou: nenhuma distância é guardada, e o banco recusa uma
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select throws_ok($$select checkin.registrar_entrada('60000000-0000-0000-0000-000000000001', 'presente', '2026-12-06 21:58+00', 18)$$,
  '22023', null, 'chegada com distância é recusada');
select is(checkin.registrar_entrada('60000000-0000-0000-0000-000000000001', 'presente', '2026-12-06 21:58+00', null), true, 'a chegada depois da tentativa de longe tem efeito');
select is(checkin.registrar_saida('60000000-0000-0000-0000-000000000001', 'confirmada', '2026-12-06 23:58+00'), true, 'a saída tem efeito');
reset role;
select results_eq(
  $$select situacao, distancia_m from checkin.registros where item_id = '60000000-0000-0000-0000-000000000001' order by em$$,
  $$values ('fora_do_local'::text, 2400), ('presente'::text, null::int), ('confirmada'::text, null::int)$$,
  'a chegada e a saída guardam distância nula; só a tentativa de longe guarda a distância');
select throws_ok($$insert into checkin.registros (igreja_id, item_id, tipo, situacao, distancia_m) values ('a0000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'entrada', 'atrasado', 30)$$,
  '23514', null, 'a própria tabela recusa distância em registro que não é fora_do_local');

-- consulta, a própria voluntária e o administrador com a regra vazia recebem distância nula em todo registro
update checkin.regras_igreja set local_exato_para = '{}' where igreja_id = 'a0000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","email":"ulisses.consulta@exemplo.com","role":"authenticated"}', true);
select results_eq($$select count(*)::int, count(distancia_m)::int from checkin.registros_visiveis$$, $$values (3, 0)$$, 'consulta: três registros, nenhuma distância');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000005","email":"vera.vol@exemplo.com","role":"authenticated"}', true);
select results_eq($$select count(*)::int, count(distancia_m)::int from checkin.registros_visiveis$$, $$values (3, 0)$$, 'voluntária: os próprios três registros, nenhuma distância');
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"rita.admin@exemplo.com","role":"authenticated"}', true);
select results_eq($$select count(*)::int, count(distancia_m)::int from checkin.registros_visiveis$$, $$values (3, 0)$$, 'administrador com a regra vazia: nenhuma distância');
reset role;

select * from finish();
rollback;
