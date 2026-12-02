-- Los clientes ya no se guardan en la app: se buscan en Siigo y los datos quedan en el lote
-- (nombre, celular, documento, correo). Los lotes nuevos no tienen cliente_id.
-- La tabla public.clientes se deja sin tocar: los lotes de antes siguen apuntando a ella.
alter table public.lotes alter column cliente_id drop not null;
