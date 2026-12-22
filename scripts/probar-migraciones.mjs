// Prueba las migraciones de supabase/migrations en un Postgres real (PGlite), con lo mínimo de Supabase simulado.
// Uso: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
const db = new PGlite()
let fallas = 0
const ok = (cond, msg) => { console.log((cond ? '  OK   ' : '  FALLA ') + msg); if (!cond) fallas++ }
const q = async (sql, p) => (await db.query(sql, p)).rows
const falla = async (sql, p) => { try { await db.query(sql, p); return null } catch (e) { return e.message } }

await db.exec(`
  create role authenticated; create role anon;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated;
  grant execute on function auth.uid() to authenticated;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create publication supabase_realtime;
  alter default privileges in schema public grant all on tables to authenticated;
  grant usage on schema public to authenticated;
  grant usage on schema public to anon;
  -- pg_net de mentiras: anota los envíos en vez de llamar a internet.
  create schema net;
  create table net.llamadas (id bigserial primary key, url text, params jsonb);
  create table net._http_response (id bigint, status_code int, content text, error_msg text);
  create function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
    returns bigint language sql as $$ insert into net.llamadas (url, params) values (url, params) returning id $$;
`)

const archivos = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
console.log('Migración inicial:', archivos[0])
await db.exec(readFileSync(join(dir, archivos[0]), 'utf8'))

// Datos como los de hoy
const U = '11111111-1111-1111-1111-111111111111'
await db.exec(`insert into auth.users values ('${U}');`)
await db.exec(`insert into clientes (nombre, celular, user_id) values ('Ana', '3001234567', '${U}'), ('Beto', '3109876543', '${U}');`)
for (const d of [['Ana', '2026-10-01', 'Efectivo', 12.5, 10000, 2, 0, 'Enviado'],
                 ['Beto', '2026-10-02', 'Bold', 5, 4250, 0, 1, 'Pendiente'],
                 ['Ana', '2026-10-03', 'Banco', 3, 1001, 0, 0, 'Error']]) {
  await db.query(`
    insert into registros (cliente_id, fecha, cliente, celular, pago, proceso, kilos, gramos, n340, n500, n2500,
                           precio_lb, precio_340, precio_500, precio_2500, estado, user_id)
    select id, $2::date, nombre, celular, $3::forma_pago, 'Pergamino', $4, $5, $6, 0, $7, 3000, 1500, 1800, 4000, $8::estado_envio, '${U}'
    from clientes where nombre = $1`, d)
}
const antes = await q(`select id, codigo, gramos, kilos, n340, n2500, pago, estado, fecha from registros order by numero`)

// Las de limpieza (borran registros a propósito) se prueban al final, aparte: aquí se comprueba que las demás conservan los datos.
const esLimpieza = (f) => f.includes('_limpiar_')
for (const f of archivos.slice(1).filter((f) => !esLimpieza(f))) {
  console.log('Migración nueva:', f)
  await db.exec(readFileSync(join(dir, f), 'utf8'))
}

console.log('\nDatos existentes')
const lotes = await q(`select * from lotes order by numero`)
ok(lotes.length === 3, `siguen los 3 registros (${lotes.length})`)
ok(lotes.map((l) => l.codigo).join() === 'L-0001,L-0002,L-0003', `códigos L-: ${lotes.map((l) => l.codigo).join(', ')}`)
// «Banco» se renombró a «Bancolombia» (20261126000000): mismo valor del enum, otro nombre.
const pagoHoy = (p) => (p === 'Banco' ? 'Bancolombia' : p)
ok(lotes.every((l, i) => l.id === antes[i].id && l.gramos === antes[i].gramos && l.pago === pagoHoy(antes[i].pago) && l.estado === antes[i].estado),
  'ids, gramos, forma de pago (Banco → Bancolombia) y estado de envío sin cambios')
ok(lotes.every((l) => l.moneda === 'COP' && l.tasa_cambio === null && l.tipo_factura === null && l.tarifas_iva === null),
  'lotes de antes: en COP, sin tipo de factura ni tarifas de IVA')
ok(lotes.every((l) => l.etapa === 'Entregado'), 'todos en etapa Entregado')
ok(lotes.every((l) => l.llegada === null && l.fecha_entrega_prometida === null), 'campos nuevos vacíos en los viejos')
const pagos = await q(`select l.codigo, p.valor, p.metodo, p.fecha::text from pagos p join lotes l on l.id = p.lote_id order by l.numero`)
// 10000 g → 20 lb × 3000 = 60000 + 2×1500 = 63000 · 4250 g → 8,5 lb × 3000 = 25500 + 4000 = 29500 · 1001 g → 6006
ok(JSON.stringify(pagos.map((p) => p.valor)) === '[63000,29500,6006]', `pago por el total: ${pagos.map((p) => p.valor).join(', ')}`)
ok(pagos.map((p) => p.metodo).join() === 'Efectivo,Bold,Bancolombia', 'pago con su forma de pago (Banco → Bancolombia)')
ok(pagos.map((p) => p.fecha).join() === '2026-10-01,2026-10-02,2026-10-03', 'pago con la fecha del registro')
const cfg = (await q(`select * from configuracion`))[0]
ok(cfg.precio_lb === 3000 && Number(cfg.humedad_min) === 10 && Number(cfg.merma_max) === 20 && cfg.gas_por_bache === null,
  'configuración: precios intactos y rangos por defecto')
ok((await q(`select 1 from storage.buckets where id = 'lotes' and not public`)).length === 1, 'carpeta privada "lotes" creada')
ok((await q(`select 1 from storage.buckets where id = 'lotes' and 'application/pdf' = any (allowed_mime_types)`)).length === 1, 'carpeta "lotes" acepta PDF')
ok((await q(`select 1 from storage.buckets where id = 'lotes' and 'image/heic' = any (allowed_mime_types)`)).length === 1, 'carpeta "lotes" acepta fotos HEIC')
const pub = (await q(`select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1`)).map((r) => r.tablename)
ok(['clientes', 'configuracion', 'lotes', 'pagos', 'tostiones'].every((t) => pub.includes(t)), `tiempo real: ${pub.join(', ')}`)

