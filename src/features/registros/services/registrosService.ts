import { supabase } from '../../../lib/supabase'
import type { Database } from '../../../types/database'
import { leerTarifas } from '../../../../supabase/functions/_shared/siigoVenta'
import type { Precios, TarifasIva } from '../../configuracion/types'
import type { Almacenamiento, CantidadBolsas, Descripciones, Empaque, Estado, Etapa, Molienda, Presentacion, Registro, RegistroDatos } from '../types'

type Fila = Database['public']['Tables']['lotes']['Row']

const aRegistro = (f: Fila): Registro => ({
  id: f.id,
  codigo: f.codigo,
  clienteId: f.cliente_id,
  fecha: f.fecha,
  cliente: f.cliente,
  celular: f.celular,
  factura: f.factura,
  tipoDoc: f.tipo_doc,
  numDoc: f.num_doc,
  correo: f.correo,
  pago: f.pago,
  proceso: f.proceso,
  kilos: Number(f.kilos),
  humedad: f.humedad_pct === null ? null : Number(f.humedad_pct),
  densidad: f.densidad_gl === null ? null : Number(f.densidad_gl),
  gramos: f.gramos === null ? null : Number(f.gramos),
  gramosSobranteTrilla: f.gramos_sobrante_trilla ?? null,
  n340: f.n340,
  n500: f.n500,
  n2500: f.n2500,
  nDrip: f.n_drip,
  bolsas: Array.isArray(f.bolsas) ? f.bolsas : [],
  bolsasCliente: f.bolsas_cliente,
  gramosTostado: f.gramos_tostado,
  gramosSobrante: f.gramos_sobrante,
  estado: f.estado,
  siigoFactura: f.siigo_factura,
  siigoVenta: f.siigo_venta ?? null,
  siigoVentaEstado: f.siigo_venta_estado ?? null,
  siigoVentaSaldo: f.siigo_venta_saldo === null || f.siigo_venta_saldo === undefined ? null : Number(f.siigo_venta_saldo),
  siigoNotas: f.siigo_notas ?? null,
  siigoError: f.siigo_error,
  etapa: f.etapa,
  llegada: f.llegada,
  entregadoAt: f.entregado_at,
  reabiertoAt: f.reabierto_at,
  almacenamiento: f.almacenamiento && f.almacen_dias && f.almacen_gramos && f.almacen_marcado && f.almacen_foto
    ? { dias: f.almacen_dias, gramos: f.almacen_gramos, unidad: f.almacen_unidad, marcado: f.almacen_marcado, foto: f.almacen_foto }
    : null,
  precios: { lb: f.precio_lb, p340: f.precio_340, p500: f.precio_500, p2500: f.precio_2500, pDrip: f.precio_drip },
  tarifasIva: f.tarifas_iva ? leerTarifas(f.tarifas_iva) : null,
  tipoFactura: f.tipo_factura ?? null,
  moneda: f.moneda ?? 'COP',
  tasaCambio: f.tasa_cambio === null || f.tasa_cambio === undefined ? null : Number(f.tasa_cambio),
  descripciones: f.descripciones ?? {},
  fechasEtapas: f.fechas_etapas ?? {},
  presentacion: f.presentacion,
  molienda: f.molienda,
  gramosMolido: f.gramos_molido ?? null,
})

