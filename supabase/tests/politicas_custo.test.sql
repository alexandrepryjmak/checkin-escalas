-- Políticas de leitura de registros e de vínculos (0015) com exists correlacionado: para cada perfil, as linhas
-- lidas são exatamente as que a regra antiga (posso_ler_item, sou_vinculo, lidero_vinculo, meu_perfil) permite,
-- e a política não volta a usar subconsulta solta sobre a tabela inteira. Igrejas A e B, nomes inventados.
begin;
select plan(16);

create function pg_temp.u(prefixo text, n int) returns uuid language sql immutable as
  $$ select format('%s0000000-0000-0000-0000-%s', prefixo, lpad(n::text, 12, '0'))::uuid $$;

-- regra antiga, avaliada sem RLS (security definer do superusuário do teste) para o usuário autenticado do momento
create function public.registros_esperados() returns setof uuid language sql stable security definer set search_path = checkin, pg_temp as
  $$ select r.id from checkin.registros r where checkin.posso_ler_item(r.item_id) order by 1 $$;
create function public.vinculos_esperados() returns setof uuid language sql stable security definer set search_path = checkin, pg_temp as
  $$ select v.id from checkin.vinculos v
      where checkin.sou_vinculo(v.id) or checkin.meu_perfil(v.igreja_id) in ('admin', 'consulta') or checkin.lidero_vinculo(v.id)
      order by 1 $$;
grant execute on function public.registros_esperados(), public.vinculos_esperados() to authenticated;

insert into auth.users (id, email) values
  (pg_temp.u('1', 1), 'ana.admin@exemplo.com'), (pg_temp.u('1', 2), 'bruno.unidade@exemplo.com'), (pg_temp.u('1', 3), 'carla.consulta@exemplo.com'),
  (pg_temp.u('1', 4), 'diego.vol@exemplo.com'), (pg_temp.u('1', 5), 'lia.direta@exemplo.com'), (pg_temp.u('1', 7), 'gabriela.adminb@exemplo.com'),
  (pg_temp.u('1', 8), 'hugo.volb@exemplo.com');
insert into checkin.igrejas (id, nome) values (pg_temp.u('a', 1), 'Igreja A'), (pg_temp.u('a', 2), 'Igreja B');
insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo, usuario_id) values
  (pg_temp.u('2', 1), pg_temp.u('a', 1), 'Ana Souza', 'ana.admin@exemplo.com', 'admin', true, pg_temp.u('1', 1)),
  (pg_temp.u('2', 2), pg_temp.u('a', 1), 'Bruno Lima', 'bruno.unidade@exemplo.com', 'lider', true, pg_temp.u('1', 2)),
  (pg_temp.u('2', 3), pg_temp.u('a', 1), 'Carla Dias', 'carla.consulta@exemplo.com', 'consulta', true, pg_temp.u('1', 3)),
  (pg_temp.u('2', 4), pg_temp.u('a', 1), 'Diego Rocha', 'diego.vol@exemplo.com', 'voluntario', true, pg_temp.u('1', 4)),
  (pg_temp.u('2', 5), pg_temp.u('a', 1), 'Lia Prado', 'lia.direta@exemplo.com', 'lider', true, pg_temp.u('1', 5)),
  (pg_temp.u('2', 6), pg_temp.u('a', 1), 'Elisa Melo', 'elisa.vol@exemplo.com', 'voluntario', true, null),
  (pg_temp.u('2', 7), pg_temp.u('a', 2), 'Gabriela Pires', 'gabriela.adminb@exemplo.com', 'admin', true, pg_temp.u('1', 7)),
  (pg_temp.u('2', 8), pg_temp.u('a', 2), 'Hugo Alves', 'hugo.volb@exemplo.com', 'voluntario', true, pg_temp.u('1', 8));
insert into checkin.niveis (id, igreja_id, nome, ordem) values (pg_temp.u('b', 1), pg_temp.u('a', 1), 'Área', 1);
insert into checkin.unidades (id, igreja_id, nivel_id, pai_id, nome) values (pg_temp.u('c', 1), pg_temp.u('a', 1), pg_temp.u('b', 1), null, 'Culto');
insert into checkin.ministerios (id, igreja_id, nome, unidade_id) values
  (pg_temp.u('3', 1), pg_temp.u('a', 1), 'Louvor', pg_temp.u('c', 1)),
  (pg_temp.u('3', 2), pg_temp.u('a', 1), 'Recepção', null),
  (pg_temp.u('3', 9), pg_temp.u('a', 2), 'Louvor B', null);
insert into checkin.liderancas (igreja_id, unidade_id, vinculo_id) values (pg_temp.u('a', 1), pg_temp.u('c', 1), pg_temp.u('2', 2));
insert into checkin.vinculo_ministerios (igreja_id, vinculo_id, ministerio_id) values
  (pg_temp.u('a', 1), pg_temp.u('2', 4), pg_temp.u('3', 1)), (pg_temp.u('a', 1), pg_temp.u('2', 5), pg_temp.u('3', 2)),
  (pg_temp.u('a', 1), pg_temp.u('2', 6), pg_temp.u('3', 2)), (pg_temp.u('a', 2), pg_temp.u('2', 8), pg_temp.u('3', 9));