console.log('\nComo usuario del equipo')
await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${U}', false);`)
const cli = (await q(`select id from clientes where nombre = 'Ana'`))[0].id
const nuevo = (await q(`
  insert into lotes (cliente_id, cliente, celular, proceso, kilos, gramos, precio_lb, precio_340, precio_500, precio_2500)
  values ($1, 'Ana', '3001234567', 'Natural', 4, 2000, 3000, 1500, 1800, 4000) returning *`, [cli]))[0]
ok(nuevo.codigo === 'L-0004' && nuevo.etapa === 'Recibido' && nuevo.llegada === 'Pergamino', 'lote nuevo: L-0004, Recibido, Pergamino')
ok(nuevo.pago === null && nuevo.user_id === U, 'lote nuevo sin forma de pago y con quién lo creó')
const prom = (await q(`select fecha_entrega_prometida = current_date + 3 as ok from lotes where id = $1`, [nuevo.id]))[0].ok
ok(prom, 'entrega prometida = hoy + 3 días')

const sinGramos = (await q(`
  insert into lotes (cliente_id, cliente, celular, proceso, kilos, precio_lb, precio_340, precio_500, precio_2500)
  values ($1, 'Ana', '3001234567', 'Natural', 4, 3000, 1500, 1800, 4000) returning *`, [cli]))[0]
ok(sinGramos.gramos === null && sinGramos.etapa === 'Recibido', 'lote recibido sin café a tostar: aceptado')
ok(!(await falla(`update lotes set etapa = 'Trillado' where id = $1`, [sinGramos.id])), 'trillado sin café a tostar: aceptado')
let e = await falla(`update lotes set etapa = 'Tostado' where id = $1`, [sinGramos.id])
ok(e?.includes('lotes_gramos_al_tostar'), `tostado sin café a tostar: rechazado (${e})`)
ok(!(await falla(`update lotes set etapa = 'Tostado', gramos = 3500 where id = $1`, [sinGramos.id])), 'tostado con café a tostar: aceptado')
ok(!!(await falla(`update lotes set gramos = null where id = $1`, [sinGramos.id])), 'tostado: no deja borrar el café a tostar')
await q(`delete from lotes where id = $1`, [sinGramos.id])

const enviado = lotes[0].id
ok(!(await falla(`update lotes set etapa = 'Entregado', subproducto_entregado = true, kilos_verde = 10 where id = $1`, [enviado])),
  'lote enviado: sí deja cambiar etapa y datos de proceso')
e = await falla(`update lotes set gramos = 1 where id = $1`, [enviado])
ok(e?.includes('contabilidad'), `lote enviado: no deja cambiar el cobro (${e})`)
e = await falla(`update lotes set n340 = 5 where id = $1`, [enviado])
ok(!!e, 'lote enviado: no deja cambiar bolsas')
await q(`delete from lotes where id = $1`, [enviado])
ok((await q(`select 1 from lotes where id = $1`, [enviado])).length === 1, 'lote enviado: no se borra')
ok(!(await falla(`update lotes set gramos = 1500 where id = $1`, [lotes[1].id])), 'lote pendiente: sí deja cambiar el cobro')

e = await falla(`delete from lotes where id = $1`, [lotes[1].id])
ok(e?.includes('foreign key'), `lote con abonos: no se borra (${e})`)
ok(!(await falla(`delete from lotes where id = $1`, [nuevo.id])), 'lote sin abonos y no enviado: sí se borra')

ok(!!(await falla(`update lotes set molienda = 'Fino' where id = $1`, [lotes[1].id])), 'molienda sin "Molido": rechazada')
ok(!(await falla(`update lotes set presentacion = 'Molido', molienda = 'Fino', humedad_pct = 11.5 where id = $1`, [lotes[1].id])),
  'Molido + Fino + humedad 11,5: aceptado')
ok(!!(await falla(`update lotes set humedad_pct = 120 where id = $1`, [lotes[1].id])), 'humedad 120 %: rechazada')
ok(!(await falla(`update lotes set densidad_gl = 712.5 where id = $1`, [lotes[1].id])), 'densidad 712,5 g/L: aceptada')
ok(!(await falla(`update lotes set n_drip = 10, precio_drip = 2500, bolsas_cliente = true, gramos_tostado = 1200 where id = $1`, [lotes[1].id])),
  'empaque: drips, sin bolsa y peso tostado aceptados')
ok(!(await falla(`update lotes set gramos_molido = 400 where id = $1`, [lotes[1].id])), 'grano y molido: guarda lo molido')
ok(!!(await falla(`update lotes set gramos_molido = 0 where id = $1`, [lotes[1].id])), 'molido en 0: rechazado')
ok(!!(await falla(`update lotes set presentacion = 'Grano', molienda = null where id = $1`, [lotes[1].id])), 'en grano con gramos molidos: rechazado')
ok(!(await falla(`update lotes set presentacion = 'Grano', molienda = null, gramos_molido = null where id = $1`, [lotes[1].id])), 'volver a solo en grano: aceptado')
e = await falla(`update lotes set gramos_tostado = 999999 where id = $1`, [lotes[1].id])
ok(e?.includes('lotes_tostado_menor_que_almendra'), `tostado que pesa más que la almendra: rechazado (${e})`)
e = await falla(`update lotes set n_drip = 3 where id = $1`, [enviado])
ok(e?.includes('contabilidad'), `lote enviado: no deja cambiar los drips (${e})`)
ok(!(await falla(`update lotes set gramos_tostado = 8000 where id = $1`, [enviado])), 'lote enviado: sí deja anotar el peso tostado')
ok(lotes.every((l) => l.almacenamiento === false), 'lotes existentes: sin almacenamiento')
e = await falla(`update lotes set almacenamiento = true, almacen_dias = 3 where id = $1`, [lotes[1].id])
ok(e?.includes('lotes_almacenamiento_completo'), `almacenamiento sin cantidad, marcado ni foto: rechazado (${e})`)
ok(!!(await falla(`update lotes set almacenamiento = true, almacen_dias = 11, almacen_gramos = 1000, almacen_marcado = 'Bolsa roja', almacen_foto = 'x.jpg' where id = $1`, [lotes[1].id])),
  'almacenamiento de 11 días: rechazado (máximo 10)')
