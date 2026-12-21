-- Sobrante de la trilla: café en almendra que salió de la trilla pero no entró a tostar, en gramos (opcional).
-- Se entrega en verde al cliente. No hace parte de «gramos» (lo que se tuesta y se cobra), así que no suma al cobro;
-- sí es parte de lo que dio la trilla, así que cuenta para la merma (recibido → almendra a tostar + sobrante).
alter table public.lotes add column gramos_sobrante_trilla integer;
alter table public.lotes add constraint lotes_gramos_sobrante_trilla_valido
  check (gramos_sobrante_trilla is null or gramos_sobrante_trilla >= 0);
