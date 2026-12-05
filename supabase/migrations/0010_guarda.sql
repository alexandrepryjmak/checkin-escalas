-- Check-in de Escalas: guarda de dados. Uma vez por dia o banco apaga o que passou do prazo de cada igreja.
-- Sem função na Netlify: o pg_cron roda checkin.limpar_registros() dentro do banco (06:00 UTC, 03:00 em Brasília).

-- ---------- Corte de cada igreja ----------
-- Interna: a limpeza é a única que a usa.
create function checkin.cortes_guarda(p_agora timestamptz) returns table (igreja_id uuid, corte timestamptz)
language sql stable set search_path = checkin, pg_temp as $$
  select g.id,
         ((p_agora at time zone 'UTC') - make_interval(months => coalesce(r.guarda_meses, 12))) at time zone 'UTC'
    from checkin.igrejas g
    left join checkin.regras_igreja r on r.igreja_id = g.id
$$;

-- ---------- Limpeza ----------
-- Para cada igreja, com guarda_meses da regra (12 quando a igreja não gravou regras), o corte é
-- p_agora menos esses meses, calculado em UTC para dar o mesmo resultado em qualquer sessão. Apaga:
--   1. registros dos itens cujo fim é anterior ao corte;
--   2. os itens de escala com fim anterior ao corte;
--   3. eventos criados antes do corte que ficaram sem nenhum item;
--   4. registros de ações (log_acoes) anteriores ao corte.
-- Fim exatamente no corte fica (só apaga o que é estritamente anterior). Igreja inativa também é limpa.
-- Nunca toca vínculos, aceites de termo, locais, ministérios, regras nem igrejas.
-- SECURITY DEFINER: roda com os direitos do dono da tabela, que passa pelos gatilhos de proteção
-- (travar_item_iniciado, travar_evento_com_historico, que só barram authenticated e anon): a rotina apaga
-- itens que já começaram, por definição. Devolve o total de linhas apagadas.
create function checkin.limpar_registros(p_agora timestamptz default now()) returns int
language plpgsql security definer set search_path = checkin, pg_temp as $$
declare
  v_registros int;
  v_itens int;
  v_eventos int;
  v_log int;
begin
  delete from checkin.registros r
   using checkin.itens_escala i, checkin.cortes_guarda(p_agora) l
   where i.id = r.item_id and i.igreja_id = r.igreja_id and l.igreja_id = i.igreja_id and i.fim < l.corte;
  get diagnostics v_registros = row_count;

  delete from checkin.itens_escala i
   using checkin.cortes_guarda(p_agora) l
   where l.igreja_id = i.igreja_id and i.fim < l.corte;
  get diagnostics v_itens = row_count;

  delete from checkin.eventos e
   using checkin.cortes_guarda(p_agora) l
   where l.igreja_id = e.igreja_id and e.criado_em < l.corte
     and not exists (select 1 from checkin.itens_escala i where i.evento_id = e.id);
  get diagnostics v_eventos = row_count;

  delete from checkin.log_acoes a
   using checkin.cortes_guarda(p_agora) l
   where l.igreja_id = a.igreja_id and a.em < l.corte;
  get diagnostics v_log = row_count;

  return v_registros + v_itens + v_eventos + v_log;
end $$;

-- Só o dono do banco (o usuário do pg_cron) e a service_role. Nenhum papel de cliente.
revoke execute on function checkin.cortes_guarda(timestamptz), checkin.limpar_registros(timestamptz) from public, anon, authenticated;
grant execute on function checkin.limpar_registros(timestamptz) to service_role;

-- ---------- Agenda ----------
-- Todo dia às 06:00 UTC. Mesmo padrão da 0007: onde o pg_cron não existe (banco de teste local) a migração segue.
-- cron.schedule com o mesmo nome troca a agenda, então reaplicar a migração não duplica a rotina.
do $$
begin
  perform cron.schedule('checkin-limpeza', '0 6 * * *', 'select checkin.limpar_registros()');
exception when others then
  raise notice 'cron.schedule indisponível (%): agende checkin.limpar_registros() de outro modo (README, seção Guarda de dados)', sqlerrm;
end $$;
