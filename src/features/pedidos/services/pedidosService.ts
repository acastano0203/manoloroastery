import { supabase } from '../../../lib/supabase'
import type { Database } from '../../../types/database'
import type { AvisosWhatsapp, EdicionPedido, EstadoPedido, NuevoPedido, Pedido } from '../types'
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
  estado: f.estado,
  despachadoAt: f.despachado_at,
  creadoAt: f.created_at,
})

/** Lo usa el cliente, sin sesión. Devuelve el código del pedido (P-0012). */
export async function crearPedido(p: NuevoPedido): Promise<string> {
  const { data, error } = await supabase.rpc('crear_pedido', {
    p_cliente: p.cliente.trim(),
    p_celular: celularLimpio(p.celular),
    p_detalle: armarDetalle(p),
    p_para_cuando: p.paraCuando || null,
    p_items: p.items.map((i) => ({ tipo: i.tipo, gramos: i.gramos, presentacion: i.presentacion, variedad: i.variedad ?? null, proceso: i.proceso ?? null, cantidad: i.cantidad })),
    p_notas: p.detalle.trim(),
    p_entrega: p.entrega.trim(),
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
    p_items: e.items.map((i) => ({
      tipo: i.tipo, gramos: i.gramos, presentacion: i.presentacion, variedad: i.variedad ?? null, proceso: i.proceso ?? null, cantidad: i.cantidad, precio: i.precio,
    })),
    p_notas: e.notas.trim(),
    p_entrega: e.entrega.trim(),
  })
  if (error) throw error
}

export async function eliminarPedido(id: string): Promise<void> {
  const { error } = await supabase.from('pedidos').delete().eq('id', id)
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