/** Columnas del lote. Los precios y las tarifas de IVA son los vigentes al guardar. */
const aFila = (d: RegistroDatos, p: Precios, tarifas: TarifasIva) => ({
  codigo: d.codigo.trim(),
  cliente_id: d.clienteId,
  fecha: d.fecha,
  cliente: d.cliente.trim(),
  celular: d.celular.replace(/\D/g, ''),
  factura: d.factura,
  tipo_doc: d.tipoDoc,
  // El documento y el correo se guardan siempre: la cotización en Siigo va a nombre del cliente.
  num_doc: d.numDoc.replace(/[\s.]/g, ''),
  correo: d.correo.trim(),
  pago: d.pago,
  proceso: d.proceso,
  kilos: d.kilos,
  humedad_pct: d.humedad,
  densidad_gl: d.densidad,
  gramos: d.gramos,
  gramos_sobrante_trilla: d.gramosSobranteTrilla,
  n340: d.n340,
  n500: d.n500,
  n2500: d.n2500,
  n_drip: d.nDrip,
  bolsas: d.bolsas ?? [],
  bolsas_cliente: d.bolsasCliente,
  gramos_tostado: d.gramosTostado,
  gramos_sobrante: d.gramosSobrante,
  precio_lb: p.lb,
  precio_340: p.p340,
  precio_500: p.p500,
  precio_2500: p.p2500,
  precio_drip: p.pDrip,
  tarifas_iva: tarifas,
  tipo_factura: d.tipoFactura,
  moneda: d.moneda,
  tasa_cambio: d.moneda === 'USD' ? d.tasaCambio : null,
})

export async function listarRegistros(): Promise<Registro[]> {
  const { data, error } = await supabase.from('lotes').select('*').order('numero', { ascending: false })
  if (error) throw error
  return data.map(aRegistro)
}

export async function obtenerRegistro(id: string): Promise<Registro> {
  const { data, error } = await supabase.from('lotes').select('*').eq('id', id).single()
  if (error) throw error
  return aRegistro(data)
}

export async function crearRegistro(datos: RegistroDatos, precios: Precios, tarifas: TarifasIva, descripciones: Descripciones = {}): Promise<Registro> {
  const { data, error } = await supabase.from('lotes')
    .insert({ ...aFila(datos, precios, tarifas), descripciones: limpiarDescripciones(descripciones) }).select().single()
  if (error) throw error
  return aRegistro(data)
}

/** Guarda cambios. Vuelve a "Pendiente" porque cambió lo que se va a enviar. Sin descripciones, deja las que había. */
export async function actualizarRegistro(id: string, datos: RegistroDatos, precios: Precios, tarifas: TarifasIva, descripciones?: Descripciones): Promise<Registro> {
  const { data, error } = await supabase
    .from('lotes')
    .update({ ...aFila(datos, precios, tarifas), ...(descripciones ? { descripciones: limpiarDescripciones(descripciones) } : {}), estado: 'Pendiente' })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return aRegistro(data)
}

export async function cambiarEstado(id: string, estado: Estado): Promise<void> {
  const cambios = estado === 'Enviado' ? { estado, enviado_at: new Date().toISOString() } : { estado }
  const { error } = await supabase.from('lotes').update(cambios).eq('id', id)
  if (error) throw error
}

/** Lo que se anota al pasar de etapa: el café a tostar (y el sobrante de la trilla) al tostar; bolsas, drips y peso tostado al empacar. */
export type DatosPaso = (
  | { gramos: number; gramosSobranteTrilla: number | null }
  | (Empaque & { gramosTostado: number; presentacion: Presentacion; molienda: Molienda | null; gramosMolido?: number | null })
  /**
   * Al entregar: null si no requiere almacenamiento; si requiere, con la foto por subir.
   * Con las bolsas, drips y café tostado que se agregaron o cambiaron al entregar.
   */
  | ({ almacenamiento: (Omit<Almacenamiento, 'foto'> & { foto: File }) | null } & Partial<CantidadBolsas>)
) & {
  /** Todas las descripciones del lote, con la de la etapa nueva ya puesta. */
  descripciones?: Descripciones
}

