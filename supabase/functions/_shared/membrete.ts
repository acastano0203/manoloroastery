// Logo y datos de la empresa: el mismo encabezado en todos los PDF.
import { DATOS_NEGOCIO, NEGOCIO } from './negocio.ts'
import { dibujarLogo, escapar } from './pdf.ts'

const gris = '0.322 0.4 0.353', esmeralda = '0.043 0.369 0.259'

/** Ocupa 56 puntos de alto desde `base` (el borde de abajo del logo). `nombre`: tamaño de letra del nombre. */
export function membrete(x: number, base: number, nombre = 11.5): string {
  const T = (y: number, s: string, size: number, fuente: string, color: string) =>
    `${color} rg BT /${fuente} ${size} Tf ${x + 66} ${y.toFixed(1)} Td (${escapar(s)}) Tj ET\n`
  return dibujarLogo(x, base, 56) + T(base + 46, NEGOCIO.nombre, nombre, 'F2', esmeralda) +
    DATOS_NEGOCIO.map((s, i) => T(base + 35.5 - i * 8.6, s, 7.5, 'F1', gris)).join('')
}
