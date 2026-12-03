import { supabase } from '../../../lib/supabase'
import type { Database } from '../../../types/database'
import { leerTarifas } from '../../../../supabase/functions/_shared/siigoVenta'
import type { AjustesSiigo, Configuracion } from '../types'
import type { PreciosPedido } from '../../pedidos/types'
import { leerPreciosPedido, leerVariedades } from '../../pedidos/utils'

type Fila = Database['public']['Tables']['configuracion']['Row']

const aAjustesSiigo = (d: Fila): AjustesSiigo => ({
  tostion: d.siigo_producto_tostion ?? 'STORRE',
  cotizacionId: d.siigo_cotizacion_id ?? null,
  vendedorId: d.siigo_vendedor_id ?? null,
  consumidorFinal: d.siigo_consumidor_final ?? '222222222222',
  crearClientes: d.siigo_crear_clientes ?? true,
  direccion: d.siigo_direccion ?? '',
  departamento: d.siigo_departamento ?? '',
  ciudad: d.siigo_ciudad ?? '',
  tarifas: leerTarifas({ torrefaccion: d.iva_torrefaccion, empaque: d.iva_empaque, cafe_tostado: d.iva_cafe_tostado }),
  iva19Id: d.siigo_iva19_id ?? null,
  iva5Id: d.siigo_iva5_id ?? null,
})

export async function obtenerConfiguracion(): Promise<Configuracion> {
  const { data, error } = await supabase.from('configuracion').select('*').limit(1).single()
  if (error) throw error
  const variedades = leerVariedades(data.variedades_pedido)
  return {
    id: data.id,
    precios: { lb: data.precio_lb, p340: data.precio_340, p500: data.precio_500, p2500: data.precio_2500, pDrip: data.precio_drip },
    preciosPedido: leerPreciosPedido(data.precios_pedido, variedades),
    variedadesPedido: variedades,
    siigo: aAjustesSiigo(data),
  }
}

/** Variedades y lista de precios de los pedidos del link (Configuración › Pedidos: variedades y precios). */
export async function guardarPreciosPedido(id: string, p: PreciosPedido, variedades: string[]): Promise<void> {
  const { error } = await supabase.from('configuracion').update({ precios_pedido: { ...p }, variedades_pedido: variedades }).eq('id', id)
  if (error) throw error
}

/** Guarda los ids y códigos de Siigo (Configuración › Siigo). */
export async function guardarAjustesSiigo(id: string, a: AjustesSiigo): Promise<void> {
  const { error } = await supabase
    .from('configuracion')
    .update({
      siigo_producto_tostion: a.tostion.trim() || 'STORRE',
      siigo_cotizacion_id: a.cotizacionId,
      siigo_vendedor_id: a.vendedorId,
      siigo_consumidor_final: a.consumidorFinal.trim() || '222222222222',
      siigo_crear_clientes: a.crearClientes,
      siigo_direccion: a.direccion.trim(),
      siigo_departamento: a.departamento.trim(),
      siigo_ciudad: a.ciudad.trim(),
      iva_torrefaccion: a.tarifas.torrefaccion,
      iva_empaque: a.tarifas.empaque,
      iva_cafe_tostado: a.tarifas.cafe_tostado,
      siigo_iva19_id: a.iva19Id,
      siigo_iva5_id: a.iva5Id,
    })
    .eq('id', id)
  if (error) throw error
}

export async function guardarConfiguracion(c: Configuracion): Promise<void> {
  const { error } = await supabase
    .from('configuracion')
    .update({
      precio_lb: c.precios.lb,
    })
    .eq('id', c.id)
  if (error) throw error
}
