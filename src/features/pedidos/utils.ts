import { fecha, hoyISO, money, soloDigitos } from '../../lib/format'
import type { EdicionPedido, ItemConPrecio, ItemPedido, NuevoPedido, Pedido, PreciosPedido } from './types'

export const DETALLE_MAX = 1000
export const ENTREGA_MAX = 200

/** Link que se le comparte a los clientes para que monten su pedido. */
export const linkPedir = (origen = window.location.origin) => `${origen}/pedir`

/** Celular de 10 dígitos (quita +57, espacios y guiones). */
export const celularLimpio = (c: string) => {
  const d = soloDigitos(c)
  return d.length === 12 && d.startsWith('57') ? d.slice(2) : d
}

/** Tamaños del café tostado y de las bolsas para empacar, en gramos. */
export const TAMANOS_BOLSA = [125, 250, 340, 500, 2500] as const

/** "2.5 kg" o "340 g". */
export const tamanoTxt = (g: number) => (g >= 1000 ? `${String(g / 1000).replace('.', ',')} kg` : `${g} g`)

/** "unidades", "bolsas" o "kg", según el producto. */
export function unidadTxt(tipo: ItemPedido['tipo'], n: number) {
  if (tipo === 'Café en almendra') return 'kg'
  if (tipo === 'Bolsas para empacar') return n === 1 ? 'bolsa' : 'bolsas'
  return n === 1 ? 'unidad' : 'unidades'
}

/** El producto sin la cantidad: "Café tostado de 340 g, molido" · "Bolsa para empacar de 500 g" · "Café en almendra". */
export function nombreItem(i: Pick<ItemPedido, 'tipo' | 'gramos' | 'presentacion'>) {
  if (i.tipo === 'Café en almendra') return 'Café en almendra'
  if (i.tipo === 'Bolsas para empacar') return `Bolsa para empacar de ${tamanoTxt(i.gramos ?? 0)}`
  return `Café tostado de ${tamanoTxt(i.gramos ?? 0)}, ${(i.presentacion ?? 'Grano') === 'Grano' ? 'en grano' : 'molido'}`
}

/** "2 unidades de café tostado de 340 g, molido" · "10 bolsas para empacar de 500 g" · "3 kg de café en almendra". */
export function describirItem(i: ItemPedido) {
  if (i.tipo === 'Bolsas para empacar') return `${i.cantidad} ${unidadTxt(i.tipo, i.cantidad)} para empacar de ${tamanoTxt(i.gramos ?? 0)}`
  const n = nombreItem(i)
  return `${i.cantidad} ${unidadTxt(i.tipo, i.cantidad)} de ${n[0].toLowerCase()}${n.slice(1)}`
}

/** Mismo producto (para sumar cantidades en vez de repetir la línea). */
export const mismoItem = (a: ItemPedido, b: ItemPedido) =>
  a.tipo === b.tipo && a.gramos === b.gramos && a.presentacion === b.presentacion

/** El texto que se guarda: una línea por producto y luego las notas. */
export function armarDetalle(p: Pick<NuevoPedido, 'items' | 'detalle'>) {
  const lineas = p.items.map((i) => `• ${describirItem(i)}`)
  const notas = p.detalle.trim()
  if (!lineas.length) return notas
  const productos = lineas.join('\n')
  return notas ? `${productos}\n\nNotas: ${notas}` : productos
}

/** Total de las líneas con precio y cuántas no tienen precio en la lista. */
export function totalPedido(items: ItemConPrecio[]) {
  let total = 0
  let sinPrecio = 0
  for (const i of items) {
    if (i.precio == null) sinPrecio++
    else total += i.precio * i.cantidad
  }
  return { total, sinPrecio }
}

const numero = (v: unknown) => (typeof v === 'number' && isFinite(v) && v > 0 ? Math.round(v) : 0)
const porTamano = (v: unknown) => {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  return Object.fromEntries(TAMANOS_BOLSA.map((g) => [String(g), numero(o[String(g)])]))
}

/** La lista de precios tal como viene de la base (puede venir incompleta). */
export function leerPreciosPedido(v: unknown): PreciosPedido {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  return { tostado: porTamano(o.tostado), almendra: numero(o.almendra), bolsas: porTamano(o.bolsas) }
}

