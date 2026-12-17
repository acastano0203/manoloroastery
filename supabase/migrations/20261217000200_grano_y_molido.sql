-- Al empacar, un lote puede ir parte en grano y parte molido.
-- gramos_molido: cuánto va molido; lo demás de lo empacado (tostado menos sobrante) va en grano.
-- Vacío = todo va como dice «presentacion» (así quedan los lotes de antes).
alter table public.lotes add column if not exists gramos_molido integer;
alter table public.lotes drop constraint if exists lotes_gramos_molido_valido;
alter table public.lotes add constraint lotes_gramos_molido_valido
  check (gramos_molido is null or (gramos_molido > 0 and presentacion is not null and presentacion = 'Molido'));
