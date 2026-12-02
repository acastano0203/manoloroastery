import { hoyISO, soloDigitos } from '../../lib/format'
import type { NuevoPedido } from './types'

export const DETALLE_MAX = 1000

/** Link que se le comparte a los clientes para que monten su pedido. */
export const linkPedir = (origen = window.location.origin) => `${origen}/pedir`

/** Celular de 10 dígitos (quita +57, espacios y guiones). */
export const celularLimpio = (c: string) => {
  const d = soloDigitos(c)
  return d.length === 12 && d.startsWith('57') ? d.slice(2) : d
}

export type ErroresPedido = Partial<Record<keyof NuevoPedido, string>>

/** Las mismas reglas que valida la base de datos (crear_pedido). */
export function validarPedido(p: NuevoPedido, hoy = hoyISO()): ErroresPedido {
  const e: ErroresPedido = {}
  if (p.cliente.trim().length < 2) e.cliente = 'Escribe tu nombre.'
  if (!/^3\d{9}$/.test(celularLimpio(p.celular))) e.celular = 'Escribe un celular de 10 dígitos que empiece por 3.'
  if (p.detalle.trim().length < 3) e.detalle = 'Cuéntanos qué necesitas.'
  if (p.paraCuando && p.paraCuando < hoy) e.paraCuando = 'La fecha debe ser de hoy en adelante.'
  return e
}

/** "hace 5 min", "hace 3 h", "hace 2 días". */
export function haceCuanto(iso: string, ahora = Date.now()) {
  const min = Math.max(0, Math.floor((ahora - new Date(iso).getTime()) / 60_000))
  if (min < 1) return 'hace un momento'
  if (min < 60) return `hace ${min} min`
  const h = Math.floor(min / 60)
  if (h < 48) return `hace ${h} h`
  return `hace ${Math.floor(h / 24)} días`
}

/** Si el cliente lo necesita hoy o ya se pasó la fecha. */
export function urgencia(paraCuando: string | null, hoy = hoyISO()): 'vencido' | 'hoy' | null {
  if (!paraCuando) return null
  if (paraCuando < hoy) return 'vencido'
  return paraCuando === hoy ? 'hoy' : null
}
