-- Guarda de dados: a limpeza diária apaga o que passou do prazo de cada igreja e só isso.
-- Igreja A = guarda 12 meses; B = 6 meses; C = sem linha de regras (vale 12); D = inativa, 12 meses.
-- Todos os nomes são inventados. As datas são relativas a now() (constante dentro da transação),
-- e o corte é calculado em UTC, igual à função.
begin;
select plan(43);

create function pg_temp.u(prefixo text, n int) returns uuid language sql immutable as
  $$ select format('%s0000000-0000-0000-0000-%s', prefixo, lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.corte(meses int) returns timestamptz language sql stable as
  $$ select ((now() at time zone 'UTC') - make_interval(months => meses)) at time zone 'UTC' $$;
-- item que já terminou, com entrada (e saída, se p_regs = 2) registradas
create function pg_temp.item(p_n int, p_igreja int, p_evento int, p_fim timestamptz, p_regs int) returns void language plpgsql as $$
begin
  insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada)
  values (pg_temp.u('6', p_n), pg_temp.u('a', p_igreja), pg_temp.u('5', p_evento), pg_temp.u('3', p_igreja), pg_temp.u('2', p_igreja), pg_temp.u('4', p_igreja),
          p_fim - interval '2 hours', p_fim, 'presente');
  if p_regs >= 1 then
    insert into checkin.registros (igreja_id, item_id, tipo, situacao, em) values (pg_temp.u('a', p_igreja), pg_temp.u('6', p_n), 'entrada', 'presente', p_fim - interval '2 hours');
  end if;
  if p_regs >= 2 then
    insert into checkin.registros (igreja_id, item_id, tipo, situacao, em) values (pg_temp.u('a', p_igreja), pg_temp.u('6', p_n), 'saida', 'confirmada', p_fim);
  end if;
end $$;

-- ===== Dados =====
insert into auth.users (id, email) values
  (pg_temp.u('1', 1), 'ana.admin@exemplo.com'),     -- admin A
  (pg_temp.u('1', 2), 'diego.vol@exemplo.com'),     -- voluntário A, vai revogar o termo
  (pg_temp.u('1', 9), 'dono@plataforma.com');
insert into checkin.donos_plataforma (email) values ('dono@plataforma.com');

insert into checkin.igrejas (id, nome, ativa) values
  (pg_temp.u('a', 1), 'Igreja A', true), (pg_temp.u('a', 2), 'Igreja B', true), (pg_temp.u('a', 3), 'Igreja C', true), (pg_temp.u('a', 4), 'Igreja D', false);
insert into checkin.regras_igreja (igreja_id, guarda_meses) values
  (pg_temp.u('a', 1), 12), (pg_temp.u('a', 2), 6), (pg_temp.u('a', 4), 12);   -- C fica sem regras

-- um vínculo, um ministério e um local por igreja (o vínculo da igreja A é o do Diego)
insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  (pg_temp.u('2', 1), pg_temp.u('a', 1), 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, pg_temp.u('1', 2)),
  (pg_temp.u('2', 2), pg_temp.u('a', 2), 'Hugo Alves', 'hugo.vol@exemplo.com', 'voluntario', true, null),
  (pg_temp.u('2', 3), pg_temp.u('a', 3), 'Iara Costa', 'iara.vol@exemplo.com', 'voluntario', true, null),
  (pg_temp.u('2', 4), pg_temp.u('a', 4), 'João Prado', 'joao.vol@exemplo.com', 'voluntario', true, null),
  (pg_temp.u('2', 9), pg_temp.u('a', 1), 'Ana Souza', 'ana.admin@exemplo.com', 'admin', true, pg_temp.u('1', 1));
insert into checkin.ministerios (id, igreja_id, nome)
  select pg_temp.u('3', n), pg_temp.u('a', n), 'Louvor ' || n from generate_series(1, 4) n;
insert into checkin.locais (id, igreja_id, nome, lat, lng)
  select pg_temp.u('4', n), pg_temp.u('a', n), 'Templo ' || n, -26.2433, -48.6384 from generate_series(1, 4) n;

