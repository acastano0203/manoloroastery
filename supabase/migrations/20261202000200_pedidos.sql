-- Pedidos: el cliente los monta él mismo desde un link público (/pedir), sin cuenta.
-- Mientras haya pedidos sin despachar, a Manuel le llega un recordatorio por WhatsApp (CallMeBot)
-- a las 8, 11, 2 y 5 (hora Colombia), de lunes a sábado, hasta que los marque como despachados.

-- ---------- permiso ----------
alter table public.rol_permisos drop constraint if exists rol_permisos_permiso_check;
alter table public.rol_permisos add constraint rol_permisos_permiso_check
  check (permiso in ('tablero', 'nuevo_lote', 'curvas', 'historial', 'clientes', 'configuracion', 'reportes', 'administracion', 'pedidos'));

-- ---------- pedidos ----------
create table public.pedidos (
  id              uuid primary key default gen_random_uuid(),
  numero          bigint generated always as identity,
  codigo          text not null default '',
  cliente         text not null check (char_length(btrim(cliente)) between 2 and 80),
  celular         text not null check (celular ~ '^3[0-9]{9}$'),
  detalle         text not null check (char_length(btrim(detalle)) between 3 and 1000),
  para_cuando     date,
  estado          text not null default 'Pendiente' check (estado in ('Pendiente', 'Despachado')),
  despachado_at   timestamptz,
  despachado_por  uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint pedidos_despacho check ((estado = 'Despachado') = (despachado_at is not null))
);
create index pedidos_pendientes on public.pedidos (created_at) where estado = 'Pendiente';

-- Código corto para nombrarlo por WhatsApp: P-0001.
create or replace function public.pedidos_codigo() returns trigger
language plpgsql as $$
begin
  new.codigo := 'P-' || lpad(new.numero::text, 4, '0');
  return new;
end;
$$;
create trigger pedidos_codigo before insert on public.pedidos
  for each row execute function public.pedidos_codigo();

-- Al despachar se anota cuándo y quién; al volverlo a pendiente se borra.
create or replace function public.pedidos_despacho() returns trigger
language plpgsql as $$
begin
  if new.estado = 'Despachado' and old.estado <> 'Despachado' then
    new.despachado_at := now();
    new.despachado_por := auth.uid();
  elsif new.estado = 'Pendiente' then
    new.despachado_at := null;
    new.despachado_por := null;
  end if;
  return new;
end;
$$;
create trigger pedidos_despacho before update of estado on public.pedidos
  for each row execute function public.pedidos_despacho();

alter table public.pedidos enable row level security;
create policy "pedidos: los ve el equipo"  on public.pedidos for select to authenticated using (public.tiene_permiso('pedidos'));
create policy "pedidos: los despacha"      on public.pedidos for update to authenticated
  using (public.tiene_permiso('pedidos')) with check (public.tiene_permiso('pedidos'));
create policy "pedidos: borra (spam)"      on public.pedidos for delete to authenticated using (public.tiene_permiso('pedidos'));
-- El equipo solo cambia el estado; los datos son los que escribió el cliente.
revoke insert, update on public.pedidos from authenticated, anon;
grant update (estado) on public.pedidos to authenticated;

alter publication supabase_realtime add table public.pedidos;

-- El cliente crea el pedido con esta función (sin sesión). Valida y frena envíos repetidos.
create or replace function public.crear_pedido(p_cliente text, p_celular text, p_detalle text, p_para_cuando date default null)
returns text
language plpgsql security definer set search_path = public as $$
declare
  cel text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g');
  hoy date := (now() at time zone 'America/Bogota')::date;
  cod text;
