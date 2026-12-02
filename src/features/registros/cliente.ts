// Cliente del lote. Ya no hay lista de clientes en la app: se buscan en Siigo, y lo que Siigo no tiene
// (sobre todo el celular) sale del último lote de ese cliente.
import { norm } from '../../lib/format'
import type { Database } from '../../types/database'
import { identificacion } from '../../../supabase/functions/_shared/siigoVenta'
import type { Registro } from './types'

export type TipoDoc = Database['public']['Enums']['tipo_documento']
export const TIPOS_DOC: readonly TipoDoc[] = ['CC', 'NIT']

export interface DatosFactura {
  /**
   * Era «¿requiere factura electrónica?». Ya no se pregunta ni se usa: se conserva el valor guardado.
   * El documento y el correo se guardan siempre.
   */
  factura: boolean
  tipoDoc: TipoDoc
  numDoc: string
  correo: string
}

/**
 * Documento del cliente (CC o NIT): obligatorio, porque la cotización en Siigo va siempre a nombre del cliente.
 * Acepta puntos, espacios y el dígito de verificación (900.123.456-7).
 */
export function errorDocumento(numDoc: string): string | undefined {
  const d = numDoc.replace(/[\s.]/g, '')
  if (!d) return 'Escribe el número de documento (cédula o NIT).'
  if (!/^\d{5,12}(-\d)?$/.test(d)) return 'Número de documento no válido.'
  return undefined
}

export const correoValido = (correo: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo.trim())

/** Cliente que ya trajo café: los datos de su último lote. */
export interface ClienteDeLotes {
  /** Solo dígitos, sin dígito de verificación (vacío si el lote no tenía documento). */
  identificacion: string
  nombre: string
  /** 10 dígitos, sin +57. */
  celular: string
  tipoDoc: TipoDoc
  numDoc: string
  correo: string
}

/** Un cliente por documento (o por nombre si no tiene), con los datos de su lote más reciente. */
export function clientesDeLotes(registros: readonly Registro[]): ClienteDeLotes[] {
  const vistos = new Set<string>()
  const r: ClienteDeLotes[] = []
  const recientes = [...registros].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.codigo.localeCompare(a.codigo, 'es', { numeric: true }))
  for (const l of recientes) {
    const id = identificacion(l.numDoc ?? '')
    const nombre = l.cliente.trim()
    const clave = id || `n:${norm(nombre)}`
    if (!nombre || vistos.has(clave)) continue
    vistos.add(clave)
    r.push({ identificacion: id, nombre, celular: l.celular.replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, ''), tipoDoc: l.tipoDoc, numDoc: l.numDoc ?? '', correo: l.correo ?? '' })
  }
  return r
}