-- eventos: 1 a 4 (A), 5 e 6 (B), 7 e 8 (C), 9 (D)
insert into checkin.eventos (id, igreja_id, nome, criado_em) values
  (pg_temp.u('5', 1), pg_temp.u('a', 1), 'EvA1 antigo, só itens vencidos', now() - interval '14 months'),
  (pg_temp.u('5', 2), pg_temp.u('a', 1), 'EvA2 antigo, com itens guardados', now() - interval '14 months'),
  (pg_temp.u('5', 3), pg_temp.u('a', 1), 'EvA3 recente, sem itens', now() - interval '1 month'),
  (pg_temp.u('5', 4), pg_temp.u('a', 1), 'EvA4 antigo, sem itens', now() - interval '14 months'),
  (pg_temp.u('5', 5), pg_temp.u('a', 2), 'EvB1 antigo, só itens vencidos', now() - interval '8 months'),
  (pg_temp.u('5', 6), pg_temp.u('a', 2), 'EvB2 antigo, com item guardado', now() - interval '8 months'),
  (pg_temp.u('5', 7), pg_temp.u('a', 3), 'EvC1 antigo, só itens vencidos', now() - interval '14 months'),
  (pg_temp.u('5', 8), pg_temp.u('a', 3), 'EvC2 antigo, com item guardado', now() - interval '14 months'),
  (pg_temp.u('5', 9), pg_temp.u('a', 4), 'EvD1 antigo, só itens vencidos', now() - interval '14 months');

-- itens (n, igreja, evento, fim, registros). Ao = 1 dia antes do corte, Ae = exatamente no corte, Ak = 1 dia depois.
select pg_temp.item(11, 1, 1, pg_temp.corte(12) - interval '1 day', 2);   -- Ao: apagado, com 2 registros
select pg_temp.item(12, 1, 2, pg_temp.corte(12), 0);                      -- Ae: no corte exato, fica
select pg_temp.item(13, 1, 2, pg_temp.corte(12) + interval '1 day', 1);   -- Ak: fica, com 1 registro
select pg_temp.item(14, 1, 2, now() - interval '7 months', 1);            -- A7: 7 meses, fica na igreja de 12
select pg_temp.item(21, 2, 5, pg_temp.corte(6) - interval '1 day', 1);    -- Bo: apagado
select pg_temp.item(22, 2, 5, now() - interval '7 months', 1);            -- B7: 7 meses, apagado na igreja de 6
select pg_temp.item(23, 2, 6, pg_temp.corte(6) + interval '1 day', 1);    -- Bk: fica
select pg_temp.item(31, 3, 7, pg_temp.corte(12) - interval '1 day', 1);   -- Co: sem regras vale 12, apagado
select pg_temp.item(32, 3, 8, pg_temp.corte(12) + interval '1 day', 1);   -- Ck: fica
select pg_temp.item(41, 4, 9, pg_temp.corte(12) - interval '1 day', 0);   -- Do: igreja inativa também é limpa

insert into checkin.log_acoes (igreja_id, acao, alvo, em) values
  (pg_temp.u('a', 1), 'log A velho', 'x', now() - interval '13 months'),
  (pg_temp.u('a', 1), 'log A recente', 'x', now() - interval '1 month'),
  (pg_temp.u('a', 2), 'log B velho', 'x', now() - interval '7 months'),
  (pg_temp.u('a', 2), 'log B recente', 'x', now() - interval '5 months');

insert into checkin.aceites_termo (usuario_id, igreja_id, versao, aceito_em, revogado_em) values
  (pg_temp.u('1', 2), pg_temp.u('a', 1), '2026-12-v1', now() - interval '20 months', now() - interval '14 months'),
  (pg_temp.u('1', 2), pg_temp.u('a', 1), '2026-12-v1', now() - interval '1 month', null);
-- ===== fim dos dados =====