ok(!(await falla(`update lotes set almacenamiento = true, almacen_dias = 10, almacen_gramos = 1000, almacen_marcado = 'Bolsa roja', almacen_foto = 'x.jpg' where id = $1`, [lotes[1].id])),
  'almacenamiento completo de 10 días: aceptado')
ok((await q(`select almacen_unidad from lotes where id = $1`, [lotes[1].id]))[0].almacen_unidad === 'g', 'unidad del almacenamiento: gramos por defecto')
ok(!(await falla(`update lotes set almacen_unidad = 'lb' where id = $1`, [lotes[1].id])), 'unidad en libras: aceptada')
ok(!!(await falla(`update lotes set almacen_unidad = 'oz' where id = $1`, [lotes[1].id])), 'unidad en onzas: rechazada')
ok(!!(await falla(`update lotes set densidad_gl = 0 where id = $1`, [lotes[1].id])), 'densidad 0 g/L: rechazada')

const t = (await q(`insert into tostiones (lote_id, gramos_verde_entrada) values ($1, 2000) returning *`, [lotes[1].id]))[0]
ok(t.gramos_tostado_salida === null && t.user_id === U, 'bache con solo la entrada: aceptado')
ok(!!(await falla(`insert into tostiones (lote_id, gramos_verde_entrada) values ($1, 0)`, [lotes[1].id])), 'bache con 0 g: rechazado')

ok(t.origen === 'manual', 'bache nuevo: curva manual por defecto')
ok(!(await falla(`update tostiones set temp_carga_c = 200, aire_inicial = 25, llama_inicial = 100, crack_seg = 480, descarga_seg = 600 where id = $1`, [t.id])),
  'curva: carga, aire, llama, crack y descarga aceptados')
ok(!!(await falla(`update tostiones set aire_inicial = 30 where id = $1`, [t.id])), 'aire 30: rechazado (solo 0, 25, 50, 75, 100)')
ok(!!(await falla(`update tostiones set crack_seg = 700 where id = $1`, [t.id])), 'crack después de la descarga: rechazado')
ok(!(await falla(`insert into tostion_lecturas (tostion_id, segundo, temp_grano, temp_tambor, aire, llama) values ($1, 60, 95.5, 180, 25, 30)`, [t.id])),
  'lectura del minuto 1: aceptada')
ok(!!(await falla(`insert into tostion_lecturas (tostion_id, segundo, temp_grano) values ($1, 60, 100)`, [t.id])), 'dos lecturas del mismo minuto: rechazado')
ok(!!(await falla(`insert into tostion_lecturas (tostion_id, segundo) values ($1, 1860)`, [t.id])), 'lectura después del minuto 30: rechazada')
ok(!(await falla(`insert into pagos (lote_id, valor, metodo) values ($1, 10000, 'Bold')`, [enviado])), 'abono a lote enviado: aceptado')
ok(!!(await falla(`insert into pagos (lote_id, valor, metodo) values ($1, 0, 'Bold')`, [enviado])), 'abono de $0: rechazado')
ok(!!(await falla(`update configuracion set humedad_min = 15`)), 'rango con mínimo mayor que máximo: rechazado')

console.log('\nVersión anterior de la app (vista "registros")')
ok((await q(`select codigo from registros order by numero`)).length === 3, 'puede leer')
const viejo = (await q(`
  insert into registros (cliente_id, cliente, celular, pago, proceso, kilos, gramos, precio_lb, precio_340, precio_500, precio_2500)
  values ($1, 'Ana', '3001234567', 'Efectivo', 'Honey', 1, 500, 3000, 1500, 1800, 4000) returning id`, [cli]))[0]
ok((await q(`select etapa from lotes where id = $1`, [viejo.id]))[0].etapa === 'Recibido', 'puede crear (queda en Recibido)')
ok(!!(await falla(`update registros set gramos = 1 where id = $1`, [enviado])), 'no puede cambiar el cobro de un enviado')

console.log('\nReabrir un lote enviado')
e = await falla(`update lotes set estado = 'Pendiente', gramos = 9999 where id = $1`, [enviado])
ok(e?.includes('contabilidad'), `reabrir y cambiar el cobro a la vez: rechazado (${e})`)
ok(!!(await falla(`update lotes set estado = 'Error' where id = $1`, [enviado])), 'enviado → Error: rechazado')
ok(!(await falla(`update lotes set estado = 'Pendiente', enviado_at = null, reabierto_at = now() where id = $1`, [enviado])),
  'reabrir (Enviado → Pendiente): aceptado')
ok(!(await falla(`update lotes set gramos = 9000 where id = $1`, [enviado])), 'reabierto: sí deja cambiar el cobro')

console.log('\nRoles y permisos')
const como = async (id) => db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${id}', false);`)
await db.exec(`reset role;`)
const TOST = '22222222-2222-2222-2222-222222222222', NUEVO = '33333333-3333-3333-3333-333333333333'
await db.exec(`insert into auth.users (id, email) values ('${TOST}', 'tostador@x.co'), ('${NUEVO}', 'nuevo@x.co');`)
const perfiles = await q(`select p.id, p.correo, r.nombre as rol from perfiles p left join roles r on r.id = p.rol_id`)
ok(perfiles.find((p) => p.id === U)?.rol === 'Administrador', 'usuario que ya existía: queda como Administrador')
ok(perfiles.find((p) => p.id === NUEVO)?.rol === null && perfiles.find((p) => p.id === NUEVO)?.correo === 'nuevo@x.co', 'usuario nuevo: perfil sin rol, con su correo')
const permisosAux = (await q(`select permiso from rol_permisos rp join roles r on r.id = rp.rol_id where r.nombre = 'Auxiliar' order by 1`)).map((x) => x.permiso)
ok(permisosAux.join() === 'clientes,historial,nuevo_lote,tablero', `Auxiliar arranca con: ${permisosAux.join(', ')}`)
await db.exec(`update perfiles set rol_id = (select id from roles where nombre = 'Tostador') where id = '${TOST}'`)

