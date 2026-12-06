-- Avisos no celular (0007): virar_situacoes nos limites exatos, avisos_a_enviar, privilégios e inscrições push.
-- Todos os nomes são inventados. Domingo 06/12/2026 e 13/12/2026, 19h em America/Sao_Paulo = 22:00 UTC.
--
-- avisos_a_enviar tem de devolver o mesmo que selecionarAvisos (src/shared/avisos.ts). Os cenários abaixo
-- espelham tests/enviar-avisos.test.ts, com as mesmas letras:
--  A. 18:50 entra na seleção de entrada do item das 19h; 18:49:59 não.
--  B. item com aviso_entrada_em preenchido não entra de novo.
--  C. a janela de entrada vai até o fechamento, inclusive (20:00 entra, 20:00:01 não).
--  D. igreja com aviso de 20 min: 18:40 entra, 18:39:59 não.
--  E. saída: do fim (21:00) até 21:59:59, só com entrada presente ou atrasado e aviso_saida_em nulo.
--  F. evento das 23:30 às 0:30: aviso de saída à 0:30 do dia seguinte.
--  G. vínculo inativo, vínculo sem usuário e igreja inativa não recebem aviso.
--  H. igreja com fechamento de 90 min estende a janela do aviso de entrada.
--  I. igreja sem regras gravadas usa o padrão (A, B, C, E, F acima rodam numa igreja sem regras).
begin;
select plan(90);

-- ===== Dados =====
insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'diego.vol@exemplo.com'),
  ('10000000-0000-0000-0000-000000000002', 'elisa.vol@exemplo.com'),
  ('10000000-0000-0000-0000-000000000003', 'fabio.vol@exemplo.com');

-- A: sem regras gravadas (padrão). B: fechamento 90. C: aviso 20. D: igreja inativa.
insert into checkin.igrejas (id, nome, ativa) values
  ('a0000000-0000-0000-0000-00000000000a', 'Igreja A', true),
  ('a0000000-0000-0000-0000-00000000000b', 'Igreja B', true),
  ('a0000000-0000-0000-0000-00000000000c', 'Igreja C', true),
  ('a0000000-0000-0000-0000-00000000000d', 'Igreja D', false);
insert into checkin.regras_igreja (igreja_id, fecha_min) values ('a0000000-0000-0000-0000-00000000000b', 90);
insert into checkin.regras_igreja (igreja_id, aviso_min) values ('a0000000-0000-0000-0000-00000000000c', 20);

insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  ('20000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000b', 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-00000000000c', 'a0000000-0000-0000-0000-00000000000c', 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-00000000000d', 'a0000000-0000-0000-0000-00000000000d', 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000000a', 'Elisa Melo', 'elisa.vol@exemplo.com', 'voluntario', false, '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-00000000000a', 'Fabio Nunes', 'fabio.vol@exemplo.com', 'voluntario', true, null);
insert into checkin.ministerios (id, igreja_id, nome) values
  ('30000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'Louvor'),
  ('30000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000b', 'Louvor'),
  ('30000000-0000-0000-0000-00000000000c', 'a0000000-0000-0000-0000-00000000000c', 'Louvor'),
  ('30000000-0000-0000-0000-00000000000d', 'a0000000-0000-0000-0000-00000000000d', 'Louvor');
insert into checkin.locais (id, igreja_id, nome, lat, lng) values
  ('40000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'Templo', -26.2433, -48.6384),
  ('40000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000b', 'Templo', -26.2433, -48.6384),
  ('40000000-0000-0000-0000-00000000000c', 'a0000000-0000-0000-0000-00000000000c', 'Templo', -26.2433, -48.6384),
  ('40000000-0000-0000-0000-00000000000d', 'a0000000-0000-0000-0000-00000000000d', 'Templo', -26.2433, -48.6384);

-- Um evento por item (mesmo id do item): a mesma pessoa não repete evento, local e início.
create function pg_temp.novo_item(
  p_id uuid, p_igreja char, p_vinculo uuid, p_inicio timestamptz, p_fim timestamptz,
  p_entrada checkin.situacao_entrada default 'aguardando', p_saida checkin.situacao_saida default 'aguardando',
  p_aviso_entrada timestamptz default null, p_aviso_saida timestamptz default null
) returns void language plpgsql as $f$
declare
  g uuid := ('a0000000-0000-0000-0000-00000000000' || p_igreja)::uuid;
  m uuid := ('30000000-0000-0000-0000-00000000000' || p_igreja)::uuid;
  l uuid := ('40000000-0000-0000-0000-00000000000' || p_igreja)::uuid;
begin
  insert into checkin.eventos (id, igreja_id, nome) values (p_id, g, 'Culto ' || left(p_id::text, 8));
  insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada, saida, aviso_entrada_em, aviso_saida_em)
  values (p_id, g, p_id, m, p_vinculo, l, p_inicio, p_fim, p_entrada, p_saida, p_aviso_entrada, p_aviso_saida);
end $f$;

-- ===== virar_situacoes: itens de 06/12 (19h às 21h locais = 22:00 às 00:00 UTC) =====
-- entrada aguardando: igreja A (fecha 60), igreja B (fecha 90); presente fica como está
select pg_temp.novo_item('60000000-0000-0000-0000-000000000001', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-06 22:00+00', '2026-12-07 00:00+00');
select pg_temp.novo_item('60000000-0000-0000-0000-000000000002', 'b', '20000000-0000-0000-0000-00000000000b', '2026-12-06 22:00+00', '2026-12-07 00:00+00');
select pg_temp.novo_item('60000000-0000-0000-0000-000000000003', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-06 22:00+00', '2026-12-07 00:00+00', 'presente');
-- saída: presente e atrasado viram nao_confirmada; fora_do_local, saída já registrada e entrada aguardando não mudam
select pg_temp.novo_item('60000000-0000-0000-0000-000000000011', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-06 22:00+00', '2026-12-07 00:00+00', 'presente');
select pg_temp.novo_item('60000000-0000-0000-0000-000000000012', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-06 22:00+00', '2026-12-07 00:00+00', 'atrasado');
select pg_temp.novo_item('60000000-0000-0000-0000-000000000013', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-06 22:00+00', '2026-12-07 00:00+00', 'fora_do_local');
select pg_temp.novo_item('60000000-0000-0000-0000-000000000014', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-06 22:00+00', '2026-12-07 00:00+00', 'presente', 'confirmada');

-- ===== avisos_a_enviar: itens de 13/12 =====
select pg_temp.novo_item('61000000-0000-0000-0000-000000000001', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00');                       -- A, C, E
select pg_temp.novo_item('61000000-0000-0000-0000-000000000002', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', '2026-12-13 21:50+00'); -- B
select pg_temp.novo_item('61000000-0000-0000-0000-000000000003', 'c', '20000000-0000-0000-0000-00000000000c', '2026-12-13 22:00+00', '2026-12-14 00:00+00');                       -- D
select pg_temp.novo_item('61000000-0000-0000-0000-000000000004', 'b', '20000000-0000-0000-0000-00000000000b', '2026-12-13 22:00+00', '2026-12-14 00:00+00');                       -- H
select pg_temp.novo_item('61000000-0000-0000-0000-000000000011', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'presente');           -- E
select pg_temp.novo_item('61000000-0000-0000-0000-000000000012', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'atrasado');           -- E
select pg_temp.novo_item('61000000-0000-0000-0000-000000000013', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'fora_do_local');     -- E
select pg_temp.novo_item('61000000-0000-0000-0000-000000000014', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'presente', 'aguardando', null, '2026-12-14 00:00+00'); -- E
select pg_temp.novo_item('61000000-0000-0000-0000-000000000015', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'presente', 'confirmada');  -- E
select pg_temp.novo_item('61000000-0000-0000-0000-000000000021', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-14 02:30+00', '2026-12-14 03:30+00', 'presente');           -- F
select pg_temp.novo_item('61000000-0000-0000-0000-000000000031', 'a', '20000000-0000-0000-0000-0000000000a1', '2026-12-13 22:00+00', '2026-12-14 00:00+00');                       -- G vínculo inativo
select pg_temp.novo_item('61000000-0000-0000-0000-000000000032', 'a', '20000000-0000-0000-0000-0000000000a2', '2026-12-13 22:00+00', '2026-12-14 00:00+00');                       -- G sem usuário
select pg_temp.novo_item('61000000-0000-0000-0000-000000000033', 'd', '20000000-0000-0000-0000-00000000000d', '2026-12-13 22:00+00', '2026-12-14 00:00+00');                       -- G igreja inativa

create function pg_temp.avisos(p_item uuid, p_agora timestamptz) returns text[] language sql as $$
  select coalesce(array_agg(tipo order by tipo), '{}'::text[]) from checkin.avisos_a_enviar(p_agora) where item_id = p_item
$$;

-- ===== Privilégios =====
select is(has_function_privilege('anon', 'checkin.virar_situacoes(timestamptz)', 'execute'), false, 'anon não executa virar_situacoes');
select is(has_function_privilege('authenticated', 'checkin.virar_situacoes(timestamptz)', 'execute'), false, 'authenticated não executa virar_situacoes');
select is(has_function_privilege('anon', 'checkin.avisos_a_enviar(timestamptz)', 'execute'), false, 'anon não executa avisos_a_enviar');
select is(has_function_privilege('authenticated', 'checkin.avisos_a_enviar(timestamptz)', 'execute'), false, 'authenticated não executa avisos_a_enviar');
select is(has_function_privilege('anon', 'checkin.tique_avisos()', 'execute'), false, 'anon não executa tique_avisos');
select is(has_function_privilege('authenticated', 'checkin.tique_avisos()', 'execute'), false, 'authenticated não executa tique_avisos');
select is(has_table_privilege('anon', 'checkin.config_interna', 'select'), false, 'anon não lê config_interna');
select is(has_table_privilege('authenticated', 'checkin.config_interna', 'select'), false, 'authenticated não lê config_interna');
select is((select relrowsecurity from pg_class where oid = 'checkin.config_interna'::regclass), true, 'config_interna tem segurança por linha ligada');
select is((select count(*)::int from pg_policies where schemaname = 'checkin' and tablename = 'config_interna'), 0, 'config_interna não tem políticas');

-- ===== virar_situacoes: entrada, nos limites =====
select is(checkin.virar_situacoes('2026-12-06 22:59:59+00'), 0, 'um segundo antes do fechamento: nada muda');
select is((select entrada::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000001'), 'aguardando', 'um segundo antes do fechamento: continua aguardando');
select is(checkin.virar_situacoes('2026-12-06 23:00:00+00'), 0, 'no instante do fechamento a janela ainda está aberta: nada muda');
select is((select entrada::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000001'), 'aguardando', 'no instante do fechamento: continua aguardando');
select is(checkin.virar_situacoes('2026-12-06 23:00:01+00'), 1, 'um segundo depois do fechamento: um item vira');
select is((select entrada::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000001'), 'sem_resposta', 'igreja A: aguardando vira sem_resposta');
select is((select entrada::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000002'), 'aguardando', 'igreja B (fecha 90) ainda aguardando');
select is((select entrada::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000003'), 'presente', 'item já presente não é tocado');
select is((select saida::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000001'), 'aguardando', 'quem não fez entrada não ganha saída nao_confirmada');
select is(checkin.virar_situacoes('2026-12-06 23:30:00+00'), 0, 'igreja com fecha_min 90: no instante do fechamento nada muda');
select is(checkin.virar_situacoes('2026-12-06 23:30:01+00'), 1, 'igreja com fecha_min 90: um segundo depois o item vira');
select is((select entrada::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000002'), 'sem_resposta', 'igreja B: aguardando vira sem_resposta');
select is(checkin.virar_situacoes('2026-12-06 23:30:01+00'), 0, 'rodar de novo não muda mais nada');

-- ===== virar_situacoes: saída, fim + 60 min =====
select is(checkin.virar_situacoes('2026-12-07 00:59:59+00'), 0, 'um segundo antes de fim mais 60 min: nada muda');
select is((select saida::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000011'), 'aguardando', 'um segundo antes: saída continua aguardando');

-- a rotina mexe em entrada e saída com os direitos do dono, mesmo chamada por um papel de cliente
grant execute on function checkin.virar_situacoes(timestamptz) to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is(checkin.virar_situacoes('2026-12-07 01:00:00+00'), 3, 'em fim mais 60 min: três itens presentes ou atrasados viram nao_confirmada (passa pelos gatilhos)');
reset role;
select is((select saida::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000011'), 'nao_confirmada', 'presente sem saída vira nao_confirmada');
select is((select saida::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000012'), 'nao_confirmada', 'atrasado sem saída vira nao_confirmada');
select is((select saida::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000013'), 'aguardando', 'fora_do_local não vira nao_confirmada');
select is((select saida::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000014'), 'confirmada', 'saída já confirmada não muda');
select is((select saida::text from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000003'), 'nao_confirmada', 'presente do item 3 também virou nao_confirmada (mesmo fim)');

-- ===== avisos_a_enviar: os mesmos cenários dos testes TypeScript =====
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000001', '2026-12-13 21:49:59+00'), '{}'::text[], 'A: 18:49:59 não entra');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000001', '2026-12-13 21:50:00+00'), array['entrada'], 'A: 18:50 entra');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000002', '2026-12-13 21:55:00+00'), '{}'::text[], 'B: aviso_entrada_em preenchido não entra de novo');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000001', '2026-12-13 22:00:00+00'), array['entrada'], 'C: ainda entra no início');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000001', '2026-12-13 23:00:00+00'), array['entrada'], 'C: 20:00 (fechamento) entra');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000001', '2026-12-13 23:00:01+00'), '{}'::text[], 'C: 20:00:01 não entra');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000003', '2026-12-13 21:39:59+00'), '{}'::text[], 'D: aviso de 20 min, 18:39:59 não entra');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000003', '2026-12-13 21:40:00+00'), array['entrada'], 'D: aviso de 20 min, 18:40 entra');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000004', '2026-12-13 23:30:00+00'), array['entrada'], 'H: fecha 90, 20:30 entra');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000004', '2026-12-13 23:30:01+00'), '{}'::text[], 'H: fecha 90, 20:30:01 não entra');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000011', '2026-12-13 23:59:59+00'), '{}'::text[], 'E: um segundo antes do fim, sem aviso de saída');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000011', '2026-12-14 00:00:00+00'), array['saida'], 'E: no fim, presente recebe');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000012', '2026-12-14 00:00:00+00'), array['saida'], 'E: atrasado recebe');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000013', '2026-12-14 00:00:00+00'), '{}'::text[], 'E: fora_do_local não recebe');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000014', '2026-12-14 00:05:00+00'), '{}'::text[], 'E: aviso_saida_em preenchido não entra de novo');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000015', '2026-12-14 00:05:00+00'), '{}'::text[], 'E: saída já registrada não recebe');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000001', '2026-12-14 00:05:00+00'), '{}'::text[], 'E: entrada ainda aguardando não recebe aviso de saída');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000011', '2026-12-14 00:59:59+00'), array['saida'], 'E: até 59 min 59 s depois do fim');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000011', '2026-12-14 01:00:00+00'), '{}'::text[], 'E: em fim mais 60 min não há mais aviso');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000021', '2026-12-14 03:29:59+00'), '{}'::text[], 'F: 0:29:59 do dia seguinte, sem aviso de saída');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000021', '2026-12-14 03:30:00+00'), array['saida'], 'F: 0:30 do dia seguinte, aviso de saída');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000021', '2026-12-14 04:30:00+00'), '{}'::text[], 'F: uma hora depois não há mais aviso');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000031', '2026-12-13 21:50:00+00'), '{}'::text[], 'G: vínculo inativo não recebe');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000032', '2026-12-13 21:50:00+00'), '{}'::text[], 'G: vínculo sem usuário não recebe');
select is(pg_temp.avisos('61000000-0000-0000-0000-000000000033', '2026-12-13 21:50:00+00'), '{}'::text[], 'G: igreja inativa não recebe');

-- ===== tique_avisos: sem configuração (ou sem pg_net) não falha =====
select is((select count(*)::int from checkin.config_interna), 0, 'config_interna começa vazia');
select lives_ok($$select checkin.tique_avisos()$$, 'tique_avisos sem URL nem segredo não falha');
insert into checkin.config_interna (chave, valor) values ('url_enviar_avisos', 'https://exemplo.netlify.app/.netlify/functions/enviar-avisos'), ('segredo_avisos', 'segredo-de-teste');
select pg_temp.novo_item('62000000-0000-0000-0000-000000000001', 'a', '20000000-0000-0000-0000-00000000000a', now() + interval '5 minutes', now() + interval '2 hours');
select lives_ok($$select checkin.tique_avisos()$$, 'tique_avisos com aviso devido e sem pg_net utilizável não falha');

-- ===== config_interna fechada para o cliente =====
set local role authenticated;
select throws_ok($$select * from checkin.config_interna$$, '42501', null, 'authenticated não lê config_interna');
select throws_ok($$select checkin.tique_avisos()$$, '42501', null, 'authenticated não chama tique_avisos');
reset role;

-- ===== inscrições push =====
select is(has_function_privilege('authenticated', 'checkin.salvar_inscricao(text, jsonb)', 'execute'), true, 'authenticated executa salvar_inscricao');
select is(has_function_privilege('anon', 'checkin.salvar_inscricao(text, jsonb)', 'execute'), false, 'anon não executa salvar_inscricao');
select is(has_function_privilege('anon', 'checkin.remover_inscricao(text)', 'execute'), false, 'anon não executa remover_inscricao');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok($$select checkin.salvar_inscricao('https://push.exemplo.com/aparelho-1', '{"p256dh":"chave-a","auth":"auth-a"}')$$, 'Diego salva o aparelho');
select throws_ok($$insert into checkin.inscricoes_push (usuario_id, endpoint, chaves) values ('10000000-0000-0000-0000-000000000001', 'https://push.exemplo.com/direto', '{}')$$, '42501', null, 'insert direto na tabela é recusado');
select throws_ok($$select checkin.salvar_inscricao('http://push.exemplo.com/sem-https', '{"p256dh":"a","auth":"b"}')$$, '22023', null, 'endpoint sem https é recusado');
select throws_ok($$select checkin.salvar_inscricao('https://push.exemplo.com/sem-chaves', '{"p256dh":"a"}')$$, '22023', null, 'chaves sem auth são recusadas');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select is((select count(*)::int from checkin.inscricoes_push), 0, 'Elisa não vê o aparelho de Diego');
select lives_ok($$select checkin.remover_inscricao('https://push.exemplo.com/aparelho-1')$$, 'Elisa tenta remover o aparelho de Diego sem erro');
reset role;
select is((select count(*)::int from checkin.inscricoes_push where endpoint = 'https://push.exemplo.com/aparelho-1' and usuario_id = '10000000-0000-0000-0000-000000000001'), 1, 'o aparelho de Diego continua lá: não se remove endpoint alheio');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok($$select checkin.salvar_inscricao('https://push.exemplo.com/aparelho-1', '{"p256dh":"chave-b","auth":"auth-b"}')$$, '42501', null, 'outra pessoa com o endpoint mas chaves diferentes é recusada');
reset role;
select is((select usuario_id from checkin.inscricoes_push where endpoint = 'https://push.exemplo.com/aparelho-1'), '10000000-0000-0000-0000-000000000001'::uuid, 'chaves diferentes: Diego continua dono do aparelho');
select is((select chaves ->> 'p256dh' from checkin.inscricoes_push where endpoint = 'https://push.exemplo.com/aparelho-1'), 'chave-a', 'chaves diferentes: as chaves de Diego não foram trocadas');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select lives_ok($$select checkin.salvar_inscricao('https://push.exemplo.com/aparelho-1', '{"p256dh":"chave-a","auth":"auth-a"}')$$, 'Elisa entra no mesmo aparelho (mesmas chaves) e assume o endpoint');
reset role;
select is((select usuario_id from checkin.inscricoes_push where endpoint = 'https://push.exemplo.com/aparelho-1'), '10000000-0000-0000-0000-000000000002'::uuid, 'o aparelho agora é de Elisa');
select is((select chaves ->> 'p256dh' from checkin.inscricoes_push where endpoint = 'https://push.exemplo.com/aparelho-1'), 'chave-a', 'as chaves continuam as do aparelho');
select is((select count(*)::int from checkin.inscricoes_push where endpoint = 'https://push.exemplo.com/aparelho-1'), 1, 'continua um registro só por endpoint');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is((select count(*)::int from checkin.inscricoes_push), 0, 'Diego não tem mais o aparelho');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select lives_ok($$select checkin.salvar_inscricao('https://push.exemplo.com/aparelho-1', '{"p256dh":"chave-nova","auth":"auth-nova"}')$$, 'a dona atual troca as chaves do próprio aparelho (rotação)');
reset role;
select is((select chaves ->> 'p256dh' from checkin.inscricoes_push where endpoint = 'https://push.exemplo.com/aparelho-1'), 'chave-nova', 'rotação: chaves novas gravadas');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select lives_ok($$select checkin.remover_inscricao('https://push.exemplo.com/aparelho-1')$$, 'Elisa remove o próprio aparelho');
reset role;
select is((select count(*)::int from checkin.inscricoes_push where endpoint = 'https://push.exemplo.com/aparelho-1'), 0, 'aparelho removido');

set local role anon;
select throws_ok($$select checkin.salvar_inscricao('https://push.exemplo.com/anon', '{"p256dh":"a","auth":"b"}')$$, '42501', null, 'anon não salva inscrição');
select throws_ok($$select checkin.remover_inscricao('https://push.exemplo.com/anon')$$, '42501', null, 'anon não remove inscrição');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok($$select checkin.salvar_inscricao('https://push.exemplo.com/sem-usuario', '{"p256dh":"a","auth":"b"}')$$, '42501', null, 'sem usuário identificado, a função recusa');
reset role;

-- ===== service_role pede a lista; teto de 24 h nas regras =====
select is(has_function_privilege('service_role', 'checkin.avisos_a_enviar(timestamptz)', 'execute'), true, 'service_role executa avisos_a_enviar');
select is(has_function_privilege('service_role', 'checkin.virar_situacoes(timestamptz)', 'execute'), false, 'service_role não executa virar_situacoes');
select throws_ok($$insert into checkin.regras_igreja (igreja_id, fecha_min) values ('a0000000-0000-0000-0000-00000000000d', 1441)$$, '23514', null, 'fecha_min acima de 1440 é recusado');
select lives_ok($$insert into checkin.regras_igreja (igreja_id, aviso_min, abre_min, fecha_min) values ('a0000000-0000-0000-0000-00000000000d', 1440, 1440, 1440)$$, '1440 é aceito');

select * from finish();
rollback;
