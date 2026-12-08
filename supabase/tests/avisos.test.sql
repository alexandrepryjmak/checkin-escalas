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
-- Versão 2 (0014), mesmos cenários em src/shared/avisos.test.ts, com as mesmas letras:
--  J. escalado: item novo recebe enquanto o início é futuro; não com a marca preenchida, não depois do início,
--     e não quando a janela de entrada já abriu (começa em minutos: o aviso de entrada cobre).
--  K. véspera: no dia anterior, da hora da véspera (18 h padrão) até a meia-noite local; não com a marca
--     preenchida; não para item criado ou alterado menos de 12 h antes da hora da véspera; hora da véspera 20.
--  L. fuso diferente (America/Manaus, UTC-4): a véspera segue o relógio da igreja, não o de São Paulo.
--  M. aviso de entrada também para quem tocou fora do local.
--  N. reforço: do início ao fechamento, para aguardando ou fora do local, 5 min depois do aviso de entrada;
--     sem aviso de entrada enviado, sai só o de entrada.
--  O. resumo do líder: do início até 30 min depois, uma linha por evento, ministério e início (o item de
--     menor id entre os de vínculo ativo), e nunca de novo depois de gravado em resumos_lider.
-- Os cenários antigos (A a I) usam itens com aviso de escalado já enviado e criados em 01/01/2026, e
-- pg_temp.avisos não mostra o resumo do líder, que tem seus próprios testes (O).
begin;
select plan(165);

-- ===== Dados =====
insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'diego.vol@exemplo.com'),
  ('10000000-0000-0000-0000-000000000002', 'elisa.vol@exemplo.com'),
  ('10000000-0000-0000-0000-000000000003', 'fabio.vol@exemplo.com'),
  ('10000000-0000-0000-0000-000000000004', 'gina.adm@exemplo.com');

-- A: sem regras gravadas (padrão). B: fechamento 90. C: aviso 20. D: igreja inativa.
insert into checkin.igrejas (id, nome, ativa) values
  ('a0000000-0000-0000-0000-00000000000a', 'Igreja A', true),
  ('a0000000-0000-0000-0000-00000000000b', 'Igreja B', true),
  ('a0000000-0000-0000-0000-00000000000c', 'Igreja C', true),
  ('a0000000-0000-0000-0000-00000000000d', 'Igreja D', false);
-- E: fuso de Manaus (UTC-4, sem horário de verão)
insert into checkin.igrejas (id, nome, ativa, fuso) values ('a0000000-0000-0000-0000-00000000000e', 'Igreja E', true, 'America/Manaus');
insert into checkin.regras_igreja (igreja_id, fecha_min) values ('a0000000-0000-0000-0000-00000000000b', 90);
insert into checkin.regras_igreja (igreja_id, aviso_min) values ('a0000000-0000-0000-0000-00000000000c', 20);

insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  ('20000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000b', 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-00000000000c', 'a0000000-0000-0000-0000-00000000000c', 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-00000000000d', 'a0000000-0000-0000-0000-00000000000d', 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-00000000000a', 'Elisa Melo', 'elisa.vol@exemplo.com', 'voluntario', false, '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-00000000000a', 'Fabio Nunes', 'fabio.vol@exemplo.com', 'voluntario', true, null),
  ('20000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-00000000000a', 'Gina Prado', 'gina.adm@exemplo.com', 'admin', true, '10000000-0000-0000-0000-000000000004'),
  ('20000000-0000-0000-0000-00000000000e', 'a0000000-0000-0000-0000-00000000000e', 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, '10000000-0000-0000-0000-000000000001');
insert into checkin.ministerios (id, igreja_id, nome) values
  ('30000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'Louvor'),
  ('30000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000b', 'Louvor'),
  ('30000000-0000-0000-0000-00000000000c', 'a0000000-0000-0000-0000-00000000000c', 'Louvor'),
  ('30000000-0000-0000-0000-00000000000d', 'a0000000-0000-0000-0000-00000000000d', 'Louvor'),
  ('30000000-0000-0000-0000-00000000000e', 'a0000000-0000-0000-0000-00000000000e', 'Louvor');
insert into checkin.locais (id, igreja_id, nome, lat, lng) values
  ('40000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'Templo', -26.2433, -48.6384),
  ('40000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000b', 'Templo', -26.2433, -48.6384),
  ('40000000-0000-0000-0000-00000000000c', 'a0000000-0000-0000-0000-00000000000c', 'Templo', -26.2433, -48.6384),
  ('40000000-0000-0000-0000-00000000000d', 'a0000000-0000-0000-0000-00000000000d', 'Templo', -26.2433, -48.6384),
  ('40000000-0000-0000-0000-00000000000e', 'a0000000-0000-0000-0000-00000000000e', 'Templo', -3.1190, -60.0217);

-- Um evento por item (mesmo id do item): a mesma pessoa não repete evento, local e início.
-- Por padrão o item já teve o aviso de escalado e foi criado em 01/01/2026 (cenários A a I).
-- Ordem dos parâmetros opcionais: entrada, saída, aviso de entrada, aviso de saída, aviso de escalado,
-- criado em, aviso de véspera, aviso de reforço, escala alterada em.
create function pg_temp.novo_item(
  p_id uuid, p_igreja char, p_vinculo uuid, p_inicio timestamptz, p_fim timestamptz,
  p_entrada checkin.situacao_entrada default 'aguardando', p_saida checkin.situacao_saida default 'aguardando',
  p_aviso_entrada timestamptz default null, p_aviso_saida timestamptz default null,
  p_aviso_escalado timestamptz default '2026-01-01 00:00+00', p_criado timestamptz default '2026-01-01 00:00+00',
  p_aviso_vespera timestamptz default null, p_aviso_reforco timestamptz default null,
  p_alterada_em timestamptz default null
) returns void language plpgsql as $f$
declare
  g uuid := ('a0000000-0000-0000-0000-00000000000' || p_igreja)::uuid;
  m uuid := ('30000000-0000-0000-0000-00000000000' || p_igreja)::uuid;
  l uuid := ('40000000-0000-0000-0000-00000000000' || p_igreja)::uuid;
begin
  insert into checkin.eventos (id, igreja_id, nome) values (p_id, g, 'Culto ' || left(p_id::text, 8));
  insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada, saida,
                                    aviso_entrada_em, aviso_saida_em, aviso_escalado_em, criado_em, aviso_vespera_em,
                                    aviso_reforco_em, escala_alterada, escala_alterada_em)
  values (p_id, g, p_id, m, p_vinculo, l, p_inicio, p_fim, p_entrada, p_saida, p_aviso_entrada, p_aviso_saida,
          p_aviso_escalado, p_criado, p_aviso_vespera, p_aviso_reforco, p_alterada_em is not null, p_alterada_em);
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

-- Avisos pessoais do item (o resumo do líder fica de fora: ver pg_temp.resumos).
create function pg_temp.avisos(p_item uuid, p_agora timestamptz) returns text[] language sql as $$
  select coalesce(array_agg(tipo order by tipo), '{}'::text[]) from checkin.avisos_a_enviar(p_agora)
   where item_id = p_item and tipo <> 'resumo_lider'
$$;
-- Quantas linhas de resumo do líder citam o item.
create function pg_temp.resumos(p_item uuid, p_agora timestamptz) returns int language sql as $$
  select count(*)::int from checkin.avisos_a_enviar(p_agora) where item_id = p_item and tipo = 'resumo_lider'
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

-- ===== Versão 2 (0014): dados =====
-- Domingo 13/12/2026, 19h em São Paulo = 22:00 UTC. Sábado 12/12, 18h em São Paulo = 21:00 UTC.
update checkin.regras_igreja set vespera_hora = 20 where igreja_id = 'a0000000-0000-0000-0000-00000000000c';
insert into checkin.locais (id, igreja_id, nome, lat, lng) values
  ('41000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'Salão', -26.2440, -48.6390);

-- J. escalado
select pg_temp.novo_item('64000000-0000-0000-0000-000000000001', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', null, null, null, '2026-12-10 12:00+00');
select pg_temp.novo_item('64000000-0000-0000-0000-000000000002', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', null, null, '2026-12-10 12:00+00', '2026-12-10 12:00+00');
select pg_temp.novo_item('64000000-0000-0000-0000-000000000003', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 20:00+00', '2026-12-13 21:00+00', 'aguardando', 'aguardando', null, null, null, '2026-12-13 23:00+00');
-- K. véspera (igreja A, 18 h; igreja C, 20 h)
select pg_temp.novo_item('65000000-0000-0000-0000-000000000001', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', null, null, '2026-01-01 00:00+00', '2026-12-01 12:00+00');
select pg_temp.novo_item('65000000-0000-0000-0000-000000000002', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', null, null, '2026-01-01 00:00+00', '2026-12-01 12:00+00', '2026-12-12 21:00+00');
select pg_temp.novo_item('65000000-0000-0000-0000-000000000003', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', null, null, '2026-01-01 00:00+00', '2026-12-12 10:00+00');
select pg_temp.novo_item('65000000-0000-0000-0000-000000000004', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', null, null, '2026-01-01 00:00+00', '2026-12-12 09:00+00');
select pg_temp.novo_item('65000000-0000-0000-0000-000000000005', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', null, null, '2026-01-01 00:00+00', '2026-12-01 12:00+00', null, null, '2026-12-12 15:00+00');
select pg_temp.novo_item('65000000-0000-0000-0000-000000000006', 'c', '20000000-0000-0000-0000-00000000000c', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', null, null, '2026-01-01 00:00+00', '2026-12-01 12:00+00');
-- L. fuso de Manaus: 19h locais de 13/12 = 23:00 UTC
select pg_temp.novo_item('66000000-0000-0000-0000-000000000001', 'e', '20000000-0000-0000-0000-00000000000e', '2026-12-13 23:00+00', '2026-12-14 01:00+00', 'aguardando', 'aguardando', null, null, '2026-01-01 00:00+00', '2026-12-01 12:00+00');
-- M. entrada para quem tocou fora do local
select pg_temp.novo_item('67000000-0000-0000-0000-000000000001', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'fora_do_local');
-- N. reforço
select pg_temp.novo_item('68000000-0000-0000-0000-000000000001', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', '2026-12-13 21:50+00');
select pg_temp.novo_item('68000000-0000-0000-0000-000000000002', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', '2026-12-13 21:50+00', null, '2026-01-01 00:00+00', '2026-01-01 00:00+00', null, '2026-12-13 22:00+00');
select pg_temp.novo_item('68000000-0000-0000-0000-000000000003', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'fora_do_local', 'aguardando', '2026-12-13 21:50+00');
select pg_temp.novo_item('68000000-0000-0000-0000-000000000004', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'presente', 'aguardando', '2026-12-13 21:50+00');
select pg_temp.novo_item('68000000-0000-0000-0000-000000000005', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', '2026-12-13 21:58+00');
select pg_temp.novo_item('68000000-0000-0000-0000-000000000006', 'a', '20000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00');
-- O. resumo do líder: um evento, um ministério, um início, três pessoas (uma com vínculo inativo)
insert into checkin.eventos (id, igreja_id, nome) values
  ('69000000-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-00000000000a', 'Culto da família'),
  ('69000000-0000-0000-0000-00000000000d', 'a0000000-0000-0000-0000-00000000000d', 'Culto da família');
insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada, aviso_escalado_em) values
  ('69000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', '69000000-0000-0000-0000-000000000000', '30000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', '2026-12-01 12:00+00'),
  ('69000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', '69000000-0000-0000-0000-000000000000', '30000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'presente', '2026-12-01 12:00+00'),
  ('69000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-00000000000a', '69000000-0000-0000-0000-000000000000', '30000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', '2026-12-01 12:00+00'),
  ('69000000-0000-0000-0000-0000000000d1', 'a0000000-0000-0000-0000-00000000000d', '69000000-0000-0000-0000-00000000000d', '30000000-0000-0000-0000-00000000000d', '20000000-0000-0000-0000-00000000000d', '40000000-0000-0000-0000-00000000000d', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', '2026-12-01 12:00+00');

-- ===== J. escalado =====
select is(pg_temp.avisos('64000000-0000-0000-0000-000000000001', '2026-12-12 13:00+00'), array['escalado'], 'J: item novo recebe o aviso de escalado');
select is(pg_temp.avisos('64000000-0000-0000-0000-000000000001', '2026-12-13 21:49:59+00'), array['escalado'], 'J: um segundo antes de a janela de entrada abrir ainda é escalado');
select is(pg_temp.avisos('64000000-0000-0000-0000-000000000001', '2026-12-13 21:50:00+00'), array['entrada'], 'J: começa em minutos (janela de entrada aberta): só o aviso de entrada');
select is(pg_temp.avisos('64000000-0000-0000-0000-000000000001', '2026-12-13 22:00:01+00'), array['entrada'], 'J: depois do início não há aviso de escalado');
select is(pg_temp.avisos('64000000-0000-0000-0000-000000000002', '2026-12-12 13:00+00'), '{}'::text[], 'J: com aviso_escalado_em preenchido não recebe de novo');
select is(pg_temp.avisos('64000000-0000-0000-0000-000000000003', '2026-12-13 23:00+00'), '{}'::text[], 'J: item criado para um horário que já passou não recebe nada');

-- ===== K. véspera =====
select is(pg_temp.avisos('65000000-0000-0000-0000-000000000001', '2026-12-12 20:59:59+00'), '{}'::text[], 'K: véspera, 17:59:59 locais não');
select is(pg_temp.avisos('65000000-0000-0000-0000-000000000001', '2026-12-12 21:00:00+00'), array['vespera'], 'K: véspera, 18:00 locais sim');
select is(pg_temp.avisos('65000000-0000-0000-0000-000000000001', '2026-12-13 02:59:59+00'), array['vespera'], 'K: véspera, 23:59:59 locais ainda sim');
select is(pg_temp.avisos('65000000-0000-0000-0000-000000000001', '2026-12-13 03:00:00+00'), '{}'::text[], 'K: no próprio dia não há véspera');
select is(pg_temp.avisos('65000000-0000-0000-0000-000000000002', '2026-12-12 22:00+00'), '{}'::text[], 'K: com aviso_vespera_em preenchido não recebe de novo');
select is(pg_temp.avisos('65000000-0000-0000-0000-000000000003', '2026-12-12 21:00+00'), '{}'::text[], 'K: criado 11 h antes da hora da véspera: não recebe às 18:00');
select is(pg_temp.avisos('65000000-0000-0000-0000-000000000003', '2026-12-13 01:00+00'), '{}'::text[], 'K: criado 11 h antes da hora da véspera: não recebe mais tarde');
select is(pg_temp.avisos('65000000-0000-0000-0000-000000000004', '2026-12-12 21:00+00'), array['vespera'], 'K: criado exatamente 12 h antes da hora da véspera: recebe');
select is(pg_temp.avisos('65000000-0000-0000-0000-000000000005', '2026-12-12 21:00+00'), '{}'::text[], 'K: alterado há menos de 12 h: não recebe');
select is(pg_temp.avisos('65000000-0000-0000-0000-000000000006', '2026-12-12 22:59:59+00'), '{}'::text[], 'K: hora da véspera 20: 19:59:59 não');
select is(pg_temp.avisos('65000000-0000-0000-0000-000000000006', '2026-12-12 23:00:00+00'), array['vespera'], 'K: hora da véspera 20: 20:00 sim');

-- ===== L. fuso de Manaus =====
select is(pg_temp.avisos('66000000-0000-0000-0000-000000000001', '2026-12-12 21:00:00+00'), '{}'::text[], 'L: 18h em São Paulo é 17h em Manaus: ainda não');
select is(pg_temp.avisos('66000000-0000-0000-0000-000000000001', '2026-12-12 21:59:59+00'), '{}'::text[], 'L: 17:59:59 em Manaus: ainda não');
select is(pg_temp.avisos('66000000-0000-0000-0000-000000000001', '2026-12-12 22:00:00+00'), array['vespera'], 'L: 18:00 em Manaus: sim');
select is(pg_temp.avisos('66000000-0000-0000-0000-000000000001', '2026-12-13 03:30:00+00'), array['vespera'], 'L: já é domingo em São Paulo, mas 23:30 de sábado em Manaus: sim');
select is(pg_temp.avisos('66000000-0000-0000-0000-000000000001', '2026-12-13 04:00:00+00'), '{}'::text[], 'L: meia-noite em Manaus: não');

-- ===== M. entrada para quem tocou fora do local =====
select is(pg_temp.avisos('67000000-0000-0000-0000-000000000001', '2026-12-13 21:50+00'), array['entrada'], 'M: fora do local sem aviso de entrada recebe');

-- ===== N. reforço =====
select is(pg_temp.avisos('68000000-0000-0000-0000-000000000001', '2026-12-13 21:59:59+00'), '{}'::text[], 'N: antes do início não há reforço');
select is(pg_temp.avisos('68000000-0000-0000-0000-000000000001', '2026-12-13 22:00:00+00'), array['reforco'], 'N: no início, reforço');
select is(pg_temp.avisos('68000000-0000-0000-0000-000000000001', '2026-12-13 23:00:00+00'), array['reforco'], 'N: no fechamento, ainda reforço');
select is(pg_temp.avisos('68000000-0000-0000-0000-000000000001', '2026-12-13 23:00:01+00'), '{}'::text[], 'N: depois do fechamento, não');
select is(pg_temp.avisos('68000000-0000-0000-0000-000000000002', '2026-12-13 22:10+00'), '{}'::text[], 'N: com aviso_reforco_em preenchido não recebe de novo');
select is(pg_temp.avisos('68000000-0000-0000-0000-000000000003', '2026-12-13 22:00+00'), array['reforco'], 'N: fora do local também recebe reforço');
select is(pg_temp.avisos('68000000-0000-0000-0000-000000000004', '2026-12-13 22:00+00'), '{}'::text[], 'N: quem já chegou não recebe reforço');
select is(pg_temp.avisos('68000000-0000-0000-0000-000000000005', '2026-12-13 22:02:59+00'), '{}'::text[], 'N: aviso de entrada há menos de 5 min: ainda não');
select is(pg_temp.avisos('68000000-0000-0000-0000-000000000005', '2026-12-13 22:03:00+00'), array['reforco'], 'N: aviso de entrada há 5 min: reforço');
select is(pg_temp.avisos('68000000-0000-0000-0000-000000000006', '2026-12-13 22:00+00'), array['entrada'], 'N: sem aviso de entrada enviado, sai só o de entrada');

-- ===== O. resumo do líder =====
select is(pg_temp.resumos('69000000-0000-0000-0000-000000000002', '2026-12-13 21:59:59+00'), 0, 'O: antes do início não há resumo');
select is(pg_temp.resumos('69000000-0000-0000-0000-000000000002', '2026-12-13 22:00:00+00'), 1, 'O: no início, um resumo pelo item de menor id com vínculo ativo');
select is(pg_temp.resumos('69000000-0000-0000-0000-000000000002', '2026-12-13 22:30:00+00'), 1, 'O: 30 min depois do início ainda sai');
select is(pg_temp.resumos('69000000-0000-0000-0000-000000000002', '2026-12-13 22:30:01+00'), 0, 'O: depois de 30 min, não');
select is((select count(*)::int from checkin.avisos_a_enviar('2026-12-13 22:00+00')
            where tipo = 'resumo_lider' and item_id in ('69000000-0000-0000-0000-000000000001', '69000000-0000-0000-0000-000000000003')), 0,
          'O: uma linha só por evento, ministério e início');
select is((select ministerio_id from checkin.avisos_a_enviar('2026-12-13 22:00+00')
            where tipo = 'resumo_lider' and item_id = '69000000-0000-0000-0000-000000000002'), '30000000-0000-0000-0000-00000000000a'::uuid,
          'O: a linha traz o ministério');
select is(pg_temp.resumos('69000000-0000-0000-0000-0000000000d1', '2026-12-13 22:00+00'), 0, 'O: igreja inativa não tem resumo');
insert into checkin.resumos_lider (igreja_id, evento_id, ministerio_id, inicio, enviado_em) values
  ('a0000000-0000-0000-0000-00000000000a', '69000000-0000-0000-0000-000000000000', '30000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', '2026-12-13 22:00+00');
select is(pg_temp.resumos('69000000-0000-0000-0000-000000000002', '2026-12-13 22:10+00'), 0, 'O: depois de gravado em resumos_lider, não sai de novo');
select throws_ok($$insert into checkin.resumos_lider (igreja_id, evento_id, ministerio_id, inicio, enviado_em) values
  ('a0000000-0000-0000-0000-00000000000a', '69000000-0000-0000-0000-000000000000', '30000000-0000-0000-0000-00000000000a', '2026-12-13 22:00+00', now())$$,
  '23505', null, 'resumos_lider: um por evento, ministério e início');

-- ===== resumos_lider fechada para o cliente =====
select is(has_table_privilege('anon', 'checkin.resumos_lider', 'select'), false, 'anon não lê resumos_lider');
select is(has_table_privilege('authenticated', 'checkin.resumos_lider', 'select'), false, 'authenticated não lê resumos_lider');
select is(has_table_privilege('authenticated', 'checkin.resumos_lider', 'insert'), false, 'authenticated não grava resumos_lider');
select is(has_table_privilege('service_role', 'checkin.resumos_lider', 'insert'), true, 'service_role grava resumos_lider');
select is((select relrowsecurity from pg_class where oid = 'checkin.resumos_lider'::regclass), true, 'resumos_lider tem segurança por linha ligada');

-- ===== Gatilho: mudança de horário ou local em item futuro reinicia os avisos =====
select pg_temp.novo_item('6a000000-0000-0000-0000-000000000001', 'a', '20000000-0000-0000-0000-00000000000a', now() + interval '3 days', now() + interval '3 days 2 hours', 'aguardando', 'aguardando', now(), now(), now(), '2026-01-01 00:00+00', now(), now());
select pg_temp.novo_item('6a000000-0000-0000-0000-000000000002', 'a', '20000000-0000-0000-0000-00000000000a', now() - interval '2 hours', now() + interval '1 hour', 'aguardando', 'aguardando', now(), null, now(), '2026-01-01 00:00+00', now(), now());
select pg_temp.novo_item('6a000000-0000-0000-0000-000000000003', 'a', '20000000-0000-0000-0000-00000000000a', now() + interval '4 days', now() + interval '4 days 2 hours', 'aguardando', 'aguardando', now(), null, now(), '2026-01-01 00:00+00', now(), now());
select pg_temp.novo_item('6a000000-0000-0000-0000-000000000004', 'a', '20000000-0000-0000-0000-00000000000a', now() + interval '5 days', now() + interval '5 days 2 hours', 'aguardando', 'aguardando', null, null, now());

create function pg_temp.marcas(p_item uuid) returns text language sql as $$
  select concat_ws(',', (aviso_escalado_em is not null)::text, (aviso_vespera_em is not null)::text,
                   (aviso_entrada_em is not null)::text, (aviso_reforco_em is not null)::text,
                   (aviso_saida_em is not null)::text, escala_alterada::text, (escala_alterada_em is not null)::text)
    from checkin.itens_escala where id = p_item
$$;

update checkin.itens_escala set inicio = inicio where id = '6a000000-0000-0000-0000-000000000001';
select is(pg_temp.marcas('6a000000-0000-0000-0000-000000000001'), 'true,true,true,true,true,false,false', 'gatilho: gravar o mesmo início não reinicia nada');
update checkin.itens_escala set vinculo_id = '20000000-0000-0000-0000-0000000000a2' where id = '6a000000-0000-0000-0000-000000000001';
select is(pg_temp.marcas('6a000000-0000-0000-0000-000000000001'), 'true,true,true,true,true,false,false', 'gatilho: trocar só a pessoa não reinicia os avisos');
update checkin.itens_escala set inicio = inicio + interval '1 hour' where id = '6a000000-0000-0000-0000-000000000001';
select is(pg_temp.marcas('6a000000-0000-0000-0000-000000000001'), 'false,false,false,false,true,true,true', 'gatilho: novo início zera escalado, véspera, entrada e reforço, e marca a escala como alterada');
update checkin.itens_escala set fim = fim + interval '1 hour' where id = '6a000000-0000-0000-0000-000000000002';
select is(pg_temp.marcas('6a000000-0000-0000-0000-000000000002'), 'true,true,true,true,false,false,false', 'gatilho: item que já começou não é reiniciado');
update checkin.itens_escala set local_id = '41000000-0000-0000-0000-00000000000a' where id = '6a000000-0000-0000-0000-000000000004';
select is(pg_temp.marcas('6a000000-0000-0000-0000-000000000004'), 'false,false,false,false,false,true,true', 'gatilho: novo local também reinicia');

-- o administrador muda o horário pelo app: os gatilhos de trava não barram a reinicialização
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select lives_ok($$update checkin.itens_escala set fim = fim + interval '30 minutes' where id = '6a000000-0000-0000-0000-000000000003'$$, 'o administrador muda o fim de um item futuro');
select throws_ok($$update checkin.itens_escala set aviso_escalado_em = null where id = '6a000000-0000-0000-0000-000000000004'$$, '42501', null, 'o cliente não mexe nas marcas de aviso');
select throws_ok($$update checkin.itens_escala set escala_alterada = false where id = '6a000000-0000-0000-0000-000000000004'$$, '42501', null, 'o cliente não mexe na marca de escala alterada');
reset role;
select is(pg_temp.marcas('6a000000-0000-0000-0000-000000000003'), 'false,false,false,false,false,true,true', 'mudança feita pelo administrador também reinicia os avisos');

-- ===== Hora da véspera =====
select throws_ok($$update checkin.regras_igreja set vespera_hora = 24 where igreja_id = 'a0000000-0000-0000-0000-00000000000c'$$, '23514', null, 'vespera_hora 24 é recusada');
select throws_ok($$update checkin.regras_igreja set vespera_hora = -1 where igreja_id = 'a0000000-0000-0000-0000-00000000000c'$$, '23514', null, 'vespera_hora negativa é recusada');
select lives_ok($$update checkin.regras_igreja set vespera_hora = 23 where igreja_id = 'a0000000-0000-0000-0000-00000000000c'$$, 'vespera_hora 23 é aceita');
select is((select vespera_hora::int from checkin.regras_igreja where igreja_id = 'a0000000-0000-0000-0000-00000000000b'), 18, 'vespera_hora padrão é 18');

-- ===== Recorte por data e fuso inválido =====
-- Igreja E (Manaus) passa a ter fechamento de 24 h: o aviso de entrada de um item de 1 h ainda sai 20 h depois
-- do início (o recorte de itens antigos na função não pode cortar esse caso).
insert into checkin.regras_igreja (igreja_id, abre_min, fecha_min) values ('a0000000-0000-0000-0000-00000000000e', 1440, 1440);
select pg_temp.novo_item('6b000000-0000-0000-0000-000000000001', 'e', '20000000-0000-0000-0000-00000000000e', '2026-12-20 23:00+00', '2026-12-21 00:00+00');
select is(pg_temp.avisos('6b000000-0000-0000-0000-000000000001', '2026-12-21 19:00+00'), array['entrada'], 'recorte: fechamento de 24 h, 20 h depois do início ainda há aviso de entrada');
select is(pg_temp.avisos('6b000000-0000-0000-0000-000000000001', '2026-12-21 23:00:01+00'), '{}'::text[], 'recorte: depois das 24 h, não');
-- Igreja F com fuso inválido (gravado direto no banco): vale como São Paulo, igual ao notificador.
-- valor antigo inválido: o gatilho da 0016 recusaria a gravação, então ele fica desligado só nesta linha
alter table checkin.igrejas disable trigger igrejas_validar_fuso;
insert into checkin.igrejas (id, nome, ativa, fuso) values ('a0000000-0000-0000-0000-00000000000f', 'Igreja F', true, 'Lugar/Inexistente');
alter table checkin.igrejas enable trigger igrejas_validar_fuso;
insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  ('20000000-0000-0000-0000-00000000000f', 'a0000000-0000-0000-0000-00000000000f', 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, '10000000-0000-0000-0000-000000000001');
insert into checkin.ministerios (id, igreja_id, nome) values ('30000000-0000-0000-0000-00000000000f', 'a0000000-0000-0000-0000-00000000000f', 'Louvor');
insert into checkin.locais (id, igreja_id, nome, lat, lng) values ('40000000-0000-0000-0000-00000000000f', 'a0000000-0000-0000-0000-00000000000f', 'Templo', -26.2433, -48.6384);
select pg_temp.novo_item('6b000000-0000-0000-0000-000000000002', 'f', '20000000-0000-0000-0000-00000000000f', '2026-12-13 22:00+00', '2026-12-14 00:00+00', 'aguardando', 'aguardando', null, null, '2026-01-01 00:00+00', '2026-12-01 12:00+00');
select is(pg_temp.avisos('6b000000-0000-0000-0000-000000000002', '2026-12-12 20:59:59+00'), '{}'::text[], 'fuso inválido: 17:59:59 em São Paulo, não');
select is(pg_temp.avisos('6b000000-0000-0000-0000-000000000002', '2026-12-12 21:00:00+00'), array['vespera'], 'fuso inválido vale como São Paulo: 18:00, véspera');

-- ===== Aviso de teste: intervalo mínimo de 30 s por usuário (coluna inscricoes_push.ultimo_teste_em) =====
insert into checkin.inscricoes_push (usuario_id, endpoint, chaves) values
  ('10000000-0000-0000-0000-000000000003', 'https://push.exemplo.com/fabio-1', '{"p256dh":"a","auth":"b"}'),
  ('10000000-0000-0000-0000-000000000003', 'https://push.exemplo.com/fabio-2', '{"p256dh":"c","auth":"d"}'),
  ('10000000-0000-0000-0000-000000000004', 'https://push.exemplo.com/gina-1', '{"p256dh":"e","auth":"f"}');
select is(has_function_privilege('service_role', 'checkin.marcar_aviso_teste(uuid, timestamptz)', 'execute'), true, 'service_role marca o aviso de teste');
select is(has_function_privilege('authenticated', 'checkin.marcar_aviso_teste(uuid, timestamptz)', 'execute'), false, 'authenticated não marca o aviso de teste');
select is(has_function_privilege('anon', 'checkin.marcar_aviso_teste(uuid, timestamptz)', 'execute'), false, 'anon não marca o aviso de teste');
select is(has_column_privilege('authenticated', 'checkin.inscricoes_push', 'ultimo_teste_em', 'update'), false, 'o cliente não muda ultimo_teste_em');
select is(checkin.marcar_aviso_teste('10000000-0000-0000-0000-000000000003', '2026-12-13 12:00:00+00'), 0, 'primeiro teste: liberado');
select is((select count(*)::int from checkin.inscricoes_push where usuario_id = '10000000-0000-0000-0000-000000000003' and ultimo_teste_em = '2026-12-13 12:00:00+00'), 2, 'a marca vai para todos os aparelhos da pessoa');
select is(checkin.marcar_aviso_teste('10000000-0000-0000-0000-000000000003', '2026-12-13 12:00:10+00'), 20, '10 s depois: faltam 20 s');
select is(checkin.marcar_aviso_teste('10000000-0000-0000-0000-000000000003', '2026-12-13 12:00:29.5+00'), 1, '29,5 s depois: falta 1 s (arredonda para cima)');
select is(checkin.marcar_aviso_teste('10000000-0000-0000-0000-000000000004', '2026-12-13 12:00:10+00'), 0, 'outra pessoa não é afetada');
select is(checkin.marcar_aviso_teste('10000000-0000-0000-0000-000000000003', '2026-12-13 12:00:30+00'), 0, '30 s depois: liberado de novo');
select is(checkin.marcar_aviso_teste('10000000-0000-0000-0000-000000000002', '2026-12-13 12:00:30+00'), 0, 'quem não tem aparelho: liberado (não há para quem mandar)');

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