/** Sube la foto del almacenamiento a la carpeta "lotes" y devuelve su ruta. */
async function subirFotoAlmacen(loteId: string, foto: File): Promise<string> {
  const ext = (foto.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
  const ruta = `${loteId}/almacenamiento/${Date.now()}.${ext}`
  const { error } = await supabase.storage.from('lotes').upload(ruta, foto, { contentType: foto.type || 'image/jpeg' })
  if (error) throw error
  return ruta
}

const aCambios = async (id: string, datos?: DatosPaso) => {
  if (!datos) return {}
  const { descripciones, ...d } = datos
  return { ...(descripciones ? { descripciones: limpiarDescripciones(descripciones) } : {}), ...(await cambiosDelPaso(id, d)) }
}

const cambiosDelPaso = async (id: string, d: DatosPaso) => {
  if ('gramos' in d) return { gramos: d.gramos, gramos_sobrante_trilla: d.gramosSobranteTrilla }
  if ('almacenamiento' in d) {
    const a = d.almacenamiento
    const bolsas = {
      ...(d.bolsas ? { bolsas: d.bolsas } : {}),
      ...(d.n340 !== undefined ? { n340: d.n340 } : {}), ...(d.n500 !== undefined ? { n500: d.n500 } : {}),
      ...(d.n2500 !== undefined ? { n2500: d.n2500 } : {}), ...(d.nDrip !== undefined ? { n_drip: d.nDrip } : {}),
    }
    if (!a) return { ...bolsas, almacenamiento: false, almacen_dias: null, almacen_gramos: null, almacen_unidad: 'g' as const, almacen_marcado: null, almacen_foto: null }
    return {
      ...bolsas,
      almacenamiento: true, almacen_dias: a.dias, almacen_gramos: a.gramos, almacen_unidad: a.unidad, almacen_marcado: a.marcado.trim(),
      almacen_foto: await subirFotoAlmacen(id, a.foto),
    }
  }
  return {
    n340: d.n340, n500: d.n500, n2500: d.n2500, n_drip: d.nDrip, bolsas: d.bolsas ?? [], bolsas_cliente: d.bolsasCliente, gramos_tostado: d.gramosTostado,
    gramos_sobrante: d.gramosSobrante,
    // La base solo acepta molienda si es molido.
    presentacion: d.presentacion, molienda: d.presentacion === 'Molido' ? d.molienda : null,
    ...(d.gramosMolido !== undefined ? { gramos_molido: d.gramosMolido } : {}),
  }
}

/** Mueve el lote de etapa. Al entregar guarda la hora; si se devuelve, la borra. */
export async function cambiarEtapa(id: string, etapa: Etapa, datos?: DatosPaso): Promise<void> {
  const entregado_at = etapa === 'Entregado' ? new Date().toISOString() : null
  const { error } = await supabase.from('lotes').update({ ...(await aCambios(id, datos)), etapa, entregado_at }).eq('id', id)
  if (error) throw error
}

/** Sin espacios de sobra y sin las etapas que quedaron vacías. */
function limpiarDescripciones(d: Descripciones): Descripciones {
  return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v?.trim() ?? '']).filter(([, v]) => v))
}

/** Guarda las descripciones de las etapas (desde el detalle del lote). */
export async function guardarDescripciones(id: string, descripciones: Descripciones): Promise<void> {
  const { error } = await supabase.from('lotes').update({ descripciones: limpiarDescripciones(descripciones) }).eq('id', id)
  if (error) throw error
}

export async function eliminarRegistro(id: string): Promise<void> {
  const { data, error } = await supabase.from('lotes').delete().eq('id', id).select('id')
  // Con abonos anotados la base no deja borrarlo directo: se borran juntos (solo quien administra).
  if (error?.code === '23503') return eliminarRegistroEnviado(id)
  if (error) throw error
  if (!data.length) throw new Error('No se pudo eliminar: el lote ya no existe, ya se envió a Siigo o tu rol no lo permite.')
}

/** Borra un lote ya enviado a Siigo (o con abonos), con sus abonos. La base solo se lo permite a quien administra. */
export async function eliminarRegistroEnviado(id: string): Promise<void> {
  const { error } = await supabase.rpc('eliminar_lote_enviado', { p_id: id })
  if (error) throw error
}
