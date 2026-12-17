import { supabase } from '../../../lib/supabase'
import { esAutomatico } from '../caja'
import type { DatosMovimiento, Movimiento, TipoMovimiento } from '../types'

const POR_PEDIDO = 1000

/** Todos los movimientos, del más nuevo al más viejo. Van completos porque el saldo sale de sumarlos. */
export async function listarMovimientos(): Promise<Movimiento[]> {
  const todos: Movimiento[] = []
  for (let desde = 0; ; desde += POR_PEDIDO) {
    const { data, error } = await supabase.from('caja_menor').select('id, tipo, fecha, concepto, valor, metodo, lote_id, pedido_id')
      .is('eliminado_at', null)
      .order('fecha', { ascending: false }).order('created_at', { ascending: false }).order('id')
      .range(desde, desde + POR_PEDIDO - 1)
    if (error) throw error
    todos.push(...data.map((f) => ({
      id: f.id, tipo: f.tipo, fecha: f.fecha, concepto: f.concepto, valor: Number(f.valor), metodo: f.metodo, loteId: f.lote_id, pedidoId: f.pedido_id,
    })))
    if (data.length < POR_PEDIDO) return todos
  }
}

const aFila = (d: DatosMovimiento) => ({ fecha: d.fecha, concepto: d.concepto.trim(), valor: d.valor, metodo: d.metodo })

export async function crearMovimiento(tipo: TipoMovimiento, d: DatosMovimiento): Promise<void> {
  const { error } = await supabase.from('caja_menor').insert({ tipo, ...aFila(d) })
  if (error) throw error
}

export async function editarMovimiento(id: string, d: DatosMovimiento): Promise<void> {
  const { error } = await supabase.from('caja_menor').update(aFila(d)).eq('id', id)
  if (error) throw error
}

/** Los que entraron solos se marcan como eliminados (si se borraran, volverían a entrar con el próximo cambio del lote). */
export async function eliminarMovimiento(m: Movimiento): Promise<void> {
  const tabla = supabase.from('caja_menor')
  const { error } = esAutomatico(m)
    ? await tabla.update({ eliminado_at: new Date().toISOString() }).eq('id', m.id)
    : await tabla.delete().eq('id', m.id)
  if (error) throw error
}