await como(NUEVO)
ok((await q(`select 1 from lotes`)).length === 0, 'sin rol: no ve lotes')
ok((await q(`select 1 from clientes`)).length === 0, 'sin rol: no ve clientes')

await como(TOST)
ok((await q(`select 1 from lotes`)).length > 0, 'tostador: ve los lotes (tablero)')
e = await falla(`insert into lotes (cliente_id, cliente, celular, proceso, kilos, precio_lb, precio_340, precio_500, precio_2500)
  values ($1, 'Ana', '3001234567', 'Natural', 4, 3000, 1500, 1800, 4000)`, [cli])
ok(!e, `tostador: sí crea lotes, y con ellos clientes (${e})`)
ok((await q(`update configuracion set precio_lb = 1 returning 1`)).length === 0, 'tostador: no cambia la configuración')
ok((await q(`update perfiles set rol_id = (select id from roles where administrador) where id = '${TOST}' returning 1`)).length === 0,
  'tostador: no se puede dar el rol de administrador')
ok(!!(await falla(`insert into roles (nombre) values ('Hacker')`)), 'tostador: no crea roles')
ok(!(await falla(`insert into tostiones (lote_id, gramos_verde_entrada) values ($1, 1000)`, [lotes[1].id])), 'tostador: sí registra tostiones (curvas)')

await como(U)
ok(!(await falla(`insert into roles (nombre) values ('Bodega')`)), 'admin: crea un rol')
e = await falla(`update perfiles set rol_id = null where id = $1`, [U])
ok(e?.includes('al menos un administrador'), `admin: no puede quitarse el rol si es el único (${e})`)
e = await falla(`delete from roles where administrador`)
ok(e?.includes('no se puede eliminar'), `el rol Administrador no se borra (${e})`)
ok((await q(`select 1 from perfiles`)).length === 3, 'admin: ve todos los perfiles')
ok(!(await falla(`insert into rol_permisos (rol_id, permiso) select id, 'reportes' from roles where nombre = 'Tostador'`)), 'permiso reportes: se puede asignar')

console.log('\nPermiso de Administración (sin ser Administrador)')
await q(`insert into rol_permisos (rol_id, permiso) select id, 'administracion' from roles where nombre = 'Bodega'`)
await q(`update perfiles set rol_id = (select id from roles where nombre = 'Bodega') where id = '${NUEVO}'`)
await como(NUEVO)
ok((await q(`select public.administra() a`))[0].a === true && (await q(`select public.es_admin() a`))[0].a === false, 'administra, pero no es Administrador')
ok((await q(`select 1 from perfiles`)).length === 3, 've todos los usuarios')
ok(!(await falla(`insert into roles (nombre) values ('Empaque')`)), 'crea roles')
ok(!(await falla(`insert into rol_permisos (rol_id, permiso) select id, 'clientes' from roles where nombre = 'Empaque'`)), 'les da permisos de los menús')
ok(!!(await falla(`insert into rol_permisos (rol_id, permiso) select id, 'administracion' from roles where nombre = 'Empaque'`)), 'no da el permiso de Administración')
ok((await q(`delete from rol_permisos where permiso = 'administracion' returning 1`)).length === 0, 'no quita el permiso de Administración')
ok(!(await falla(`update perfiles set rol_id = (select id from roles where nombre = 'Tostador') where id = '${TOST}'`)), 'asigna otros roles')
e = await falla(`update perfiles set rol_id = (select id from roles where administrador) where id = '${NUEVO}'`)
ok(e?.includes('Solo un administrador'), `no se pone el rol Administrador (${e})`)
e = await falla(`update perfiles set rol_id = null where id = '${U}'`)
ok(e?.includes('Solo un administrador'), `no le quita el rol al Administrador (${e})`)
ok((await q(`select 1 from configuracion where precio_lb > 0`)).length === 1 && (await q(`select 1 from lotes`)).length === 0,
  'no ve los lotes (no tiene ese menú)')
await como(U)

console.log('\nEliminar lotes enviados a Siigo')
const aBorrar = (await q(`insert into lotes (cliente_id, cliente, celular, proceso, kilos, gramos, precio_lb, precio_340, precio_500, precio_2500)
  values ($1, 'Prueba', '3001234567', 'Natural', 4, 2000, 3000, 1500, 1800, 4000) returning id`, [cli]))[0].id
await q(`insert into pagos (lote_id, valor, metodo) values ($1, 1000, 'Efectivo')`, [aBorrar])
await q(`insert into tostiones (lote_id, gramos_verde_entrada) values ($1, 1000)`, [aBorrar])
await q(`update lotes set estado = 'Enviado' where id = $1`, [aBorrar])
await como(TOST)
e = await falla(`select eliminar_lote_enviado($1)`, [aBorrar])
ok(e?.includes('Solo un administrador'), `sin Administración: no lo elimina (${e})`)
await como(U)
const habia = (await q(`select count(*)::int n from lotes`))[0].n
e = await falla(`select eliminar_lote_enviado($1)`, [aBorrar])
ok(!e && (await q(`select 1 from pagos where lote_id = $1`, [aBorrar])).length === 0 && (await q(`select count(*)::int n from lotes`))[0].n === habia - 1,
  `admin: lo elimina con sus abonos y curvas, y solo ese${e ? ` (${e})` : ''}`)
ok(!!(await falla(`select eliminar_lote_enviado($1)`, [aBorrar])), 'uno que ya no existe: avisa')

console.log('\nCódigo del lote')
const nuevoLote = async (extra = '', valores = '') => (await q(`insert into lotes (cliente_id, cliente, celular, proceso, kilos, precio_lb, precio_340, precio_500, precio_2500${extra})
  values ($1, 'Ana', '3001234567', 'Natural', 4, 3000, 1500, 1800, 4000${valores}) returning id, numero, codigo`, [cli]))[0]
