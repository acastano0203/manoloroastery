// Remisión y cuenta de cobro de un pedido, en PDF. La app las descarga.
import { membrete } from './membrete.ts'
import { NEGOCIO } from './negocio.ts'
import { ancho, armarPdf, escapar } from './pdf.ts'
import { nombreItem, unidadTxt, type ItemDoc } from './pedidoItems.ts'

export interface PedidoDoc {
  codigo: string
  cliente: string
  celular: string
  entrega: string
  detalle: string
  notas: string
  items: ItemDoc[]
  /** Envío que se cobra (0 o sin valor: no se cobra). */
  envio?: number
  pago: string
  docTipo: string
  docNum: string
  razonSocial: string
  /** Fecha del documento (ISO). */
  fecha: string
}

const pesos = (n: number) => '$ ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** Día en Colombia (UTC-5), sin importar dónde corra. */
function fechaDoc(iso: string) {
  const d = new Date(new Date(iso).getTime() - 5 * 3600_000)
  return `${d.getUTCDate()} ${MESES[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

/** La cuenta de cobro necesita productos y todos con precio. */
export const puedeCobrar = (items: ItemDoc[]) => items.length > 0 && items.every((i) => i.precio != null && i.precio > 0)

const W = 420, H = 595, L = 32, R = 388
const gris = '0.404 0.357 0.306', oscuro = '0.165 0.122 0.102', granate = '0.478 0.098 0.098'

const T = (x: number, y: number, s: string, size: number, bold = false, rgb = oscuro) =>
  `${rgb} rg BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${escapar(s)}) Tj ET\n`
const TR = (xr: number, y: number, s: string, size: number, bold = false, rgb = oscuro) =>
  T(xr - ancho(s, size, bold), y, s, size, bold, rgb)
const linea = (y: number, rgb = '0.9 0.9 0.89', w = 0.6, x1 = L, x2 = R) => `${rgb} RG ${w} w ${x1} ${y} m ${x2} ${y} l S\n`

/** Parte el texto en renglones que caben en el ancho (las palabras muy largas también se cortan). */
function renglones(s: string, size: number, max: number, bold = false): string[] {
  const r: string[] = []
  for (const parrafo of s.split('\n')) {
    let actual = ''
    for (let palabra of parrafo.split(/\s+/).filter(Boolean)) {
      if (actual && ancho(`${actual} ${palabra}`, size, bold) <= max) { actual += ` ${palabra}`; continue }
      if (actual) r.push(actual)
      while (ancho(palabra, size, bold) > max) {
        let n = palabra.length
        while (n > 1 && ancho(palabra.slice(0, n), size, bold) > max) n--
        r.push(palabra.slice(0, n))
        palabra = palabra.slice(n)
      }
      actual = palabra
    }
    if (actual) r.push(actual)
  }
  return r
}

function documento(p: PedidoDoc, cobro: boolean): Uint8Array<ArrayBuffer> {
  const paginas: string[] = []
  let o = ''
  let y = 0

  function encabezado() {
    o += membrete(L, 513, 10)
    o += TR(R, 550, cobro ? 'CUENTA DE COBRO' : 'REMISIÓN', 7.5, true, gris)
    o += TR(R, 533, p.codigo, 15, true)
    o += TR(R, 520, fechaDoc(p.fecha), 8.5, false, gris)
    o += linea(506, '0.784 0.643 0.431', 1.6)
    y = 484
  }
  /** Pasa de página si no caben `alto` puntos. */
  function reservar(alto: number) {
    if (y - alto >= 30) return
    paginas.push(o)
    o = ''
    encabezado()
  }
  function parrafo(s: string, size: number, rgb = oscuro, bold = false) {
    for (const l of renglones(s, size, R - L, bold)) {
      reservar(size)
      o += T(L, y, l, size, bold, rgb)
      y -= size + 4
    }
  }

  encabezado()
  o += T(L, y, 'CLIENTE', 7.5, true, gris)
  y -= 15
  parrafo(p.razonSocial || p.cliente, 11.5, oscuro, true)
  const datos = [p.docNum && `${p.docTipo} ${p.docNum}`, p.razonSocial && p.razonSocial !== p.cliente && `Contacto: ${p.cliente}`, `Cel. ${p.celular}`]
  parrafo(datos.filter(Boolean).join(' · '), 9, gris)
  if (p.entrega) parrafo(`Entrega: ${p.entrega}`, 9, gris)
  y -= 12

  o += T(L, y, 'Producto', 8, true, gris)
  o += TR(R, y, cobro ? 'Valor' : 'Cantidad', 8, true, gris)
  o += linea(y - 6)
  y -= 22

  if (p.items.length) {
    for (const i of p.items) {
      const cantidad = `${i.cantidad} ${unidadTxt(i.tipo, i.cantidad)}`
      const nombre = renglones(nombreItem(i), 10, 260, true)
      reservar(nombre.length * 13 + 14)
      o += TR(R, y, cobro ? pesos((i.precio ?? 0) * i.cantidad) : cantidad, 10, true)
      for (const l of nombre) { o += T(L, y, l, 10, true); y -= 13 }
      if (cobro) { o += T(L, y, `${cantidad} × ${pesos(i.precio ?? 0)}`, 8.5, false, gris); y -= 10 }
      o += linea(y + 3)
      y -= 13
    }
  } else {
    parrafo(p.detalle, 10)
  }

  if (cobro) {
    const envio = p.envio ?? 0
    if (p.items.length && envio > 0) {
      reservar(27)
      o += TR(R, y, pesos(envio), 10, true)
      o += T(L, y, 'Envío', 10, true)
      y -= 10
      o += linea(y + 3)
      y -= 13
    }
    const total = p.items.reduce((s, i) => s + (i.precio ?? 0) * i.cantidad, 0) + envio
    reservar(80)
    o += `0.953 0.898 0.784 rg ${L} ${y - 38} ${R - L} 46 re f\n`
    o += T(L + 12, y - 11, 'Total', 11, true, granate)
    if (p.pago) o += T(L + 12, y - 26, `Forma de pago: ${p.pago}`, 8.5, false, gris)
    o += TR(R - 12, y - 21, pesos(total), 17, true, granate)
    y -= 60
    parrafo('Este documento es una cuenta de cobro. No reemplaza la factura electrónica.', 8.5, gris)
  } else {
    if (p.items.length && p.notas) { y -= 2; parrafo(`Notas: ${p.notas}`, 9, gris) }
    reservar(84)
    y -= 46
    o += linea(y, gris, 0.6, L, 190)
    o += T(L, y - 12, 'Recibí conforme (nombre y firma)', 8.5, false, gris)
    o += linea(y, gris, 0.6, 230, R)
    o += T(230, y - 12, 'Fecha', 8.5, false, gris)
    y -= 34
    parrafo(NEGOCIO.nota, 8.5, gris)
  }
  paginas.push(o)
  return armarPdf(paginas, W, H)
}

export const pdfRemisionPedido = (p: PedidoDoc) => documento(p, false)
export const pdfCuentaCobro = (p: PedidoDoc) => documento(p, true)
