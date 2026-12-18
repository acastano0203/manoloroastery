import { supabase } from '../../../lib/supabase'
import type { Database } from '../../../types/database'
import type { AvisosWhatsapp, DatosCobro, EdicionPedido, EstadoPedido, ItemPedido, NuevoPedido, Pedido, ProductoCatalogo } from '../types'
import { armarDetalle, celularLimpio, leerItems, leerVariedades } from '../utils'

type Fila = Database['public']['Tables']['pedidos']['Row']

const aPedido = (f: Fila): Pedido => ({
  id: f.id,
  codigo: f.codigo,
  cliente: f.cliente,
  celular: f.celular,
  detalle: f.detalle,
  paraCuando: f.para_cuando,
  items: leerItems(f.items),
  notas: f.notas ?? '',
  entrega: f.entrega ?? '',
  envio: f.envio ?? 0,
  estado: f.estado,
  despachadoAt: f.despachado_at,
  correo: f.correo ?? '',
  pago: f.pago ?? '',
  factura: f.factura ?? 'Normal',
  docTipo: f.doc_tipo ?? '',
  docNum: f.doc_num ?? '',
  razonSocial: f.razon_social ?? '',
  remisionEnviadaAt: f.remision_enviada_at ?? null,
  creadoAt: f.created_at,
})

const cobroRpc = (c: DatosCobro) => ({
  correo: c.correo.trim(), pago: c.pago, factura: c.factura, docTipo: c.docTipo, docNum: c.docNum.trim(), razonSocial: c.razonSocial.trim(),
})
const itemRpc = (i: ItemPedido) => ({
  tipo: i.tipo, gramos: i.gramos, presentacion: i.presentacion, variedad: i.variedad ?? null, proceso: i.proceso ?? null,
  producto: i.producto ?? null, cantidad: i.cantidad,
})

/** Lo usa el cliente, sin sesión. Devuelve el código del pedido (P-0012). */
export async function crearPedido(p: NuevoPedido): Promise<string> {
  const { data, error } = await supabase.rpc('crear_pedido', {
    p_cliente: p.cliente.trim(),
    p_celular: celularLimpio(p.celular),
    p_detalle: armarDetalle(p),
    p_para_cuando: p.paraCuando || null,
    p_items: p.items.map(itemRpc),
    p_notas: p.detalle.trim(),
    p_entrega: p.entrega.trim(),
    p_cobro: cobroRpc(p),
  })
  if (error) throw error
  return data
}

/** Opciones del link público (sin sesión): las variedades que se ofrecen. */
export async function obtenerOpcionesPedido(): Promise<{ variedades: string[] }> {
  const { data, error } = await supabase.rpc('opciones_pedido')
  if (error) throw error
  const o = data && typeof data === 'object' && !Array.isArray(data) ? data : {}
  return { variedades: leerVariedades((o as Record<string, unknown>).variedades) }
}

/** Todos los pendientes y los últimos despachados. */
export async function listarPedidos(despachados = 30): Promise<Pedido[]> {
  const [pend, desp] = await Promise.all([
    supabase.from('pedidos').select('*').eq('estado', 'Pendiente').order('created_at'),
    supabase.from('pedidos').select('*').eq('estado', 'Despachado').order('despachado_at', { ascending: false }).limit(despachados),
  ])
  if (pend.error) throw pend.error
  if (desp.error) throw desp.error
  return [...pend.data, ...desp.data].map(aPedido)
}

export async function cambiarEstadoPedido(id: string, estado: EstadoPedido): Promise<void> {
  const { error } = await supabase.from('pedidos').update({ estado }).eq('id', id)
  if (error) throw error
}

/** El equipo corrige el pedido (cliente, celular, fecha, productos con precio y notas). */
export async function editarPedido(id: string, e: EdicionPedido): Promise<void> {
  const { error } = await supabase.rpc('editar_pedido', {
    p_id: id,
    p_cliente: e.cliente.trim(),
    p_celular: celularLimpio(e.celular),
    p_detalle: armarDetalle({ items: e.items, detalle: e.notas }),
    p_para_cuando: e.paraCuando || null,
    p_items: e.items.map((i) => ({ ...itemRpc(i), precio: i.precio })),
    p_notas: e.notas.trim(),
    p_entrega: e.entrega.trim(),
    p_cobro: cobroRpc(e),
    p_envio: Math.max(0, Math.round(e.envio)),
  })
  if (error) throw error
}

export async function eliminarPedido(id: string): Promise<void> {
  const { error } = await supabase.from('pedidos').delete().eq('id', id)
  if (error) throw error
}

// ---------- vitrina ----------

/** Los cafés de la vitrina. El cliente solo recibe los que están a la venta; Configuración pide todos. */
export async function listarCatalogo(todos = false): Promise<ProductoCatalogo[]> {
  let consulta = supabase.from('productos_catalogo').select('*').order('orden')
  if (!todos) consulta = consulta.eq('activo', true)
  const { data, error } = await consulta
  if (error) throw error
  return data.map((f) => ({
    slug: f.slug, nombre: f.nombre, categoria: f.categoria, descripcion: f.descripcion, notas: f.notas, imagen: f.imagen,
    precios: (f.precios ?? {}) as Record<string, number>, activo: f.activo,
  }))
}

export async function guardarProductoCatalogo(p: Pick<ProductoCatalogo, 'slug' | 'precios' | 'activo'>): Promise<void> {
  const { error } = await supabase.from('productos_catalogo').update({ precios: p.precios, activo: p.activo }).eq('slug', p.slug)
  if (error) throw error
}

// ---------- recordatorio por WhatsApp ----------

export async function obtenerAvisos(): Promise<AvisosWhatsapp> {
  const { data, error } = await supabase.from('avisos_whatsapp').select('*').single()
  if (error) throw error
  return { activo: data.activo, celular: data.celular ?? '', apikey: data.apikey ?? '', ultimoEnvio: data.ultimo_envio }
}

export async function guardarAvisos(a: Pick<AvisosWhatsapp, 'activo' | 'celular' | 'apikey'>): Promise<void> {
  const { error } = await supabase
    .from('avisos_whatsapp')
    .update({
      activo: a.activo,
      celular: celularLimpio(a.celular) || null,
      apikey: a.apikey.trim() || null,
      url_app: window.location.origin,
    })
    .eq('unica', true)
  if (error) throw error
}

/** Manda ya un mensaje de prueba (o los pendientes, si hay). */
export async function probarAviso(): Promise<void> {
  const { error } = await supabase.rpc('probar_aviso_whatsapp')
  if (error) throw error
}

/** Lo que respondió CallMeBot al último envío. Sin respuesta aún: código null. */
export async function respuestaAviso(): Promise<{ codigo: number | null; respuesta: string | null } | null> {
  const { data, error } = await supabase.rpc('respuesta_aviso_whatsapp')
  if (error) throw error
  return data[0] ?? null
}