let l = await nuevoLote()
ok(l.codigo === 'L-' + String(l.numero).padStart(4, '0'), `sin nombre: queda el consecutivo (${l.codigo})`)
l = await nuevoLote(', codigo', `, '  Lote El Mirador '`)
ok(l.codigo === 'Lote El Mirador', 'con el nombre de la finca: se guarda (sin espacios de más)')
const [vuelto] = await q(`update lotes set codigo = '' where id = $1 returning codigo`, [l.id])
ok(vuelto.codigo === 'L-' + String(l.numero).padStart(4, '0'), 'si se borra el nombre: vuelve al consecutivo')
ok(!!(await falla(`update lotes set codigo = $2 where id = $1`, [l.id, 'x'.repeat(41)])), 'más de 40 letras: rechazado')

console.log('\nInventario de bolsas')
const stock = async () => (await q(`select stock_340 s340, stock_500 s500, stock_2500 s2500, stock_drip sd from configuracion`))[0]
await q(`update configuracion set stock_340 = 100, stock_500 = 10, stock_drip = 20`)
const b = await nuevoLote(', n340, n500, n2500, n_drip', ', 3, 1, 2, 5')
let s = await stock()
ok(s.s340 === 97 && s.s500 === 9 && s.sd === 15, `al recibir se descuentan: 340 g ${s.s340}, 500 g ${s.s500}, drips ${s.sd}`)
ok(s.s2500 === null, 'sin inventario de 2.500 g: sigue vacío')
await q(`update lotes set n340 = 5 where id = $1`, [b.id])
ok((await stock()).s340 === 95, 'al empacar con más bolsas: descuenta solo la diferencia')
await q(`update lotes set kilos = 5 where id = $1`, [b.id])
ok((await stock()).s340 === 95, 'cambiar otra cosa del lote no mueve el inventario')
await q(`update lotes set bolsas_cliente = true, n340 = 0, n500 = 0, n2500 = 0 where id = $1`, [b.id])
s = await stock()
ok(s.s340 === 100 && s.s500 === 10 && s.sd === 15, '«Sin bolsa»: las bolsas vuelven a la bodega; los drips no')
await como(TOST)
ok(!(await falla(`update lotes set n_drip = 7 where id = $1`, [b.id])), 'tostador (sin permiso de configuración): sí cambia los drips del lote')
await como(U)
ok((await stock()).sd === 13, 'y el inventario se descuenta igual')
await q(`delete from lotes where id = $1`, [b.id])
ok((await stock()).sd === 20, 'al borrar el lote: los drips vuelven a la bodega')

console.log('\nVenta en Siigo')
const sl = await nuevoLote()
ok(!!(await falla(`update lotes set siigo_factura_id = 'x' where id = $1`, [sl.id])), 'un usuario no cambia los datos de Siigo del lote')
ok(!(await falla(`update lotes set kilos = 5 where id = $1`, [sl.id])), 'pero sí lo demás del lote')
await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`)
ok(!(await falla(`update lotes set siigo_factura_id = 'abc', siigo_factura = 'FV-1-9', siigo_bolsas = '{"n340": 1}' where id = $1`, [sl.id])),
  'la Edge Function (sin sesión) sí los anota')

console.log('\nBolsas de Siigo en el lote')
const bl = await nuevoLote()
const bolsas = JSON.stringify([{ codigo: 'ME05', nombre: 'BOLSA 340GR', cantidad: 2, precio: 1500 }])
ok(!(await falla(`update lotes set bolsas = $2 where id = $1`, [bl.id, bolsas])), 'se guardan las bolsas de Siigo del lote')
ok(!!(await falla(`update lotes set bolsas = '{"ME05": 2}' where id = $1`, [bl.id])), 'las bolsas son una lista')
await q(`update lotes set estado = 'Enviado' where id = $1`, [bl.id])
ok(!!(await falla(`update lotes set bolsas = '[]' where id = $1`, [bl.id])), 'enviado a Siigo: las bolsas ya no cambian')
ok((await q(`select siigo_producto_tostion t from configuracion`))[0].t === 'STORRE', 'la torrefacción es STORRE por defecto')

console.log('\nCotización: tipo de factura, moneda, IVA y formas de pago')
await como(U)
const cl = await nuevoLote()
ok(!(await falla(`update lotes set tipo_factura = 'FV-2', pago = 'Crédito' where id = $1`, [cl.id])), 'FV-2 y pago a crédito: aceptado')
ok(!(await falla(`update lotes set pago = 'Bancolombia' where id = $1`, [cl.id])), 'pago Bancolombia: aceptado')
ok(!!(await falla(`update lotes set pago = 'Banco' where id = $1`, [cl.id])), '«Banco» ya no existe')
ok(!!(await falla(`update lotes set tipo_factura = 'FV-3' where id = $1`, [cl.id])), 'tipo de factura FV-3: rechazado')
e = await falla(`update lotes set moneda = 'USD' where id = $1`, [cl.id])
ok(e?.includes('lotes_tasa_usd'), `USD sin tasa de cambio: rechazado (${e})`)
ok(!!(await falla(`update lotes set tasa_cambio = 4000 where id = $1`, [cl.id])), 'tasa de cambio en COP: rechazada')
ok(!(await falla(`update lotes set moneda = 'USD', tasa_cambio = 4012.5 where id = $1`, [cl.id])), 'USD con tasa: aceptado')
ok(!(await falla(`update lotes set tarifas_iva = '{"torrefaccion": 19, "empaque": 19, "cafe_tostado": 5}' where id = $1`, [cl.id])),
  'tarifas de IVA del lote: aceptadas')
await q(`update lotes set estado = 'Enviado' where id = $1`, [cl.id])
e = await falla(`update lotes set moneda = 'COP', tasa_cambio = null where id = $1`, [cl.id])
ok(e?.includes('contabilidad'), `enviado: no deja cambiar la moneda (${e})`)
ok(!!(await falla(`update lotes set tipo_factura = 'FV-1' where id = $1`, [cl.id])), 'enviado: no deja cambiar el tipo de factura')
const iva = (await q(`select iva_torrefaccion t, iva_empaque e, iva_cafe_tostado c from configuracion`))[0]
ok(iva.t === 19 && iva.e === 19 && iva.c === 5, `IVA por defecto: torrefacción ${iva.t} %, bolsa ${iva.e} %, café tostado ${iva.c} %`)
ok(!!(await falla(`update configuracion set iva_cafe_tostado = 8`)), 'IVA de 8 %: rechazado (solo 5 o 19)')
ok(!!(await falla(`select * from siigo_sesion`)), 'un usuario no puede leer el token de Siigo')
await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`)
ok(!(await falla(`insert into siigo_sesion (usuario, token, vence) values ('api', 't', now() + interval '1 day')`)),
  'la Edge Function (llave de servicio) sí guarda el token')

