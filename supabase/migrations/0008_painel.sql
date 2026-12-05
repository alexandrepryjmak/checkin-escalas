-- Painel de presença: o painel acompanha os itens de escala em tempo real (Supabase Realtime).
-- A tabela entra na publicação supabase_realtime; as políticas de leitura de itens_escala continuam valendo
-- para quem assina, então cada perfil só recebe aviso do que pode ver.
-- Onde a publicação não existe (banco local de teste), não faz nada; onde a tabela já está, não repete.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'checkin' and tablename = 'itens_escala'
     ) then
    alter publication supabase_realtime add table checkin.itens_escala;
  end if;
end $$;
