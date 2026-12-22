// Edge Function "siigo": conexión con Siigo API. La llave de acceso solo existe aquí (secretos de Supabase), nunca en el navegador.
//   accion "probar"     → prueba el usuario API y la llave (secretos SIIGO_USUARIO y SIIGO_LLAVE).
//   accion "enviar"     → crea (o actualiza, si se reabrió) la cotización del lote entregado. No es factura:
//                         la contadora la revisa en Siigo y la pasa a factura con «Facturar».
//   accion "productos"  → bolsas y drips para elegir en el lote: productos de Siigo con inventario, precio y existencias.
//   accion "catalogo"   → opciones de Configuración › Siigo (comprobantes, vendedores, productos, impuestos).
//   accion "clientes"   → clientes activos de Siigo, para buscarlos al registrar un lote.
//   accion "crear-cliente" → crea en Siigo el cliente nuevo del formulario del lote (POST /v1/customers).
//                         Si el documento ya está en Siigo no lo duplica: devuelve el que hay.
//   accion "facturas"   → si la cotización de cada lote ya se facturó: la última factura del cliente creada después
//                         de enviar la cotización (Siigo no enlaza la factura con la cotización). Se anota en el lote.
//                         También dice si se anuló o si una nota crédito la dejó en 0 (o le quitó una parte).
//   accion "pdf"        → PDF (base64) de la factura anotada en el lote, o de una de sus notas crédito.
// Variables de entorno (secretos de Supabase; en local, supabase/functions/.env — ver .env.example):
//   SIIGO_API_URL, SIIGO_PARTNER_ID, SIIGO_USUARIO y SIIGO_LLAVE. Los ids de la cotización (comprobante, vendedor,
//   productos, impuestos de IVA) y los datos para crear clientes están en public.configuracion: se editan en
//   Configuración › Siigo. La cotización va siempre a nombre del cliente del lote; si no existe en Siigo, se crea (POST /v1/customers).
// Las columnas lotes.siigo_factura_id / siigo_factura guardan el id y el nombre de la cotización.
// El token (24 h) se guarda en public.siigo_sesion (solo la llave de servicio lo ve) y se renueva al vencer.
// Desplegar: npx supabase functions deploy siigo
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import {
  ajustesDeConfig, armarCliente, armarClienteNuevo, armarCotizacion, clienteDeSiigoNuevo, clientesDeSiigo, identificacion, ivasDeTarifa, leerTarifas, llaveIdempotencia, notasDeFactura, productosParaBolsas, situacionFactura, tarifaBolsa,
  type AjustesSiigo, type ClienteNuevo, type ClienteSiigoApi, type EstadoVenta, type FacturaSiigoApi, type ImpuestoSiigoApi, type ImpuestosSiigo, type LoteVenta, type NotaCreditoSiigoApi, type ProductoSiigoApi,
} from '../_shared/siigoVenta.ts'

/** Error para mostrarle al equipo tal cual. `status` es el de Siigo cuando el error viene de allá. */
class Aviso extends Error {
  constructor(mensaje: string, readonly status?: number) {
    super(mensaje)
  }
}

/** Variable de entorno obligatoria: si falta, se avisa cuál es en vez de llamar a Siigo a ciegas. */
function requerida(nombre: string): string {
  const v = (Deno.env.get(nombre) ?? '').trim()
  if (!v) throw new Aviso(`Falta la variable de entorno ${nombre} en la función de Siigo.`)
  return v
}

/** p. ej. https://api.siigo.com (sin / al final). */
const api = () => requerida('SIIGO_API_URL').replace(/\/+$/, '')
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const responder = (status: number, cuerpo: Record<string, unknown>) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

// ---------- Siigo ----------

/** Nombre de la app ante Siigo (obligatorio en cada petición): 3 a 100 letras o números, sin espacios. */
function partnerId(): string {
  const v = requerida('SIIGO_PARTNER_ID')
  if (!/^[a-zA-Z0-9]{3,100}$/.test(v)) throw new Aviso('SIIGO_PARTNER_ID debe tener de 3 a 100 letras o números, sin espacios.')
  return v
}