console.log('\nLotes sin cliente de la app (los clientes vienen de Siigo)')
await como(U)
const sinCliente = await falla(`insert into lotes (cliente, celular, num_doc, proceso, kilos, precio_lb, precio_340, precio_500, precio_2500)
  values ('Café La Loma', '3001234567', '900123456-7', 'Natural', 4, 3000, 1500, 1800, 4000)`)
ok(!sinCliente, `se guarda sin cliente_id${sinCliente ? ` (${sinCliente})` : ''}`)
ok((await q(`select count(*)::int n from clientes`))[0].n > 0, 'la tabla clientes sigue con sus datos')
await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`)

console.log('\nPedidos desde el link público')
await db.exec(`set role anon; select set_config('request.jwt.claim.sub', '', false);`)
const pedir = (cliente, celular, detalle, para = null) => q(`select crear_pedido($1, $2, $3, $4::date) c`, [cliente, celular, detalle, para])
ok((await pedir('Ana Pérez', '+57 300 123 4567', '2 lb Chambrana molido'))[0].c === 'P-0001', 'el cliente crea su pedido sin sesión: P-0001')
e = await falla(`select crear_pedido('Ana', '12345', 'café molido')`)
ok(e?.includes('celular'), `celular inválido: rechazado (${e})`)
e = await falla(`select crear_pedido('Ana', '3001234567', 'café', current_date - 3)`)
ok(e?.includes('fecha'), `fecha pasada: rechazada (${e})`)
ok(!!(await falla(`select * from pedidos`)), 'sin sesión no se pueden leer los pedidos')
ok(!!(await falla(`insert into pedidos (cliente, celular, detalle) values ('X', '3001234567', 'abc')`)), 'sin sesión no se inserta directo en la tabla')
ok(!(await falla(`select crear_pedido('Beto', '3109876543', '1 kg Casa Roja en grano', current_date + 2)`)), 'pedido con fecha de entrega: aceptado')
await pedir('Ana Pérez', '3001234567', 'otro')
await pedir('Ana Pérez', '3001234567', 'y otro')
e = await falla(`select crear_pedido('Ana Pérez', '3001234567', 'uno más')`)
ok(e?.includes('espera'), `tres pedidos seguidos del mismo celular: frena el cuarto (${e})`)

await como(U)
ok((await q(`select count(*)::int n from pedidos where estado = 'Pendiente'`))[0].n === 4, 'el equipo ve los 4 pedidos pendientes')
await q(`update pedidos set estado = 'Despachado' where codigo = 'P-0001'`)
const desp = (await q(`select despachado_at, despachado_por from pedidos where codigo = 'P-0001'`))[0]
ok(desp.despachado_at && desp.despachado_por === U, 'al despachar se anota cuándo y quién')
ok(!!(await falla(`update pedidos set detalle = 'cambiado' where codigo = 'P-0002'`)), 'el equipo no cambia lo que escribió el cliente')
ok((await q(`select activo from avisos_whatsapp`))[0].activo === false, 'recordatorio apagado hasta configurarlo')
ok(!!(await falla(`update avisos_whatsapp set activo = true`)), 'no se enciende sin celular ni llave')
ok(!(await falla(`update avisos_whatsapp set activo = true, celular = '3001112233', apikey = '123456', url_app = 'https://app.test'`)),
  'configuración guarda celular, llave y link')
ok(!!(await falla(`select recordar_pedidos()`)), 'un usuario no puede disparar el recordatorio a mano')

await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`)
const sol = (await q(`select recordar_pedidos() s`))[0].s
const env = (await q(`select url, params from net.llamadas where id = $1`, [sol]))[0]
ok(env?.url.includes('callmebot') && env.params.phone === '+573001112233' && env.params.apikey === '123456', 'recordatorio a CallMeBot con el celular y la llave')
const txt = env?.params.text ?? ''
ok(txt.includes('3 pedidos sin despachar') && txt.includes('P-0002') && txt.includes('P-0004') && !txt.includes('P-0001'),
  'el mensaje lista solo los pendientes')
ok(txt.includes('https://app.test/pedidos'), 'con el link a Pedidos')
ok(txt.includes('para el '), 'con la fecha en que lo necesita')
await q(`update pedidos set estado = 'Despachado'`)
const n0 = (await q(`select count(*)::int n from net.llamadas`))[0].n
ok((await q(`select recordar_pedidos() s`))[0].s === null && (await q(`select count(*)::int n from net.llamadas`))[0].n === n0,
  'sin pendientes no manda nada')
await q(`update avisos_whatsapp set activo = false`)
await q(`update pedidos set estado = 'Pendiente' where codigo = 'P-0002'`)
ok((await q(`select recordar_pedidos() s`))[0].s === null, 'apagado no manda nada aunque haya pendientes')
ok((await q(`select despachado_at from pedidos where codigo = 'P-0002'`))[0].despachado_at === null, 'al volver a pendiente se borra el despacho')

