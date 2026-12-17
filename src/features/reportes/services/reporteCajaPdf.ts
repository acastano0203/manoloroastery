// Reporte de caja menor en PDF (A4): el cuadre, la gráfica y cada movimiento del período.
import { fecha, money } from '../../../lib/format'
import { armarPdf, rgb } from '../../../lib/pdf'
import { pesos as pesosPantalla } from '../../caja/caja'
import { NEGOCIO } from '../../remision/negocio'
import { SERIES, UNICO } from '../colores'
import { ejePesos, type Parte, type Rango } from '../reportes'
import type { ResumenCaja } from '../reporteCaja'
import { borde, cabe, caja, esmeralda, fondo, gris, H, L, linea, oscuro, pasoEje, R, raya, T, TC, TR, W } from './pdfBase'

export interface DatosReporteCaja extends ResumenCaja { hoy: string; rango: Rango; nombreRango: string }

// Las letras del PDF no traen el signo «−»: va con guion.
const pesos = (n: number) => pesosPantalla(n).replace('−', '-')
const rojo = rgb('#B42318')

export function construirReporteCaja(d: DatosReporteCaja): Uint8Array<ArrayBuffer> {
  const paginas: string[] = []
  let o = ''
  let y = 0

  function cerrarPagina() { paginas.push(o + TC(W / 2, 22, `Página ${paginas.length + 1}`, 7.5, false, gris)) }
  function nuevaPagina() {
    if (o) cerrarPagina()
    o = T(L, 800, NEGOCIO.nombre, 14, true, esmeralda)
    o += T(L, 785, `NIT ${NEGOCIO.nit} · ${NEGOCIO.ciudad}`, 8.5, false, gris)
    o += TR(R, 803, 'REPORTE DE CAJA MENOR', 7.5, true, gris)
    o += TR(R, 786, fecha(d.hoy, true), 14, true)
    o += TR(R, 772, `${d.nombreRango}: ${fecha(d.rango.desde, true)} a ${fecha(d.rango.hasta, true)}`, 8.5, false, gris)
    o += raya(L, 762, R, 762, esmeralda, 1.4)
    y = 740
  }
  nuevaPagina()

  // ---------- totales ----------
  const tarjetas: Array<[string, string]> = [
    ['Saldo inicial', pesos(d.total.inicial)], ['Ingresos', money(d.total.ingresos)], ['Gastos', money(d.total.gastos)], ['Saldo final', pesos(d.total.final)],
  ]
  const w = (R - L - 24) / 4
  tarjetas.forEach(([k, v], i) => {
    const x = L + i * (w + 8)
    o += borde(x, y - 42, w, 42, i === 3 ? esmeralda : linea)
    o += T(x + 8, y - 14, k.toUpperCase(), 6.5, true, gris)
    o += T(x + 8, y - 32, cabe(v, w - 16, 13, true), 13, true)
  })
  y -= 66

  // ---------- cuadre ----------
  o += T(L, y, 'Cuadre de caja', 12, true)
  y -= 20
  const cols = [L + 6, L + 190, L + 295, L + 400, R - 6]
  o += caja(L, y - 5, R - L, 16, fondo) + T(cols[0], y, 'Medio', 7.5, true, gris)
  ;['Saldo inicial', 'Ingresos', 'Gastos', 'Saldo final'].forEach((h, i) => { o += TR(cols[i + 1], y, h, 7.5, true, gris) })
  y -= 18
  for (const c of d.cuadre) {
    const total = c.nombre === 'Total'
    o += T(cols[0], y, c.nombre, 8.5, total)
    ;[pesos(c.inicial), money(c.ingresos), money(c.gastos)].forEach((v, i) => { o += TR(cols[i + 1], y, v, 8.5, total) })
    o += TR(cols[4], y, pesos(c.final), 8.5, true, c.final < 0 ? rojo : oscuro)
    o += raya(L, y - 5, R, y - 5)
    y -= 16
  }
  y -= 16

  // ---------- ingresos y gastos por período ----------
  const per = d.periodos
  o += T(L, y, `Ingresos y gastos por ${d.agrupacion === 'dia' ? 'día' : d.agrupacion}`, 9.5, true)
  o += caja(R - 110, y, 7, 7, rgb(SERIES[0])) + T(R - 99, y, 'Ingresos', 8, false, gris)
  o += caja(R - 50, y, 7, 7, rgb(SERIES[1])) + T(R - 39, y, 'Gastos', 8, false, gris)
  const x0 = L + 48, base = y - 132, alto = 114
  const max = Math.max(0, ...per.flatMap((p) => [p.ingresos, p.gastos]))
  const paso = pasoEje(max), tope = Math.max(paso, Math.ceil(max / paso) * paso)
  const Y = (v: number) => base + (v / tope) * alto
  for (let v = 0; v <= tope + 1e-9; v += paso) {
    o += raya(x0, Y(v), R, Y(v)) + TR(x0 - 4, Y(v) - 3, ejePesos(v), 7, false, gris)
  }
  const ag = (R - x0) / Math.max(1, per.length)
  const bw = Math.max(1, Math.min(14, (ag - 4) / 2 - 1))
  const cada = Math.max(1, Math.ceil(per.length / 12))
  per.forEach((p, i) => {
    const x = x0 + i * ag + (ag - 2 * bw - 1) / 2
    if (p.ingresos > 0) o += caja(x, base, bw, Y(p.ingresos) - base, rgb(SERIES[0]))
    if (p.gastos > 0) o += caja(x + bw + 1, base, bw, Y(p.gastos) - base, rgb(SERIES[1]))
    if (i % cada === 0) o += TC(x0 + i * ag + ag / 2, base - 10, p.nombre, 6.5, false, gris)
  })
  y = base - 34

  // ---------- de dónde entra y en qué se va ----------
  const mitad = (R - L - 24) / 2
  const barras = (x: number, titulo: string, partes: Parte[], vacio: string) => {
    o += T(x, y, titulo, 9.5, true)
    let yy = y - 8
    if (!partes.length) { o += T(x, yy - 9, vacio, 8.5, false, gris); return 24 }
    const mayor = Math.max(...partes.map((p) => p.valor))
    for (const p of partes) {
      const valor = `${money(p.valor)} · ${p.detalle ?? ''}`
      o += T(x, yy - 9, cabe(p.nombre, mitad - 118, 8), 8) + TR(x + mitad, yy - 9, valor, 8, true)
      o += caja(x, yy - 20, mitad, 6, fondo) + caja(x, yy - 20, Math.max(1.5, (p.valor / mayor) * mitad), 6, rgb(UNICO))
      yy -= 24
    }
    return y - yy
  }
  y -= Math.max(
    barras(L, 'De dónde vienen los ingresos', d.origen, 'No hay ingresos en este período.'),
    barras(L + mitad + 24, 'En qué se gastó más', d.gastos.slice(0, 6), 'No hay gastos en este período.'),
  ) + 18

  // ---------- movimientos ----------
  const c = [L + 6, L + 72, L + 122, R - 108, R - 6]
  const encabezadoTabla = () => {
    o += caja(L, y - 5, R - L, 16, fondo)
    ;['Fecha', 'Tipo', 'Concepto', 'Medio'].forEach((h, i) => { o += T(c[i], y, h, 7.5, true, gris) })
    o += TR(c[4], y, 'Valor', 7.5, true, gris)
    y -= 18
  }
  if (y < 110) nuevaPagina()
  o += T(L, y, `Movimientos (${d.movimientos.length})`, 12, true)
  y -= 20
  if (!d.movimientos.length) o += T(L, y, 'No hay movimientos en este período.', 8.5, false, gris)
  else encabezadoTabla()
  for (const m of d.movimientos) {
    if (y < 44) { nuevaPagina(); encabezadoTabla() }
    const gasto = m.tipo === 'Gasto'
    o += T(c[0], y, fecha(m.fecha, true), 8.5) + T(c[1], y, m.tipo, 8.5)
    o += T(c[2], y, cabe(m.concepto, c[3] - c[2] - 8, 8.5), 8.5) + T(c[3], y, m.metodo, 8.5)
    o += TR(c[4], y, pesos(gasto ? -m.valor : m.valor), 8.5, true, gasto ? rojo : oscuro)
    o += raya(L, y - 4, R, y - 4)
    y -= 14
  }

  cerrarPagina()
  return armarPdf(paginas, W, H)
}