/** Siigo suele responder en menos de 2 s, pero recomienda esperar hasta 120 s al crear documentos. */
const ESPERA_LECTURA_MS = 30_000
const ESPERA_DOCUMENTO_MS = 120_000

/** fetch con límite de tiempo: si Siigo no responde, se avisa claro en vez de quedarse esperando. */
async function pedir(url: string, init: RequestInit, ms: number): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(ms) })
  } catch (e) {
    if (e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
      throw new Aviso('Siigo no respondió a tiempo. Intenta de nuevo en unos minutos.')
    }
    throw new Aviso('No se pudo conectar con Siigo. Revisa la conexión e intenta de nuevo.')
  }
}

// El token dura 24 h. Se guarda en memoria mientras viva la función y en public.siigo_sesion para que las demás
// instancias (y la siguiente vez que arranque la función) no pidan uno nuevo. Se renueva 10 min antes de vencer.
let cache: { usuario: string; token: string; vence: number } | null = null

async function token(admin: SupabaseClient, usuario: string, llave: string, nuevo = false): Promise<string> {
  if (!nuevo && cache && cache.usuario === usuario && cache.vence > Date.now()) return cache.token
  if (!nuevo) {
    const { data } = await admin.from('siigo_sesion').select('token, vence').eq('usuario', usuario).maybeSingle()
    const vence = data ? new Date(data.vence).getTime() : 0
    if (data?.token && vence > Date.now()) {
      cache = { usuario, token: data.token, vence }
      return data.token
    }
  }
  const res = await pedir(`${api()}/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Partner-Id': partnerId() },
    body: JSON.stringify({ username: usuario, access_key: llave }),
  }, ESPERA_LECTURA_MS)
  const cuerpo = await res.json().catch(() => ({}))
  if (!res.ok || !cuerpo.access_token) throw new Aviso('Siigo no aceptó el usuario API o la llave de acceso.')
  const segundos = Number(cuerpo.expires_in) || 86_400
  cache = { usuario, token: cuerpo.access_token, vence: Date.now() + (segundos - 600) * 1000 }
  // Si no se puede guardar, igual sirve en memoria: no se frena el envío por eso.
  const { error } = await admin.from('siigo_sesion').upsert({
    usuario, token: cache.token, vence: new Date(cache.vence).toISOString(), updated_at: new Date().toISOString(),
  })
  if (error) console.error('No se pudo guardar el token de Siigo:', error.message)
  return cache.token
}

/** Primer mensaje de error que devuelve Siigo ({ Errors: [{ Code, Message, Params }] }). */
function errorSiigo(cuerpo: unknown, status: number): string {
  const errores = (cuerpo as { Errors?: Array<{ Message?: string; Code?: string }> })?.Errors
  const m = errores?.map((e) => e.Message || e.Code).filter(Boolean).join(' · ')
  if (m) return `Siigo: ${m}`
  if (status === 401) return 'Siigo rechazó la sesión. Revisa el usuario API y la llave.'
  if (status === 429) return 'Siigo está recibiendo demasiadas peticiones. Espera un minuto y reenvía.'
  return `Siigo respondió con error ${status}.`
}

type Siigo = <T = Record<string, unknown>>(metodo: string, ruta: string, cuerpo?: unknown, extra?: Record<string, string>) => Promise<T>

function cliente(admin: SupabaseClient, usuario: string, llave: string): Siigo {
  return async (metodo, ruta, cuerpo, extra = {}) => {
    for (let intento = 0; intento < 2; intento++) {
      const res = await pedir(`${api()}${ruta}`, {
        method: metodo,
        headers: {
          Authorization: `Bearer ${await token(admin, usuario, llave, intento > 0)}`,
          'Partner-Id': partnerId(),
          'Content-Type': 'application/json',
          ...extra,
        },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      }, metodo === 'GET' ? ESPERA_LECTURA_MS : ESPERA_DOCUMENTO_MS)
      // Token vencido antes de tiempo: se pide otro una vez.
      if (res.status === 401 && intento === 0) continue
      const datos = await res.json().catch(() => ({}))
      if (!res.ok) throw new Aviso(errorSiigo(datos, res.status), res.status)
      return datos
    }
    throw new Aviso('Siigo rechazó la sesión. Revisa el usuario API y la llave.')
  }
}

/** Todos los productos de Siigo (paginado de a 100). */
async function todosLosProductos(siigo: Siigo): Promise<ProductoSiigoApi[]> {
  const productos: ProductoSiigoApi[] = []
  for (let pagina = 1; pagina <= 20; pagina++) {
    const r = await siigo<{ results?: ProductoSiigoApi[]; pagination?: { total_results?: number } }>('GET', `/v1/products?page=${pagina}&page_size=100`)
    productos.push(...(r.results ?? []))
    if (!r.results?.length || productos.length >= (r.pagination?.total_results ?? 0)) break
  }
  return productos
}

async function producto(siigo: Siigo, codigo: string): Promise<ProductoSiigoApi | null> {
  const r = await siigo<{ results?: ProductoSiigoApi[] }>('GET', `/v1/products?code=${encodeURIComponent(codigo)}`)
  return r.results?.find((p) => p.code === codigo) ?? null
}

type Lista<T> = { datos: T[]; error?: string }
const lista = <T,>(r: unknown): T[] => (Array.isArray(r) ? r : ((r as { results?: T[] })?.results ?? [])) as T[]
async function intentar<T>(siigo: Siigo, ruta: string): Promise<Lista<T>> {
  try {
    return { datos: lista<T>(await siigo('GET', ruta)) }
  } catch (e) {
    return { datos: [], error: e instanceof Error ? e.message : 'No se pudo leer.' }
  }
}

type DocTipo = { id: number; code?: string; name?: string; active?: boolean }
type Usuario = { id: number; username?: string; first_name?: string; last_name?: string; active?: boolean }
const comprobantes = (siigo: Siigo) => intentar<DocTipo>(siigo, '/v1/document-types?type=C')
const vendedores = async (siigo: Siigo): Promise<Lista<{ id: number; name?: string; active?: boolean }>> => {
  const r = await intentar<Usuario>(siigo, '/v1/users')
  return { ...r, datos: r.datos.map((u) => ({ id: u.id, name: [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username, active: u.active })) }
}

const impuestos = (siigo: Siigo) => intentar<ImpuestoSiigoApi>(siigo, '/v1/taxes')

/** Impuesto de Siigo de cada tarifa que usa la cotización: el configurado, o el único IVA activo de esa tarifa. */
async function impuestosDe(siigo: Siigo, a: AjustesSiigo, tarifas: number[]): Promise<ImpuestosSiigo> {
  const configurado: ImpuestosSiigo = { 19: a.iva19Id ?? undefined, 5: a.iva5Id ?? undefined }
  const faltan = tarifas.filter((t) => !configurado[t])
  if (!faltan.length) return configurado
  const l = await impuestos(siigo)
  const r: ImpuestosSiigo = { ...configurado }
  for (const t of faltan) {
    const ivas = ivasDeTarifa(l.datos, t)
    if (ivas.length === 1) { r[t] = ivas[0].id; continue }
    if (l.error) throw new Aviso(`No se pudieron leer los impuestos de Siigo. ${l.error}`)
    throw new Aviso(ivas.length
      ? `En Siigo hay varios IVA del ${t} %: elige cuál usar en Configuración › Siigo.`
      : `No hay ningún IVA del ${t} % activo en Siigo.`)
  }
  return r
}

/** El id configurado, o el único activo en Siigo. Si hay varios, hay que elegirlo en Configuración › Siigo. */
function unico(configurado: number | null, l: Lista<{ id: number; active?: boolean }>, que: string): number {
  if (configurado) return configurado
  const activos = l.datos.filter((x) => x.active !== false)
  if (activos.length === 1) return activos[0].id
  if (l.error) throw new Aviso(`No se pudo leer el ${que} de Siigo. ${l.error}`)
  throw new Aviso(activos.length
    ? `En Siigo hay varios: elige el ${que} en Configuración › Siigo.`
    : `No hay ningún ${que} activo en Siigo.`)
}

// ---------- acciones ----------

type Doc = { id: string; name: string }

async function enviar(admin: SupabaseClient, siigo: Siigo, a: AjustesSiigo, loteId: string) {
  const { data: lote, error } = await admin.from('lotes').select('*').eq('id', loteId).maybeSingle()
  if (error || !lote) throw new Aviso('No se encontró el lote.')
  const l = lote as LoteVenta & { siigo_factura_id: string | null; siigo_factura: string | null }

  const [docs, usuarios] = await Promise.all([
    a.documentoId ? null : comprobantes(siigo),
    a.vendedorId ? null : vendedores(siigo),
  ])
  // Tarifas que usa el lote (las suyas, o las de la configuración en los lotes de antes).
  const tarifas = leerTarifas(l.tarifas_iva, a.tarifas)
  const usadas = [...new Set([tarifas.torrefaccion, ...(l.bolsas ?? []).map((b) => tarifaBolsa(b, tarifas))])]
  const resueltos = {
    ...a,
    documentoId: unico(a.documentoId, docs ?? { datos: [] }, 'comprobante de cotización'),
    vendedorId: unico(a.vendedorId, usuarios ?? { datos: [] }, 'vendedor'),
    impuestos: await impuestosDe(siigo, a, usadas),
  }
  let venta: ReturnType<typeof armarCotizacion>
  try {
    venta = armarCotizacion(l, resueltos)
  } catch (e) {
    throw new Aviso(e instanceof Error ? e.message : 'Faltan datos para la cotización.')
  }

  // La cotización va siempre a nombre del cliente: debe existir en Siigo. Si no está, se crea (si está activado).
  const { identification } = venta.cotizacion.customer
  const clientes = await siigo<{ results?: Array<{ identification: string; active?: boolean }> }>(
    'GET', `/v1/customers?identification=${encodeURIComponent(identification)}`)
  const c = clientes.results?.find((x) => x.identification === identification)
  if (!c) {
    // Creación apagada: se crea a mano en Siigo.
    if (!a.crearClientes) throw new Aviso(`El cliente con identificación ${identification} no existe en Siigo. Créalo allá y reenvía.`)
    let nuevo: ReturnType<typeof armarCliente>
    try {
      nuevo = armarCliente(l, a)
    } catch (e) {
      throw new Aviso(e instanceof Error ? e.message : 'Faltan datos para crear el cliente en Siigo.')
    }
    await siigo('POST', '/v1/customers', nuevo)
  } else if (c.active === false) {
    throw new Aviso(`El cliente ${identification} está inactivo en Siigo.`)
  }

  // Productos: deben existir y estar activos. El inventario no se revisa: la cotización no descuenta bolsas
  // (las descuenta la factura que haga la contadora).
  for (const it of venta.cotizacion.items) {
    const p = await producto(siigo, it.code)
    if (!p) throw new Aviso(`El producto ${it.code} no existe en Siigo.`)
    if (p.active === false) throw new Aviso(`El producto ${it.code} está inactivo en Siigo.`)
  }

  const crear = (cuerpo: unknown) => siigo<Doc>('POST', '/v1/quotations', cuerpo, { 'Idempotency-Key': llaveIdempotencia(l) })
  let cot: Doc
  if (!l.siigo_factura_id) {
    // Primera vez: se crea (con idempotencia, así reenviar no la duplica).
    cot = await crear(venta.cotizacion)
  } else {
    // Reabierto: se actualiza la misma cotización. Si Siigo no deja (no existe o ya no se puede editar),
    // se crea otra que dice a cuál reemplaza, para que la contadora use la nueva.
    try {
      cot = await siigo<Doc>('PUT', `/v1/quotations/${l.siigo_factura_id}`, venta.cotizacion)
    } catch (e) {
      if (!(e instanceof Aviso) || ![404, 405].includes(e.status ?? 0)) throw e
      cot = await crear(armarCotizacion(l, resueltos, undefined, l.siigo_factura).cotizacion)
    }
  }

  const { error: errGuardar } = await admin.from('lotes').update({
    estado: 'Enviado', enviado_at: new Date().toISOString(),
    siigo_factura_id: cot.id, siigo_factura: cot.name ?? null, siigo_error: null, siigo_bolsas: l.bolsas ?? [],
    // Las tarifas con que se cotizó quedan en el lote (los de antes no las tenían).
    tarifas_iva: venta.tarifas,
  }).eq('id', loteId)
  // La cotización ya quedó en Siigo: si no se pudo anotar, se avisa con su número para no crear otra.
  if (errGuardar) throw new Aviso(`La cotización ${cot.name} quedó en Siigo, pero no se pudo anotar en el lote. Reenvía: no se duplica.`)
  return { cotizacion: cot.name, total: venta.total, totalUsd: venta.totalUsd }
}

/** Bolsas y drips para elegir al recibir o empacar: productos de Siigo con inventario, su precio y cuántas hay. */
async function productos(siigo: Siigo) {
  return { productos: productosParaBolsas(await todosLosProductos(siigo)) }
}

/** Clientes de Siigo: la primera página dice cuántas hay; las demás se piden de a 5 a la vez (máximo 5.000 clientes). */
async function clientes(siigo: Siigo) {
  type Pagina = { results?: ClienteSiigoApi[]; pagination?: { total_results?: number } }
  const ruta = (pagina: number) => `/v1/customers?page=${pagina}&page_size=100`
  const primera = await siigo<Pagina>('GET', ruta(1))
  const todos = [...(primera.results ?? [])]
  const paginas = Math.min(50, Math.ceil((primera.pagination?.total_results ?? 0) / 100))
  for (let desde = 2; desde <= paginas; desde += 5) {
    const grupo = Array.from({ length: Math.min(5, paginas - desde + 1) }, (_, i) => siigo<Pagina>('GET', ruta(desde + i)))
    for (const p of await Promise.all(grupo)) todos.push(...(p.results ?? []))
  }
  return { clientes: clientesDeSiigo(todos) }
}

/** Crea el cliente del formulario del lote en Siigo. Si ese documento ya existe, devuelve el de Siigo sin crear otro. */
async function crearCliente(siigo: Siigo, datos: ClienteNuevo | undefined) {
  if (!datos || typeof datos !== 'object') throw new Aviso('Faltan los datos del cliente.')
  let cuerpo: ReturnType<typeof armarClienteNuevo>
  try {
    cuerpo = armarClienteNuevo(datos)
  } catch (e) {
    throw new Aviso(e instanceof Error ? e.message : 'Faltan datos del cliente.')
  }
  const hay = await siigo<{ results?: ClienteSiigoApi[] }>('GET', `/v1/customers?identification=${encodeURIComponent(cuerpo.identification)}`)
  const existente = hay.results?.find((c) => identificacion(c.identification ?? '') === cuerpo.identification)
  if (existente) {
    const [c] = clientesDeSiigo([existente])
    if (!c) throw new Aviso(`El documento ${cuerpo.identification} ya está en Siigo, pero no como cliente activo (puede ser proveedor o estar inactivo). Revísalo allá.`)
    return { cliente: c, yaExistia: true }
  }
  await siigo('POST', '/v1/customers', cuerpo)
  return { cliente: clienteDeSiigoNuevo(datos), yaExistia: false }
}

/** Hora de Colombia (UTC-5) sin zona, como la que trae Siigo en metadata.created: "2026-12-02T15:41:34". */
const horaColombia = (iso: string) => new Date(new Date(iso).getTime() - 5 * 3_600_000).toISOString().slice(0, 19)

type Venta = { id: string; nombre: string; estado: EstadoVenta; saldo: number; notas: string }
type LoteFactura = {
  id: string; num_doc: string | null; estado: string; enviado_at: string | null; siigo_factura_id: string | null
  siigo_venta_id: string | null; siigo_venta: string | null
  siigo_venta_estado?: string | null; siigo_venta_saldo?: number | string | null; siigo_notas?: string | null
}

/** Notas crédito creadas desde esa fecha (YYYY-MM-DD). Siigo no deja filtrarlas por cliente ni por factura (máximo 2.000). */
async function notasCredito(siigo: Siigo, desde: string) {
  type Pagina = { results?: NotaCreditoSiigoApi[]; pagination?: { total_results?: number } }
  const ruta = (pagina: number) => `/v1/credit-notes?created_start=${desde}&page=${pagina}&page_size=100`
  const primera = await siigo<Pagina>('GET', ruta(1))
  const todas = [...(primera.results ?? [])]
  const paginas = Math.min(20, Math.ceil((primera.pagination?.total_results ?? 0) / 100))
  for (let n = 2; n <= paginas; n += 5) {
    const grupo = Array.from({ length: Math.min(5, paginas - n + 1) }, (_, i) => siigo<Pagina>('GET', ruta(n + i)))
    for (const p of await Promise.all(grupo)) todas.push(...(p.results ?? []))
  }
  return todas
}

/**
 * Factura de cada lote enviado y cómo quedó (vigente, con nota crédito parcial o anulada). Siigo no dice de qué cotización
 * salió una factura: se toma la última del cliente (mismo documento) creada después de enviar la cotización, y se anota en
 * el lote para que sea siempre la misma. El estado sí se revisa cada vez: la nota crédito llega después.
 */
async function facturas(admin: SupabaseClient, siigo: Siigo, loteIds: string[]) {
  const ids = [...new Set(loteIds)].slice(0, 100)
  const r: Record<string, Venta | null> = {}
  if (!ids.length) return { facturas: r }
  // Todas las columnas: así funciona aunque a la base le falten las del estado de la factura.
  const { data, error } = await admin.from('lotes').select('*').in('id', ids)
  if (error) throw new Aviso('No se pudieron leer los lotes.')

  // Una consulta por cliente, desde su envío más viejo.
  const porCliente = new Map<string, LoteFactura[]>()
  for (const l of (data ?? []) as LoteFactura[]) {
    const doc = identificacion(l.num_doc ?? '')
    r[l.id] = null
    if (l.estado !== 'Enviado' || !l.siigo_factura_id || !l.enviado_at || !doc) continue
    porCliente.set(doc, [...(porCliente.get(doc) ?? []), l])
  }

  const encontradas: Array<{ l: LoteFactura; f: FacturaSiigoApi }> = []
  const grupos = [...porCliente]
  for (let i = 0; i < grupos.length; i += 5) {
    await Promise.all(grupos.slice(i, i + 5).map(async ([doc, lotes]) => {
      const desde = lotes.map((l) => horaColombia(l.enviado_at!)).sort()[0]
      const lista = await siigo<{ results?: FacturaSiigoApi[] }>('GET',
        `/v1/invoices?customer_identification=${encodeURIComponent(doc)}&created_start=${desde.slice(0, 10)}&page_size=100`)
      // La más reciente primero.
      const recientes = (lista.results ?? []).filter((f) => f.metadata?.created)
        .sort((a, b) => b.metadata!.created!.localeCompare(a.metadata!.created!))
      for (const l of lotes) {
        const f = (l.siigo_venta_id && (recientes.find((x) => x.id === l.siigo_venta_id) ?? await facturaPorId(siigo, l.siigo_venta_id)))
          || recientes.find((x) => x.metadata!.created! >= horaColombia(l.enviado_at!))
        if (f) encontradas.push({ l, f })
        // La factura anotada ya no existe en Siigo (la borraron) y no hay otra: el lote vuelve a quedar pendiente.
        else if (l.siigo_venta_id) await anotar(admin, l.id, { siigo_venta_id: null, siigo_venta: null, siigo_venta_estado: null, siigo_venta_saldo: null, siigo_notas: null })
      }
    }))
  }
  if (!encontradas.length) return { facturas: r }

  // Una nota crédito es siempre posterior a su factura: basta con buscar desde la factura más vieja.
  const desde = encontradas.map(({ l, f }) => (f.metadata?.created ?? horaColombia(l.enviado_at!)).slice(0, 10)).sort()[0]
  const notas = await notasCredito(siigo, desde)
  for (const { l, f } of encontradas) {
    const s = situacionFactura(f, notas)
    const nombre = f.name ?? l.siigo_venta ?? f.id
    const nombres = s.notas.join(', ')
    r[l.id] = { id: f.id, nombre, estado: s.estado, saldo: s.saldo, notas: nombres }
    const igual = l.siigo_venta_id === f.id && l.siigo_venta_estado === s.estado && Number(l.siigo_venta_saldo) === s.saldo && (l.siigo_notas ?? '') === nombres
    if (!igual) {
      await anotar(admin, l.id, { siigo_venta_id: f.id, siigo_venta: nombre, siigo_venta_estado: s.estado, siigo_venta_saldo: s.saldo, siigo_notas: nombres || null })
    }
  }
  return { facturas: r }
}

/** La factura, o null si ya no existe en Siigo. */
async function facturaPorId(siigo: Siigo, id: string): Promise<FacturaSiigoApi | null> {
  try {
    return await siigo<FacturaSiigoApi>('GET', `/v1/invoices/${id}`)
  } catch (e) {
    if (e instanceof Aviso && e.status === 404) return null
    throw e
  }
}

/**
 * PDF de la factura del lote o, con `nota` (p. ej. "NC-1-25"), el de esa nota crédito. Solo los de la factura anotada en
 * el lote: no se aceptan ids sueltos, para que nadie abra facturas que no son de la torrefacción.
 */
async function pdf(admin: SupabaseClient, siigo: Siigo, loteId?: string, nota?: string) {
  if (!loteId) throw new Aviso('Falta el lote.')
  const { data: l, error } = await admin.from('lotes').select('siigo_venta_id').eq('id', loteId).maybeSingle()
  if (error) throw new Aviso('No se pudo leer el lote.')
  if (!l?.siigo_venta_id) throw new Aviso('Este lote todavía no tiene factura. Pulsa «Actualizar facturas» en Registros.')
  let ruta = `/v1/invoices/${l.siigo_venta_id}/pdf`
  if (nota) {
    const f = await facturaPorId(siigo, l.siigo_venta_id)
    if (!f) throw new Aviso('La factura ya no existe en Siigo.')
    // Sin fecha de la factura, desde el principio: la nota puede ser de cualquier día.
    const n = notasDeFactura(f, await notasCredito(siigo, (f.metadata?.created ?? '2020-01-01').slice(0, 10))).find((x) => x.name === nota)
    if (!n) throw new Aviso(`No se encontró la nota crédito ${nota} en Siigo.`)
    ruta = `/v1/credit-notes/${n.id}/pdf`
  }
  try {
    const r = await siigo<{ base64?: string }>('GET', ruta)
    if (!r.base64) throw new Aviso('Siigo no devolvió el PDF. Intenta de nuevo en unos minutos.')
    return { base64: r.base64 }
  } catch (e) {
    if (e instanceof Aviso && e.status === 404) throw new Aviso('El documento ya no existe en Siigo.')
    throw e
  }
}

async function anotar(admin: SupabaseClient, loteId: string, cambios: Record<string, unknown>) {
  const { error } = await admin.from('lotes').update(cambios).eq('id', loteId)
  if (error) console.error('No se pudo anotar la factura en el lote:', error.message)
}

/** Opciones de Configuración › Siigo: comprobantes de cotización, vendedores, productos (para la torrefacción) e IVA. */
async function catalogo(siigo: Siigo) {
  const [cotizaciones, usuarios, todos, taxes] = await Promise.all([comprobantes(siigo), vendedores(siigo), todosLosProductos(siigo), impuestos(siigo)])
  const ivas = (t: number) => ivasDeTarifa(taxes.datos, t).map((x) => ({ id: x.id, name: x.name, active: x.active }))
  return {
    cotizaciones, vendedores: usuarios,
    impuestos: { error: taxes.error, iva19: ivas(19), iva5: ivas(5) },
    productos: todos.filter((p) => p.active !== false).map((p) => ({ code: p.code, name: p.name, stock_control: p.stock_control })),
  }
}

// ---------- entrada ----------

interface Pedido {
  accion?: 'probar' | 'enviar' | 'productos' | 'catalogo' | 'clientes' | 'crear-cliente' | 'facturas' | 'pdf'
  loteId?: string; nota?: string; loteIds?: string[]; cliente?: ClienteNuevo
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return responder(405, { error: 'Método no permitido.' })

  const url = Deno.env.get('SUPABASE_URL')!
  const comoUsuario = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } })

  let pedido: Pedido
  try {
    pedido = await req.json()
  } catch {
    return responder(400, { error: 'Pedido no válido.' })
  }

  // Permisos con la sesión de quien llama: enviar y la lista de bolsas son del tablero; los clientes, de quien registra
  // o edita lotes; las facturas, del historial; probar y el catálogo, de configuración. Basta con uno de la lista.
  const permisos = pedido.accion === 'enviar' || pedido.accion === 'productos' ? ['tablero']
    : pedido.accion === 'clientes' || pedido.accion === 'crear-cliente' ? ['nuevo_lote', 'tablero']
    : pedido.accion === 'facturas' || pedido.accion === 'pdf' ? ['historial', 'tablero'] : ['configuracion']
  let puede = false
  for (const p of permisos) {
    const { data, error: errPermiso } = await comoUsuario.rpc('tiene_permiso', { p })
    if (errPermiso) return responder(401, { error: 'Inicia sesión de nuevo.' })
    if (data) { puede = true; break }
  }
  if (!puede) return responder(403, { error: 'Tu rol no puede hacer esto.' })

  // Usuario y llave solo desde los secretos: nunca llegan desde el navegador.
  // Lo fijo de Siigo (torrefacción y cliente) lo edita el equipo en Configuración › Siigo.
  const { data: config } = await admin.from('configuracion').select('*').limit(1).maybeSingle()
  const ajustes = ajustesDeConfig(config)
  const usuario = (Deno.env.get('SIIGO_USUARIO') ?? '').trim()
  const llave = (Deno.env.get('SIIGO_LLAVE') ?? '').trim()

  try {
    if (!usuario || !llave) throw new Aviso('Falta el usuario API o la llave de acceso de Siigo (secretos SIIGO_USUARIO y SIIGO_LLAVE).')
    const siigo = cliente(admin, usuario, llave)

    if (pedido.accion === 'probar') {
      await token(admin, usuario, llave, true)
      return responder(200, { ok: true })
    }
    if (pedido.accion === 'productos') return responder(200, await productos(siigo))
    if (pedido.accion === 'catalogo') return responder(200, await catalogo(siigo))
    if (pedido.accion === 'clientes') return responder(200, await clientes(siigo))
    if (pedido.accion === 'crear-cliente') return responder(200, await crearCliente(siigo, pedido.cliente))
    if (pedido.accion === 'facturas') return responder(200, await facturas(admin, siigo, Array.isArray(pedido.loteIds) ? pedido.loteIds : []))
    if (pedido.accion === 'pdf') return responder(200, await pdf(admin, siigo, pedido.loteId, pedido.nota))
    if (pedido.accion === 'enviar') {
      if (!pedido.loteId) throw new Aviso('Falta el lote.')
      try {
        return responder(200, await enviar(admin, siigo, ajustes, pedido.loteId))
      } catch (e) {
        const motivo = e instanceof Error ? e.message : 'No se pudo enviar.'
        await admin.from('lotes').update({ estado: 'Error', siigo_error: motivo }).eq('id', pedido.loteId)
        throw e
      }
    }
    return responder(400, { error: 'Acción no válida.' })
  } catch (e) {
    if (e instanceof Aviso) return responder(400, { error: e.message })
    console.error(e)
    const motivo = e instanceof Error ? e.message : 'Algo salió mal.'
    return responder(502, { error: `No se pudo hablar con Siigo. ${motivo}` })
  }
})
