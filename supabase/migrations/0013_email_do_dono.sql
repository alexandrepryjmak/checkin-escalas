-- Check-in de Escalas: o e-mail do dono da plataforma não entra no cadastro de pessoas de igreja nenhuma.
-- vincular_pessoa() já nunca liga o dono a um vínculo (0011). Sem esta recusa, o cadastro aceitava o e-mail
-- em silêncio e a pessoa escalada nunca conseguia abrir a escala. O gatilho cobre todos os caminhos de
-- gravação: salvar_pessoa, importar_pessoas, criar igreja e convidar administrador.
create function checkin.recusar_email_do_dono() returns trigger
language plpgsql security definer set search_path = checkin, pg_temp as $$
begin
  if exists (select 1 from checkin.donos_plataforma d
              where lower(trim(d.email)) = lower(trim(coalesce(new.email, '')))) then
    raise exception 'Este e-mail é do dono da plataforma e não pode ser cadastrado em uma igreja'
      using errcode = '22023';
  end if;
  return new;
end $$;

revoke execute on function checkin.recusar_email_do_dono() from public;

create trigger vinculos_recusar_email_do_dono
  before insert or update of email on checkin.vinculos
  for each row execute function checkin.recusar_email_do_dono();
