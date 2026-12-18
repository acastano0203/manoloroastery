import { fecha, hoyISO, money, soloDigitos } from '../../lib/format'
import { nombreItem, tamanoTxt, unidadTxt } from '../../../supabase/functions/_shared/pedidoItems'
import type { DatosCobro, EdicionPedido, ItemConPrecio, ItemPedido, NuevoPedido, Pedido, PagoPedido, PreciosPedido, Proceso, ProductoCatalogo, Variedad } from './types'

export const DETALLE_MAX = 1000
export const ENTREGA_MAX = 200
/** Envío que se agrega siempre a los pedidos del link público. El equipo decide después si lo cobra. */
export const ENVIO = 15000

/** Link que se le comparte a los clientes para que monten su pedido. */
export const linkSolicitudPedido = (origen = window.location.origin) => `${origen}/solicitud-de-pedido`

/** Celular de 10 dígitos (quita +57, espacios y guiones). */
export const celularLimpio = (c: string) => {
  const d = soloDigitos(c)
  return d.length === 12 && d.startsWith('57') ? d.slice(2) : d
}

/** Tamaños del café tostado y de las bolsas para empacar, en gramos. */
export const TAMANOS_BOLSA = [125, 250, 340, 454, 500, 2500] as const

/** Si aún no se han cargado las de Configuración. */
export const VARIEDADES_INICIALES: readonly Variedad[] = ['Bourbon', 'Castillo']
export const PROCESOS: readonly Proceso[] = ['Lavado', 'Natural', 'Honey']

export { nombreItem, tamanoTxt, unidadTxt }

/** "2 unidades de café tostado de 340 g, molido" · "10 bolsas para empacar de 500 g" · "3 kg de café en almendra". */
export function describirItem(i: ItemPedido) {
  if (i.tipo === 'Bolsas para empacar') return `${i.cantidad} ${unidadTxt(i.tipo, i.cantidad)} para empacar de ${tamanoTxt(i.gramos ?? 0)}`
  const n = nombreItem(i)
  return `${i.cantidad} ${unidadTxt(i.tipo, i.cantidad)} de ${n[0].toLowerCase()}${n.slice(1)}`
}

/** Mismo producto (para sumar cantidades en vez de repetir la línea). */
export const mismoItem = (a: ItemPedido, b: ItemPedido) =>
  a.tipo === b.tipo && a.gramos === b.gramos && a.presentacion === b.presentacion &&
  (a.producto ?? null) === (b.producto ?? null) && (a.variedad ?? null) === (b.variedad ?? null) && (a.proceso ?? null) === (b.proceso ?? null)

/** El texto que se guarda: una línea por producto y luego las notas. */
export function armarDetalle(p: Pick<NuevoPedido, 'items' | 'detalle'>) {
  const lineas = p.items.map((i) => `• ${describirItem(i)}`)
  const notas = p.detalle.trim()
  if (!lineas.length) return notas
  const productos = lineas.join('\n')
  return notas ? `${productos}\n\nNotas: ${notas}` : productos
}

/**
 * Total de las líneas con precio (más el envío) y cuántas no tienen precio en la lista.
 * Si ningún producto tiene precio, el total es 0 (por cotizar): el envío solo no cuenta.
 */
export function totalPedido(items: ItemConPrecio[], envio = 0) {
  let productos = 0
  let sinPrecio = 0
  for (const i of items) {
    if (i.precio == null) sinPrecio++
    else productos += i.precio * i.cantidad
  }
  return { total: productos ? productos + envio : 0, productos, sinPrecio }
}

const numero = (v: unknown) => (typeof v === 'number' && isFinite(v) && v > 0 ? Math.round(v) : 0)
const porTamano = (v: unknown) => {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  return Object.fromEntries(TAMANOS_BOLSA.map((g) => [String(g), numero(o[String(g)])]))
}

const objeto = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/** Las variedades guardadas (sin vacías ni repetidas). */
export function leerVariedades(v: unknown): Variedad[] {
  const lista = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean) : []
  const unicas = [...new Set(lista)]
  return unicas.length ? unicas : [...VARIEDADES_INICIALES]
}

/**
 * La lista de precios tal como viene de la base (puede venir incompleta), con una entrada por variedad.
 * Formato anterior (tostado por tamaño, almendra un solo número): ese precio queda para todas las variedades.
 */
export function leerPreciosPedido(v: unknown, variedades: readonly Variedad[]): PreciosPedido {
  const o = objeto(v)
  const tostado = objeto(o.tostado)
  const almendra = o.almendra
  const anterior = TAMANOS_BOLSA.some((g) => typeof tostado[String(g)] === 'number')
  return {
    tostado: Object.fromEntries(variedades.map((va) => [va, porTamano(anterior ? tostado : tostado[va])])),
    almendra: Object.fromEntries(variedades.map((va) => [va, numero(typeof almendra === 'number' ? almendra : objeto(almendra)[va])])),
    bolsas: porTamano(o.bolsas),
  }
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
    const { total } = totalPedido(p.items, p.envio)
    if (total > 0) {
      if (p.envio > 0) l.push(`• Envío — ${money(p.envio)}`)
      l.push('', `Total: ${money(total)}`)
    }
  } else {
    l.push(p.detalle.trim())
  }
  if (p.entrega) l.push(`Entrega: ${p.entrega}`)
  if (p.pago) l.push(`Pago: ${pagoTxt(p.pago)}`)
  if (p.factura === 'Electrónica') l.push(`Factura electrónica a nombre de ${p.razonSocial} (${p.docTipo} ${p.docNum})`)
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
  if (!lista || i.producto) return null
  const va = i.variedad ?? ''
  const v = i.tipo === 'Café en almendra' ? lista.almendra[va]
    : i.tipo === 'Café tostado' ? lista.tostado[va]?.[String(i.gramos)]
    : lista.bolsas[String(i.gramos)]
  return v && v > 0 ? v : null
}

