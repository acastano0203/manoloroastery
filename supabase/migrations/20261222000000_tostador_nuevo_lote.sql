-- El Tostador también registra lotes y, con eso, crea clientes (el cliente nuevo se crea desde el formulario del lote).
insert into public.rol_permisos (rol_id, permiso)
select id, 'nuevo_lote' from public.roles where nombre = 'Tostador'
on conflict do nothing;