insert into checkin.locais (id, igreja_id, nome, lat, lng) values (pg_temp.u('4', 1), pg_temp.u('a', 1), 'Templo', -26.2, -48.6), (pg_temp.u('4', 9), pg_temp.u('a', 2), 'Templo B', 35, 139);
insert into checkin.eventos (id, igreja_id, nome) values (pg_temp.u('5', 1), pg_temp.u('a', 1), 'Culto'), (pg_temp.u('5', 9), pg_temp.u('a', 2), 'Culto B');
insert into checkin.itens_escala (id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada) values
  (pg_temp.u('6', 1), pg_temp.u('a', 1), pg_temp.u('5', 1), pg_temp.u('3', 1), pg_temp.u('2', 4), pg_temp.u('4', 1), now() - interval '3 days', now() - interval '3 days' + interval '2 hours', 'presente'),
  (pg_temp.u('6', 2), pg_temp.u('a', 1), pg_temp.u('5', 1), pg_temp.u('3', 2), pg_temp.u('2', 6), pg_temp.u('4', 1), now() - interval '3 days', now() - interval '3 days' + interval '2 hours', 'fora_do_local'),
  (pg_temp.u('6', 3), pg_temp.u('a', 1), pg_temp.u('5', 1), pg_temp.u('3', 2), pg_temp.u('2', 4), pg_temp.u('4', 1), now() - interval '2 days', now() - interval '2 days' + interval '2 hours', 'atrasado'),
  (pg_temp.u('6', 9), pg_temp.u('a', 2), pg_temp.u('5', 9), pg_temp.u('3', 9), pg_temp.u('2', 8), pg_temp.u('4', 9), now() - interval '3 days', now() - interval '3 days' + interval '2 hours', 'presente');
insert into checkin.registros (igreja_id, item_id, tipo, situacao, em, distancia_m) values
  (pg_temp.u('a', 1), pg_temp.u('6', 1), 'entrada', 'presente', now() - interval '3 days', null),
  (pg_temp.u('a', 1), pg_temp.u('6', 2), 'entrada', 'fora_do_local', now() - interval '3 days', 1200),
  (pg_temp.u('a', 1), pg_temp.u('6', 3), 'entrada', 'atrasado', now() - interval '2 days', null),
  (pg_temp.u('a', 2), pg_temp.u('6', 9), 'entrada', 'presente', now() - interval '3 days', null);

-- forma das políticas: exists correlacionado, sem "in (select ...)" solto
select ok((select qual from pg_policies where schemaname = 'checkin' and tablename = 'registros' and policyname = 'registros_ler') ~* 'exists.*registros\.item_id',
  'registros_ler usa exists correlacionado pelo item');
select ok((select qual from pg_policies where schemaname = 'checkin' and tablename = 'vinculos' and policyname = 'vinculos_ler') ~* 'exists.*vinculos\.id',
  'vinculos_ler usa exists correlacionado pelo vínculo');

-- mesmas linhas da regra antiga, para cada perfil
create function pg_temp.como(p_usuario int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('1', p_usuario), 'role', 'authenticated')::text, true)
$$;
set local role authenticated;
select pg_temp.como(1);
select results_eq('select id from checkin.registros order by 1', 'select * from public.registros_esperados()', 'admin A: registros como antes');
select results_eq('select id from checkin.vinculos order by 1', 'select * from public.vinculos_esperados()', 'admin A: vínculos como antes');
select pg_temp.como(2);
select results_eq('select id from checkin.registros order by 1', 'select * from public.registros_esperados()', 'líder de unidade: registros como antes');
select results_eq('select id from checkin.vinculos order by 1', 'select * from public.vinculos_esperados()', 'líder de unidade: vínculos como antes');
select is((select count(*)::int from checkin.registros), 1, 'líder de unidade lê só o registro do Louvor');
select pg_temp.como(3);
select results_eq('select id from checkin.registros order by 1', 'select * from public.registros_esperados()', 'consulta: registros como antes');
select pg_temp.como(4);
select results_eq('select id from checkin.registros order by 1', 'select * from public.registros_esperados()', 'voluntário: registros como antes');
select is((select count(*)::int from checkin.registros), 2, 'voluntário lê só os registros das próprias escalas');
select results_eq('select id from checkin.vinculos order by 1', 'select * from public.vinculos_esperados()', 'voluntário: vínculos como antes');
select pg_temp.como(5);
select results_eq('select id from checkin.registros order by 1', 'select * from public.registros_esperados()', 'líder direta: registros como antes');
select results_eq('select id from checkin.vinculos order by 1', 'select * from public.vinculos_esperados()', 'líder direta: vínculos como antes');
select pg_temp.como(7);
select results_eq('select id from checkin.registros order by 1', 'select * from public.registros_esperados()', 'admin B: registros como antes');
select is((select count(*)::int from checkin.registros where igreja_id = pg_temp.u('a', 1)), 0, 'admin B não lê a igreja A');
select pg_temp.como(8);
select results_eq('select id from checkin.registros order by 1', 'select * from public.registros_esperados()', 'voluntário B: registros como antes');
reset role;

select * from finish();
rollback;
