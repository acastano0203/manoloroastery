-- Administración › Usuarios: eliminar un usuario (su cuenta de acceso y su perfil).
-- Solo quien tiene el permiso de Administración. Nadie se elimina a sí mismo, y a un usuario con el rol Administrador
-- solo lo elimina otro Administrador. El trigger perfiles_mantener_un_admin impide dejar la app sin administradores.
-- Lo que registró el usuario (lotes, clientes, pedidos despachados…) se queda: esas columnas pasan a null.

create or replace function public.eliminar_usuario(p_id uuid)
returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.administra() then raise exception 'Tu rol no puede eliminar usuarios.'; end if;
  if p_id = auth.uid() then raise exception 'No puedes eliminar tu propio usuario.'; end if;
  if exists (select 1 from public.perfiles p join public.roles r on r.id = p.rol_id where p.id = p_id and r.administrador)
     and not public.es_admin() then
    raise exception 'Solo un administrador puede eliminar a otro administrador.';
  end if;

  delete from auth.users where id = p_id;
  if not found then raise exception 'Ese usuario ya no existe.'; end if;
end;
$$;
revoke execute on function public.eliminar_usuario(uuid) from public, anon;
grant execute on function public.eliminar_usuario(uuid) to authenticated;