/** Formas de pago del link, con lo que ve el cliente. */
export const PAGOS_PEDIDO: readonly { valor: Exclude<PagoPedido, ''>; titulo: string; detalle: string }[] = [
  { valor: 'Bancolombia', titulo: 'Transferencia Bancolombia', detalle: 'Te enviamos los datos de la cuenta por WhatsApp.' },
  { valor: 'Nequi', titulo: 'Nequi', detalle: 'Te enviamos el número por WhatsApp.' },
  { valor: 'Bold', titulo: 'Link de pago Bold', detalle: 'Te enviamos el link por WhatsApp para pagar en línea.' },
  { valor: 'Efectivo', titulo: 'Efectivo', detalle: 'Pagas al recibir o al recoger tu pedido.' },
  { valor: 'Crédito', titulo: 'Crédito', detalle: 'Te confirmamos por WhatsApp si aplica y el plazo para pagar.' },
]
export const pagoTxt = (p: PagoPedido) => PAGOS_PEDIDO.find((x) => x.valor === p)?.titulo ?? 'Sin definir'

export const COBRO_VACIO: DatosCobro = { correo: '', pago: '', factura: 'Normal', docTipo: '', docNum: '', razonSocial: '' }

export type ErroresCobro = Partial<Record<keyof DatosCobro, string>>

/** Las mismas reglas de la base (pedido_cobro). En el link público, además, el pago es obligatorio. */
export function validarCobro(c: DatosCobro, publico: boolean): ErroresCobro {
  const e: ErroresCobro = {}
  const correo = c.correo.trim()
  if (correo ? !/^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(correo) : c.factura === 'Electrónica') {
    e.correo = correo ? 'Revisa el correo: parece incompleto.' : 'Escribe el correo.'
  }
  if (publico && !c.pago) e.pago = 'Elige cómo quieres pagar.'
  if (c.factura === 'Electrónica') {
    if (!c.docTipo) e.docTipo = 'Elige CC o NIT.'
    if (!/^\d{5,12}(-\d)?$/.test(c.docNum.replace(/[.\s]/g, ''))) e.docNum = 'Escribe solo números. Si es NIT, puedes poner el dígito: 900123456-7.'
    if (c.razonSocial.trim().length < 2) e.razonSocial = 'Escribe el nombre o la razón social.'
  }
  return e
}

/** Tamaños a la venta de un producto, del más pequeño al más grande. */
export const tamanosVenta = (p: ProductoCatalogo) =>
  TAMANOS_BOLSA.filter((g) => p.precios[String(g)] != null)

/** Precio de una línea de la vitrina (null: se cotiza aparte). */
/** El tamaño con que se ofrece un café: el primero que tenga precio. */
export const tamanoInicial = (p: ProductoCatalogo) => {
  const t = tamanosVenta(p)
  return t.find((g) => p.precios[String(g)] > 0) ?? t[0]
}

export const precioVitrina = (catalogo: readonly ProductoCatalogo[], i: ItemPedido): number | null =>
  (i.producto && catalogo.find((p) => p.slug === i.producto)?.precios[String(i.gramos)]) || null

export type ErroresEdicion = Partial<Record<'cliente' | 'celular' | 'notas', string>> & ErroresCobro

/** Las mismas reglas que valida la base de datos (editar_pedido). */
export function validarEdicion(e: EdicionPedido): ErroresEdicion {
  const r: ErroresEdicion = validarCobro(e, false)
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
      variedad: typeof o.variedad === 'string' && o.variedad.trim() ? o.variedad.trim() : null,
      proceso: PROCESOS.find((v) => v === o.proceso) ?? null,
      ...(typeof o.producto === 'string' && typeof o.nombre === 'string' ? { producto: o.producto, nombre: o.nombre } : {}),
      cantidad: numero(o.cantidad) || 1,
      precio: typeof o.precio === 'number' && o.precio > 0 ? o.precio : null,
    }]
  })
}

/** El error de «items» es el de no haber agregado nada (las notas son opcionales). */
export type ErroresPedido = Partial<Record<Exclude<keyof NuevoPedido, 'detalle'>, string>>

/** Las mismas reglas que valida la base de datos (crear_pedido). */
export function validarPedido(p: NuevoPedido, hoy = hoyISO()): ErroresPedido {
  const e: ErroresPedido = validarCobro(p, true)
  if (p.cliente.trim().length < 2) e.cliente = 'Escribe tu nombre.'
  if (!/^3\d{9}$/.test(celularLimpio(p.celular))) e.celular = 'Escribe un celular de 10 dígitos que empiece por 3.'
  if (!p.items.length && p.detalle.trim().length < 3) e.items = 'Agrega al menos un producto a tu pedido.'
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
