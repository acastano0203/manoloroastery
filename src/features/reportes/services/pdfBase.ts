// Medidas, colores y trazos que comparten los reportes en PDF (A4, 595×842 pt).
import { ancho, escapar, rgb } from '../../../lib/pdf'

export const W = 595, H = 842, L = 40, R = 555
export const oscuro = rgb('#122620'), gris = rgb('#52665A'), esmeralda = rgb('#0B5E42'), linea = rgb('#D9E5DB'), fondo = rgb('#EAF3EC')

export const T = (x: number, y: number, s: string, size: number, bold = false, color = oscuro) =>
  `${color} rg BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${escapar(s)}) Tj ET\n`
export const TR = (xr: number, y: number, s: string, size: number, bold = false, color = oscuro) => T(xr - ancho(s, size, bold), y, s, size, bold, color)
export const TC = (xc: number, y: number, s: string, size: number, bold = false, color = oscuro) => T(xc - ancho(s, size, bold) / 2, y, s, size, bold, color)
export const raya = (x1: number, y1: number, x2: number, y2: number, color = linea, w = 0.5) =>
  `${color} RG ${w} w ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S\n`
export const caja = (x: number, y: number, w: number, h: number, color: string) => `${color} rg ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f\n`
export const borde = (x: number, y: number, w: number, h: number, color = linea) => `${color} RG 0.8 w ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re S\n`
/** Recorta un texto para que quepa en un ancho. */
export const cabe = (s: string, max: number, size: number, bold = false) => {
  if (ancho(s, size, bold) <= max) return s
  let t = s
  while (t.length > 1 && ancho(t + '…', size, bold) > max) t = t.slice(0, -1)
  return t + '…'
}

/** Paso del eje de una gráfica: 1, 2 o 5 por una potencia de 10. */
export function pasoEje(max: number) {
  if (max <= 0) return 1
  const bruto = max / 4, p = 10 ** Math.floor(Math.log10(bruto)), n = bruto / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p
}
