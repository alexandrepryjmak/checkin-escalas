begin;
select plan(4);

insert into checkin.donos_plataforma (email) values ('Dono@Exemplo.com');
insert into checkin.igrejas (id, nome, cidade, fuso) values ('a0000000-0000-0000-0000-0000000000d1', 'Igreja do teste', 'Cidade', 'America/Sao_Paulo');

select throws_ok(
  $$insert into checkin.vinculos (igreja_id, nome, email, perfil, ativo) values ('a0000000-0000-0000-0000-0000000000d1', 'Dono', ' dono@exemplo.com ', 'voluntario', true)$$,
  '22023', 'Este e-mail é do dono da plataforma e não pode ser cadastrado em uma igreja', 'cadastro recusa o e-mail do dono, sem diferenciar caixa nem espaços');

select lives_ok(
  $$insert into checkin.vinculos (id, igreja_id, nome, email, perfil, ativo) values ('20000000-0000-0000-0000-0000000000d1', 'a0000000-0000-0000-0000-0000000000d1', 'Outra pessoa', 'outra@exemplo.com', 'voluntario', true)$$,
  'outro e-mail entra normalmente');

select throws_ok(
  $$update checkin.vinculos set email = 'dono@exemplo.com' where id = '20000000-0000-0000-0000-0000000000d1'$$,
  '22023', null, 'trocar o e-mail de uma pessoa para o do dono também é recusado');

select lives_ok(
  $$update checkin.vinculos set nome = 'Outra pessoa da Silva' where id = '20000000-0000-0000-0000-0000000000d1'$$,
  'alterar outros campos segue liberado');

select * from finish();
rollback;
