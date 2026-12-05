-- Check-in de Escalas: escalas sem duplicidade.
-- A mesma pessoa não entra duas vezes no mesmo evento, local e horário de início.
-- O app grava os itens de uma escala em um único insert ... on conflict do nothing (uma instrução,
-- portanto uma transação), e a segurança por linha (0002) continua decidindo quem pode gravar.
-- Nenhuma política nem concessão existente é alterada.
create unique index itens_escala_sem_duplicidade_uk
  on checkin.itens_escala (vinculo_id, evento_id, local_id, inicio);