begin
  if cel ~ '^57[0-9]{10}$' then cel := substr(cel, 3); end if;
  if char_length(btrim(coalesce(p_cliente, ''))) < 2 then raise exception 'Escribe tu nombre.'; end if;
  if cel !~ '^3[0-9]{9}$' then raise exception 'Escribe un celular de 10 dígitos que empiece por 3.'; end if;
  if char_length(btrim(coalesce(p_detalle, ''))) < 3 then raise exception 'Cuéntanos qué necesitas.'; end if;
  if p_para_cuando is not null and (p_para_cuando < hoy or p_para_cuando > hoy + 90) then
    raise exception 'La fecha debe ser de hoy en adelante (máximo 3 meses).';
  end if;
  if (select count(*) from pedidos where celular = cel and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'Ya recibimos tus pedidos. Si necesitas algo más, espera unos minutos.';
  end if;
  if (select count(*) from pedidos where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Estamos recibiendo muchos pedidos. Intenta de nuevo en un rato.';
  end if;
  insert into pedidos (cliente, celular, detalle, para_cuando)
  values (left(btrim(p_cliente), 80), cel, left(btrim(p_detalle), 1000), p_para_cuando)
  returning codigo into cod;
  return cod;
end;
$$;
revoke execute on function public.crear_pedido(text, text, text, date) from public;
grant execute on function public.crear_pedido(text, text, text, date) to anon, authenticated;

-- ---------- recordatorio por WhatsApp (CallMeBot) ----------
-- Una sola fila. La llave de CallMeBot no la ve el resto del equipo: solo quien tiene Configuración.
create table public.avisos_whatsapp (
  unica             boolean primary key default true check (unica),
  activo            boolean not null default false,
  celular           text check (celular ~ '^3[0-9]{9}$'),
  apikey            text check (char_length(apikey) <= 40),
  -- Dirección de la app, para poner el link en el mensaje (la guarda la pantalla de Configuración).
  url_app           text check (char_length(url_app) <= 200),
  ultimo_envio      timestamptz,
  ultima_solicitud  bigint,
  updated_at        timestamptz not null default now(),
  constraint avisos_completo check (not activo or (celular is not null and apikey is not null))
);
insert into public.avisos_whatsapp default values;

alter table public.avisos_whatsapp enable row level security;
create policy "avisos: los ve configuracion"    on public.avisos_whatsapp for select to authenticated using (public.tiene_permiso('configuracion'));
create policy "avisos: los edita configuracion" on public.avisos_whatsapp for update to authenticated
  using (public.tiene_permiso('configuracion')) with check (public.tiene_permiso('configuracion'));
revoke insert, delete on public.avisos_whatsapp from authenticated, anon;

-- Manda un WhatsApp a Manuel con pg_net (la respuesta de CallMeBot queda en net._http_response).
create or replace function public.enviar_whatsapp(p_texto text) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  cfg public.avisos_whatsapp;
  sol bigint;
begin
  select * into cfg from avisos_whatsapp where unica;
  if cfg.celular is null or cfg.apikey is null then raise exception 'Falta el celular o la llave de CallMeBot.'; end if;
  select net.http_get(
    url := 'https://api.callmebot.com/whatsapp.php',
    params := jsonb_build_object('phone', '+57' || cfg.celular, 'text', p_texto, 'apikey', cfg.apikey),
    timeout_milliseconds := 30000
  ) into sol;
  update avisos_whatsapp set ultimo_envio = now(), ultima_solicitud = sol where unica;
  return sol;
end;
$$;
revoke execute on function public.enviar_whatsapp(text) from public, anon, authenticated;

-- Texto del recordatorio con los pedidos pendientes (los 15 más viejos), o null si no hay.
create or replace function public.texto_recordatorio_pedidos() returns text
language plpgsql stable security definer set search_path = public as $$
declare
  n int;
  lineas text;
  url text;
begin
  select count(*) into n from pedidos where estado = 'Pendiente';
  if n = 0 then return null; end if;
  select string_agg(
           format('• %s · %s (%s)%s — hace %s%s%s',
             codigo, cliente, celular,
             case when para_cuando is null then '' else ' · para el ' || to_char(para_cuando, 'DD/MM') end,
             case when horas < 1 then 'menos de 1 h' when horas < 48 then horas || ' h' else (horas / 24) || ' días' end,
             E'\n  ', left(regexp_replace(detalle, '\s+', ' ', 'g'), 140)),
           E'\n' order by created_at)
    into lineas
    from (select *, floor(extract(epoch from now() - created_at) / 3600)::int as horas
            from pedidos where estado = 'Pendiente' order by created_at limit 15) p;
  select nullif(btrim(url_app), '') into url from avisos_whatsapp where unica;
  return format('☕ Recordatorio: tienes %s pedido%s sin despachar.', n, case when n = 1 then '' else 's' end)
      || E'\n\n' || lineas
      || case when n > 15 then format(E'\n…y %s más.', n - 15) else '' end
      || E'\n\nMárcalos como despachados en la app'
      || case when url is null then '.' else ': ' || url || '/pedidos' end;
end;
$$;
revoke execute on function public.texto_recordatorio_pedidos() from public, anon, authenticated;

-- La corre pg_cron. No manda nada si está apagado o no hay pendientes.
create or replace function public.recordar_pedidos() returns bigint
language plpgsql security definer set search_path = public as $$
declare
  txt text;
begin
  if not coalesce((select activo from avisos_whatsapp where unica), false) then return null; end if;
  txt := texto_recordatorio_pedidos();
  if txt is null then return null; end if;
  return enviar_whatsapp(txt);
end;
$$;
revoke execute on function public.recordar_pedidos() from public, anon, authenticated;

-- Botón «Enviar prueba» de Configuración: manda los pendientes de hoy o un saludo si no hay.
create or replace function public.probar_aviso_whatsapp() returns bigint
language plpgsql security definer set search_path = public as $$
begin
  if not public.tiene_permiso('configuracion') then raise exception 'No tienes permiso para esta acción.'; end if;
  return enviar_whatsapp(coalesce(texto_recordatorio_pedidos(),
    '☕ Prueba de la app de Manolo: así te llegarán los recordatorios de pedidos sin despachar.'));
end;
$$;
revoke execute on function public.probar_aviso_whatsapp() from public, anon;
grant execute on function public.probar_aviso_whatsapp() to authenticated;

-- Lo que respondió CallMeBot al último envío (para ver en Configuración si la llave quedó bien).
create or replace function public.respuesta_aviso_whatsapp()
returns table (enviado_at timestamptz, codigo int, respuesta text)
language plpgsql stable security definer set search_path = public as $$
declare
  cfg public.avisos_whatsapp;
begin
  if not public.tiene_permiso('configuracion') then raise exception 'No tienes permiso para esta acción.'; end if;
  select * into cfg from avisos_whatsapp where unica;
  if cfg.ultima_solicitud is null then return; end if;
  return query
    select cfg.ultimo_envio, r.status_code, left(btrim(coalesce(r.error_msg, regexp_replace(r.content, '<[^>]*>', ' ', 'g'))), 300)
      from (select 1) x left join net._http_response r on r.id = cfg.ultima_solicitud;
end;
$$;
revoke execute on function public.respuesta_aviso_whatsapp() from public, anon;
grant execute on function public.respuesta_aviso_whatsapp() to authenticated;

-- ---------- programación (solo donde existen las extensiones: en Supabase sí) ----------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    -- 8, 11, 14 y 17 h de Colombia (UTC-5) = 13, 16, 19 y 22 UTC, de lunes a sábado.
    perform cron.schedule('recordar-pedidos', '0 13,16,19,22 * * 1-6', 'select public.recordar_pedidos()');
  end if;
end;
$$;