-- ===== Privilégios =====
select is(pg_get_function_result('checkin.limpar_registros(timestamptz)'::regprocedure), 'integer', 'limpar_registros devolve inteiro');
select is(has_function_privilege('authenticated', 'checkin.limpar_registros(timestamptz)', 'execute'), false, 'authenticated não executa limpar_registros');
select is(has_function_privilege('anon', 'checkin.limpar_registros(timestamptz)', 'execute'), false, 'anon não executa limpar_registros');
select is(has_function_privilege('public', 'checkin.limpar_registros(timestamptz)', 'execute'), false, 'PUBLIC não executa limpar_registros');
select is(has_function_privilege('service_role', 'checkin.limpar_registros(timestamptz)', 'execute'), true, 'service_role executa limpar_registros');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","email":"ana.admin@exemplo.com","role":"authenticated"}', true);
select throws_ok($$select checkin.limpar_registros()$$, '42501', null, 'administrador de igreja não chama limpar_registros');
select throws_ok($$select checkin.limpar_registros(now() + interval '10 years')$$, '42501', null, 'administrador não chama limpar_registros com outra data');
-- sem a exceção da rotina, o gatilho barraria: o cliente não apaga item que já começou
select throws_ok($$delete from checkin.itens_escala where id = '60000000-0000-0000-0000-000000000011'$$, '42501', null, 'o cliente continua barrado ao apagar item que já começou');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000009","email":"dono@plataforma.com","role":"authenticated"}', true);
select throws_ok($$select checkin.limpar_registros()$$, '42501', null, 'o dono da plataforma não chama limpar_registros');
reset role;
set local role anon;
select throws_ok($$select checkin.limpar_registros()$$, '42501', null, 'anon não chama limpar_registros');
reset role;

-- ===== Revogar o termo não apaga histórico =====
select is((select count(*)::int from checkin.itens_escala where vinculo_id = pg_temp.u('2', 1)), 4, 'antes: Diego tem 4 itens');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","email":"diego.vol@exemplo.com","role":"authenticated"}', true);
select lives_ok($$update checkin.aceites_termo set revogado_em = now() where usuario_id = auth.uid() and revogado_em is null$$, 'Diego revoga o termo');
reset role;
select is((select count(*)::int from checkin.itens_escala where vinculo_id = pg_temp.u('2', 1)), 4, 'revogar o termo não apagou escala');
select is((select count(*)::int from checkin.registros where igreja_id = pg_temp.u('a', 1)), 4, 'revogar o termo não apagou registro');
select is((select count(*)::int from checkin.aceites_termo where revogado_em is not null), 2, 'os dois aceites ficam, agora os dois revogados');

-- ===== Limpeza como a service_role (a rotina passa pelos gatilhos de proteção) =====
select is((select count(*)::int from checkin.itens_escala), 10, 'antes da limpeza: 10 itens');
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select is(checkin.limpar_registros(), 17, 'primeira limpeza apaga 17 linhas (5 registros, 5 itens, 5 eventos, 2 registros de ações)');
reset role;

select results_eq($$select id from checkin.itens_escala order by id$$,
  $$values (pg_temp.u('6', 12)), (pg_temp.u('6', 13)), (pg_temp.u('6', 14)), (pg_temp.u('6', 23)), (pg_temp.u('6', 32))$$,
  'ficam o item no corte exato, o de 1 dia depois, o de 7 meses (guarda 12), o de B depois do corte e o de C depois do corte');