/** Mensaje de WhatsApp para el cliente. Pendiente: confirma lo que pidió. Despachado: avisa que salió, con factura y remisión. */
export function mensajeConfirmacion(p: Pedido) {
  const primerNombre = p.cliente.trim().split(/\s+/)[0]
  const despachado = p.estado === 'Despachado'
  const l = [despachado
    ? `Hola ${primerNombre}, tu pedido ${p.codigo} de Don Manolo ya fue despachado.`
    : `Hola ${primerNombre}, recibimos tu pedido ${p.codigo} en Don Manolo.`, '']
  if (p.items.length) {
    for (const i of p.items) l.push(`• ${describirItem(i)}${i.precio == null ? '' : ` — ${money(i.precio * i.cantidad)}`}`)
    const { total } = totalPedido(p.items)
    if (total > 0) l.push('', `Total: ${money(total)}`)
  } else {
    l.push(p.detalle.trim())
  }
  if (p.entrega) l.push(`Entrega: ${p.entrega}`)
  if (despachado) {
    l.push('', 'Te enviamos por aquí la factura y la remisión del pedido.', 'Cualquier duda, respóndenos por este chat. ¡Gracias por tu compra!')
  } else {
    if (p.paraCuando) l.push(`Para: ${p.paraCuando === hoyISO() ? 'hoy' : fecha(p.paraCuando)}`)
    if (p.items.length && p.notas) l.push(`Notas: ${p.notas}`)
    l.push('', '¿Está todo bien? Cualquier cambio, respóndenos por aquí. ¡Gracias!')
  }
  return l.join('\n').replace(/\n{3,}/g, '\n\n')
}

/** Abre el chat de WhatsApp del cliente con el mensaje ya escrito. */
export const linkConfirmacion = (p: Pedido) => `https://wa.me/57${p.celular}?text=${encodeURIComponent(mensajeConfirmacion(p))}`

/** Precio de la lista para una línea (null si no tiene). */
export function precioDeLista(lista: PreciosPedido | null | undefined, i: ItemPedido): number | null {
  if (!lista) return null
  const v = i.tipo === 'Café en almendra' ? lista.almendra
    : (i.tipo === 'Café tostado' ? lista.tostado : lista.bolsas)[String(i.gramos)]
  return v && v > 0 ? v : null
}

export type ErroresEdicion = Partial<Record<'cliente' | 'celular' | 'notas', string>>

/** Las mismas reglas que valida la base de datos (editar_pedido). */
export function validarEdicion(e: EdicionPedido): ErroresEdicion {
  const r: ErroresEdicion = {}
  if (e.cliente.trim().length < 2) r.cliente = 'Escribe el nombre del cliente.'
  if (!/^3\d{9}$/.test(celularLimpio(e.celular))) r.celular = 'El celular debe tener 10 dígitos y empezar por 3.'
  if (!e.items.length && e.notas.trim().length < 3) r.notas = 'Deja al menos un producto o escribe qué lleva.'
  return r
}

/** Las líneas guardadas en la base (descarta lo que no se entienda). */
export function leerItems(v: unknown): ItemConPrecio[] {
  if (!Array.isArray(v)) return []
  return v.flatMap((x): ItemConPrecio[] => {
    if (!x || typeof x !== 'object') return []
    const o = x as Record<string, unknown>
    if (o.tipo !== 'Café tostado' && o.tipo !== 'Café en almendra' && o.tipo !== 'Bolsas para empacar') return []
    return [{
      tipo: o.tipo,
      gramos: typeof o.gramos === 'number' ? o.gramos : null,
      presentacion: o.presentacion === 'Grano' || o.presentacion === 'Molido' ? o.presentacion : null,
      cantidad: numero(o.cantidad) || 1,
      precio: typeof o.precio === 'number' && o.precio > 0 ? o.precio : null,
    }]
  })
}

export type ErroresPedido = Partial<Record<Exclude<keyof NuevoPedido, 'items'>, string>>

/** Las mismas reglas que valida la base de datos (crear_pedido). */
export function validarPedido(p: NuevoPedido, hoy = hoyISO()): ErroresPedido {
  const e: ErroresPedido = {}
  if (p.cliente.trim().length < 2) e.cliente = 'Escribe tu nombre.'
  if (!/^3\d{9}$/.test(celularLimpio(p.celular))) e.celular = 'Escribe un celular de 10 dígitos que empiece por 3.'
  if (!p.items.length && p.detalle.trim().length < 3) e.detalle = 'Agrega un café o cuéntanos qué necesitas.'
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
