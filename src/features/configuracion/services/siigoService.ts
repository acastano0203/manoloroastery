// Conexión con Siigo a través de la Edge Function "siigo" (supabase/functions/siigo): la llave de acceso vive en sus
// secretos, nunca en el navegador. La función revisa los permisos con la sesión de quien llama.

import { supabase } from '../../../lib/supabase'
import type { ClienteDeSiigo, ClienteNuevo, EstadoVenta, ProductoBolsa } from '../../../../supabase/functions/_shared/siigoVenta'

export type { ClienteDeSiigo, ClienteNuevo, ProductoBolsa }

async function llamar<T>(cuerpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('siigo', { body: cuerpo })
  if (error) {
    // La función responde { error } con el motivo; supabase-js lo deja en error.context (la respuesta).
    const ctx = (error as { context?: Response }).context
    const motivo = ctx && typeof ctx.json === 'function' ? await ctx.json().then((j) => j?.error).catch(() => null) : null
    throw new Error(motivo || 'No se pudo conectar con Siigo. Revisa que la función «siigo» esté publicada.')
  }
  return data as T
}

/** Prueba el usuario API y la llave guardados en los secretos de la función. */
export async function probarConexionSiigo(): Promise<void> {
  await llamar({ accion: 'probar' })
}

/** Crea (o actualiza, si se reabrió) la cotización del lote en Siigo. Lanza un error con el motivo si no se pudo. */
export async function enviarLoteASiigo(loteId: string): Promise<{ cotizacion: string; total: number; totalUsd: number | null }> {
  return llamar({ accion: 'enviar', loteId })
}

/** Bolsas y drips para elegir en el lote: productos de Siigo con inventario, su precio de venta y cuántas hay. */
export async function listarBolsasSiigo(): Promise<ProductoBolsa[]> {
  const r = await llamar<{ productos: ProductoBolsa[] }>({ accion: 'productos' })
  return r.productos ?? []
}

/** Clientes activos de Siigo, para buscarlos al registrar un lote. */
export async function listarClientesSiigo(): Promise<ClienteDeSiigo[]> {
  const r = await llamar<{ clientes: ClienteDeSiigo[] }>({ accion: 'clientes' })
  return r.clientes ?? []
}

/** Crea el cliente en Siigo. Si su documento ya estaba allá, devuelve ese (yaExistia) sin crear otro. */
export async function crearClienteSiigo(cliente: ClienteNuevo): Promise<{ cliente: ClienteDeSiigo; yaExistia: boolean }> {
  return llamar({ accion: 'crear-cliente', cliente })
}

/** Factura de venta de Siigo de un lote (id y nombre, p. ej. FV-1-3151) y cómo quedó tras anulaciones y notas crédito. */
export interface FacturaSiigo {
  id: string
  nombre: string
  /** Puede faltar si la función no está actualizada. */
  estado?: EstadoVenta
  saldo?: number
  notas?: string
}

/**
 * Factura de cada lote enviado: la última del cliente creada después de enviar la cotización (null: pendiente).
 * La función la anota en el lote, así que siempre es la misma; si sigue vigente o se anuló se consulta cada vez.
 */
export async function consultarFacturasSiigo(loteIds: string[]): Promise<Record<string, FacturaSiigo | null>> {
  const r = await llamar<{ facturas: Record<string, FacturaSiigo | null> }>({ accion: 'facturas', loteIds })
  return r.facturas ?? {}
}

/** PDF de la factura de Siigo del lote o, con `nota` (p. ej. "NC-1-25"), el de esa nota crédito. */
export async function pdfDeSiigo(loteId: string, nota?: string): Promise<Blob> {
  const { base64 } = await llamar<{ base64: string }>({ accion: 'pdf', loteId, nota })
  return new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'application/pdf' })
}

interface ItemCatalogo { id?: number; code?: string; name?: string; active?: boolean; stock_control?: boolean }
type ListaCatalogo = { datos: ItemCatalogo[]; error?: string }
export interface CatalogoSiigo {
  cotizaciones: ListaCatalogo
  vendedores: ListaCatalogo
  productos: ItemCatalogo[]
  /** IVA activos de Siigo del 19 % y del 5 % (GET /v1/taxes). Puede faltar si la función no está actualizada. */
  impuestos?: { error?: string; iva19: ItemCatalogo[]; iva5: ItemCatalogo[] }
}

/** Opciones de Configuración › Siigo: comprobantes de cotización, vendedores, productos e impuestos de IVA. */
export async function consultarCatalogoSiigo(): Promise<CatalogoSiigo> {
  return llamar({ accion: 'catalogo' })
}