await como(U)
ok(!(await falla(`select probar_aviso_whatsapp()`)), 'Configuración puede mandar un mensaje de prueba')
const resp = await q(`select * from respuesta_aviso_whatsapp()`)
ok(resp.length === 1 && resp[0].codigo === null, 'respuesta del último envío: aún sin respuesta')
await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`)

console.log('\nVitrina: catálogo, pago y factura')
await db.exec(`update pedidos set created_at = now() - interval '1 day'; set role anon;`)
ok((await q(`select count(*)::int n from productos_catalogo`))[0].n === 8, 'el cliente ve los 8 productos sin sesión')
ok(!!(await falla(`update productos_catalogo set precios = '{"340": 1}'`)), 'el cliente no cambia precios')
const linea = (o = {}) => JSON.stringify([{ tipo: 'Café tostado', producto: 'natural', gramos: 340, presentacion: 'Molido', cantidad: 2, precio: 1, nombre: 'x', ...o }])
const vit = (items, cobro) => [`select crear_pedido('Ana', '3001234567', 'pedido', null, $1::jsonb, '', '', $2::jsonb) c`, [items, JSON.stringify(cobro)]]
e = await falla(...vit(linea(), { correo: 'Ana@X.co', pago: 'Bancolombia', factura: 'Normal', docNum: '123' }))
ok(!e, `pedido de la vitrina: aceptado${e ? ` (${e})` : ''}`)
e = await falla(...vit(linea({ gramos: 454 }), {}))
ok(e?.includes('disponible'), `tamaño que no se vende: rechazado (${e})`)
ok(!!(await falla(...vit(linea({ producto: 'no-existe' }), {}))), 'producto que no existe: rechazado')
e = await falla(...vit(linea(), { factura: 'Electrónica', correo: 'a@x.co' }))
ok(e?.includes('documento'), `factura electrónica sin documento: rechazada (${e})`)
ok((await falla(...vit(linea(), { correo: 'malo' })))?.includes('correo'), 'correo mal escrito: rechazado')
ok((await falla(...vit(linea(), { pago: 'Cheque' })))?.includes('pago'), 'forma de pago desconocida: rechazada')
e = await falla(...vit(linea(), { factura: 'Electrónica', correo: 'a@x.co', docTipo: 'NIT', docNum: '900.123.456-7', razonSocial: 'La Loma SAS' }))
ok(!e, `factura electrónica completa: aceptada${e ? ` (${e})` : ''}`)
await db.exec(`reset role`)
await como(U)
const [v1, v2] = await q(`select * from pedidos where created_at > now() - interval '1 hour' order by numero`)
ok(v1.items[0].precio === 50000 && v1.items[0].nombre === 'Natural', 'precio y nombre salen del catálogo, no del navegador')
ok(v1.correo === 'ana@x.co' && v1.pago === 'Bancolombia' && v1.doc_num === '', 'guarda correo y pago; con factura normal no guarda documento')
ok(v2.doc_num === '900123456-7' && v2.razon_social === 'La Loma SAS', 'guarda los datos de la factura electrónica')
e = await falla(`select editar_pedido($1, 'Ana P', '3001234567', 'pedido', null, $2::jsonb, '')`, [v2.id, linea({ precio: 45000 })])
ok(!e, `el equipo edita una línea de la vitrina${e ? ` (${e})` : ''}`)
const tam = Object.fromEntries((await q(`select slug, precios from productos_catalogo`)).map((x) => [x.slug, Object.keys(x.precios).map(Number).sort((a, b) => a - b).join()]))
ok(tam['colombia-lavado'] === '125,340,454,2500' && tam.gesha === '125,340,2500' && tam['bourbon-rosado'] === '125,340,2500', 'presentaciones de cada café')
const ed = (await q(`select * from pedidos where id = $1`, [v2.id]))[0]
ok(ed.items[0].precio === 45000 && ed.factura === 'Electrónica', 'con su precio, y sin p_cobro no toca la factura')
ok(!!(await falla(`update pedidos set remision_enviada_at = now() where id = $1`, [v1.id])), 'la fecha de envío solo la pone la función')
ok(!(await falla(`update productos_catalogo set precios = '{"340": 52000}' where slug = 'natural'`)), 'Configuración cambia precios')
ok(!!(await falla(`update productos_catalogo set precios = '{"340": -5}' where slug = 'natural'`)), 'precio negativo: rechazado')
ok(!!(await falla(`update productos_catalogo set precios = '{"341": 5000}' where slug = 'natural'`)), 'tamaño desconocido: rechazado')
await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); update pedidos set created_at = now() - interval '1 day'; set role anon;`)
e = await falla(...vit(linea({ producto: 'gesha', gramos: 2500 }), {}))
ok(!e, `2,5 kg sin precio: se pide por cotizar${e ? ` (${e})` : ''}`)
await db.exec(`reset role`)
await como(U)
ok((await q(`select items from pedidos order by numero desc limit 1`))[0].items[0].precio === null, 'y queda sin precio para que el equipo lo ponga')
await q(`update productos_catalogo set activo = false where slug = 'natural'`)
await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;`)
ok((await q(`select count(*)::int n from productos_catalogo`))[0].n === 7, 'un producto oculto no lo ve el cliente')
ok((await falla(...vit(linea(), {})))?.includes('disponible'), 'ni lo puede pedir')
await db.exec(`reset role;`)

console.log('\nCaja menor')
await db.exec(`reset role`)
await como(U)
const enCaja = async (campo, id) => (await q(`select * from caja_menor where ${campo} = $1`, [id]))[0]
const ocho = await q(`select l.id, l.codigo from lotes l where l.etapa = 'Entregado' and l.pago = 'Efectivo'`)
ok(ocho.length > 0 && (await Promise.all(ocho.map((x) => enCaja('lote_id', x.id)))).every(Boolean), `lo ya entregado en efectivo entró (${ocho.length})`)
ok((await q(`select 1 from caja_menor c join lotes l on l.id = c.lote_id where l.pago not in ('Efectivo', 'Nequi') or l.etapa <> 'Entregado'`)).length === 0, 'Bold, Bancolombia y Crédito no entraron')
const deCaja = (await q(`insert into lotes (cliente, celular, proceso, kilos, gramos, gramos_tostado, pago, bolsas, precio_lb, precio_340, precio_500, precio_2500)
  values ('Ana', '3001234567', 'Natural', 4, 3000, 2250, 'Nequi', '[{"codigo":"ME05","nombre":"B","cantidad":2,"precio":1500}]', 3001, 0, 0, 0) returning id`))[0].id
ok(!(await enCaja('lote_id', deCaja)), 'un lote sin entregar no entra')
const entregar = (id) => q(`update lotes set etapa = 'Entregado', entregado_at = '2026-12-10T03:00:00Z' where id = $1`, [id])
await entregar(deCaja)
let mov = await enCaja('lote_id', deCaja)
ok(mov?.valor == 16505 && mov.metodo === 'Nequi' && mov.tipo === 'Ingreso' && !mov.editado, `al entregar entra por el total (${mov?.valor}) y por Nequi`)
ok((await q(`select fecha::text f from caja_menor where id = $1`, [mov.id]))[0].f === '2026-12-09', 'con la fecha de entrega en Colombia')
await q(`update lotes set gramos_tostado = 2000 where id = $1`, [deCaja])
ok((await enCaja('lote_id', deCaja)).valor == 15004, 'si cambia el cobro del lote, cambia el ingreso')
await q(`update lotes set pago = 'Bancolombia' where id = $1`, [deCaja])
ok(!(await enCaja('lote_id', deCaja)), 'pasa a Bancolombia: sale de la caja')
await q(`update lotes set pago = 'Efectivo' where id = $1`, [deCaja])
mov = await enCaja('lote_id', deCaja)
e = await falla(`update caja_menor set valor = 14000 where id = $1`, [mov.id])
await q(`update lotes set gramos_tostado = 2100 where id = $1`, [deCaja])
mov = await enCaja('lote_id', deCaja)
ok(!e && mov.valor == 14000 && mov.editado, `lo corregido a mano no lo pisa el lote${e ? ` (${e})` : ''}`)
ok((await q(`delete from caja_menor where id = $1 returning 1`, [mov.id])).length === 0, 'el de un lote no se borra de verdad')
await q(`update caja_menor set eliminado_at = now() where id = $1`, [mov.id])
await q(`update lotes set gramos_tostado = 2000 where id = $1`, [deCaja])
ok(!!(await enCaja('lote_id', deCaja)).eliminado_at, 'eliminado de la caja: no vuelve a entrar')
await q(`update lotes set pago = 'Bold' where id = $1`, [deCaja]); await q(`update lotes set pago = 'Efectivo' where id = $1`, [deCaja])
await q(`update lotes set siigo_venta_estado = 'Anulada' where id = $1`, [deCaja])
ok(!(await enCaja('lote_id', deCaja)), 'factura anulada: sale de la caja')
await q(`update lotes set siigo_venta_estado = null, estado = 'Enviado' where id = $1`, [deCaja])
ok(!!(await enCaja('lote_id', deCaja)) && !(await falla(`select eliminar_lote_enviado($1)`, [deCaja])) && !(await enCaja('lote_id', deCaja)), 'al eliminar el lote se va su ingreso')
const gasto = (v, m = 'Efectivo', t = 'Gasto') => falla(`insert into caja_menor (tipo, concepto, valor, metodo) values ($1, 'Gas', $2, $3)`, [t, v, m])
e = await gasto(50000)
ok(!e && (await gasto(8000, 'Nequi', 'Ingreso')) === null, `gasto y otro ingreso a mano${e ? ` (${e})` : ''}`)
ok(!!(await gasto(0)) && !!(await gasto(100, 'Bold')), 'en $0 o con otro medio de pago: rechazado')
ok(!!(await falla(`insert into caja_menor (tipo, concepto, valor, metodo, lote_id) values ('Ingreso', 'x x', 5, 'Nequi', $1)`, [ocho[0].id])), 'no se inventa un ingreso de un lote')
ok((await q(`update caja_menor set valor = 60000 where concepto = 'Gas' and tipo = 'Gasto' returning 1`)).length === 1
  && (await q(`delete from caja_menor where concepto = 'Gas' returning 1`)).length === 2, 'se editan y se eliminan')
const ped = (await q(`select id from pedidos where codigo = (select max(codigo) from pedidos where items->0->>'precio' is not null)`))[0].id
await db.exec(`reset role`)
await q(`update pedidos set estado = 'Pendiente', despachado_at = null, pago = 'Nequi' where id = $1`, [ped])
await como(U)
ok(!(await enCaja('pedido_id', ped)), 'un pedido sin despachar no entra')
e = await falla(`update pedidos set estado = 'Despachado' where id = $1`, [ped])
mov = await enCaja('pedido_id', ped)
ok(!e && mov?.metodo === 'Nequi' && mov.valor > 0, `al despacharlo entra (${mov?.valor})${e ? ` (${e})` : ''}`)
await db.exec(`reset role`)
e = await falla(`update pedidos set pago = 'Crédito' where id = $1`, [ped])
ok(!e && !(await enCaja('pedido_id', ped)), `pedido a crédito: se acepta y sale de la caja${e ? ` (${e})` : ''}`)
ok((await q(`select pedido_cobro('{"pago":"Crédito"}') c`))[0].c.pago === 'Crédito', 'el link acepta Crédito')
await q(`update pedidos set pago = 'Nequi' where id = $1`, [ped])
await como(TOST)
ok((await q(`select 1 from caja_menor`)).length === 0 && !!(await gasto(1000)), 'sin el permiso no la ve ni la cambia')
e = await falla(`update lotes set pago = 'Nequi' where id = $1`, [ocho[0].id])
await como(U)
ok(!e && (await enCaja('lote_id', ocho[0].id)).metodo === 'Nequi', `pero el lote que él mueve sí entra${e ? ` (${e})` : ''}`)

for (const f of archivos.filter(esLimpieza)) {
  console.log(`\nLimpieza (sin efecto): ${f}`)
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`)
  const contar = async () => (await q(`select (select count(*) from lotes)::int l, (select count(*) from pagos)::int p,
                                              (select count(*) from tostiones)::int t`))[0]
  const c0 = await contar()
  await db.exec(readFileSync(join(dir, f), 'utf8'))
  const c = await contar()
  ok(c.l === c0.l && c.p === c0.p && c.t === c0.t && c.l > 0, `no borra lotes, pagos ni tostiones (${c.l} lotes, ${c.p} pagos, ${c.t} tostiones)`)
}

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodas las pruebas pasaron')
process.exit(fallas ? 1 : 0)