select is((select count(*)::int from checkin.itens_escala where id = pg_temp.u('6', 11)), 0, 'A: item que terminou 1 dia antes do corte foi apagado');
select is((select count(*)::int from checkin.itens_escala where id = pg_temp.u('6', 12)), 1, 'A: item que terminou exatamente no corte fica');
select is((select count(*)::int from checkin.itens_escala where id = pg_temp.u('6', 13)), 1, 'A: item que terminou 1 dia depois do corte fica');
select is((select count(*)::int from checkin.itens_escala where id = pg_temp.u('6', 14)), 1, 'A (12 meses): item de 7 meses fica');
select is((select count(*)::int from checkin.itens_escala where id = pg_temp.u('6', 21)), 0, 'B (6 meses): item de 1 dia antes do corte foi apagado');
select is((select count(*)::int from checkin.itens_escala where id = pg_temp.u('6', 22)), 0, 'B (6 meses): item de 7 meses foi apagado');
select is((select count(*)::int from checkin.itens_escala where id = pg_temp.u('6', 23)), 1, 'B: item de 1 dia depois do corte fica');
select is((select count(*)::int from checkin.itens_escala where id = pg_temp.u('6', 31)), 0, 'C (sem regras, vale 12): item antigo foi apagado');
select is((select count(*)::int from checkin.itens_escala where id = pg_temp.u('6', 32)), 1, 'C: item de 1 dia depois do corte fica');
select is((select count(*)::int from checkin.itens_escala where id = pg_temp.u('6', 41)), 0, 'D (inativa): item antigo também foi apagado');

select results_eq($$select item_id, tipo from checkin.registros order by item_id$$,
  $$values (pg_temp.u('6', 13), 'entrada'::text), (pg_temp.u('6', 14), 'entrada'::text), (pg_temp.u('6', 23), 'entrada'::text), (pg_temp.u('6', 32), 'entrada'::text)$$,
  'os registros dos itens apagados sumiram e os dos itens guardados ficam');
select results_eq($$select id from checkin.eventos order by id$$,
  $$values (pg_temp.u('5', 2)), (pg_temp.u('5', 3)), (pg_temp.u('5', 6)), (pg_temp.u('5', 8))$$,
  'ficam o evento com itens guardados, o recente sem itens e os de B e C com itens guardados');
select is((select count(*)::int from checkin.eventos where id = pg_temp.u('5', 4)), 0, 'evento antigo que nunca teve itens foi apagado');
select results_eq($$select acao from checkin.log_acoes order by acao$$,
  $$values ('log A recente'::text), ('log B recente'::text)$$, 'registros de ações antigos foram apagados e os recentes ficam');

-- ===== O que a rotina nunca toca =====
select is((select count(*)::int from checkin.vinculos), 5, 'nenhum vínculo foi apagado');
select is((select count(*)::int from checkin.aceites_termo), 2, 'nenhum aceite de termo foi apagado');
select is((select count(*)::int from checkin.locais), 4, 'nenhum local foi apagado');
select is((select count(*)::int from checkin.ministerios), 4, 'nenhum ministério foi apagado');
select is((select count(*)::int from checkin.igrejas), 4, 'nenhuma igreja foi apagada');
select is((select count(*)::int from checkin.regras_igreja), 3, 'nenhuma regra foi apagada');

-- ===== Rodar de novo não apaga nada =====
select is(checkin.limpar_registros(), 0, 'a segunda limpeza seguida não apaga nada (como dono do banco)');

-- ===== Data de referência explícita =====
select set_config('t.esperado', (
  (select count(*) from checkin.itens_escala) + (select count(*) from checkin.registros)
  + (select count(*) from checkin.eventos) + (select count(*) from checkin.log_acoes))::text, true);
select is(checkin.limpar_registros(now() + interval '2 years')::text, current_setting('t.esperado'), 'com data de referência no futuro apaga tudo o que passou do prazo, e devolve quantas linhas');
select is((select count(*)::int from checkin.itens_escala) + (select count(*)::int from checkin.registros), 0, 'nada de escala ou registro sobrou');
select is((select count(*)::int from checkin.vinculos) + (select count(*)::int from checkin.locais) + (select count(*)::int from checkin.ministerios) + (select count(*)::int from checkin.aceites_termo), 15,
  'mesmo assim vínculos, locais, ministérios e aceites continuam (5 + 4 + 4 + 2)');
select is(checkin.limpar_registros(now() + interval '2 years'), 0, 'e a repetição com a mesma data também não apaga nada');

select * from finish();
rollback;
