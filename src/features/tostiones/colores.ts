import { rgb } from '../../lib/pdf'

// Colores de las series de la curva, validados para daltonismo sobre fondo blanco
// (el grano va en la curva de temperatura; aire y llama, en la gráfica de abajo).
const hex = { grano: '#9c2b3c', aire: '#6e7418', llama: '#e2a12e' } as const

export const COLORES = Object.fromEntries(
  Object.entries(hex).map(([k, v]) => [k, { hex: v, pdf: rgb(v) }]),
) as Record<keyof typeof hex, { hex: string; pdf: string }>
