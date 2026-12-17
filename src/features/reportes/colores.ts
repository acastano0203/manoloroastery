import { rgb } from '../../lib/pdf'

// Colores de las series, en orden fijo y validados para daltonismo sobre blanco.
// Van con la gama de la marca. Tres quedan con poco contraste: por eso cada gráfica escribe sus valores y lleva leyenda.
export const SERIES = ['#6e7418', '#e2a12e', '#9c2b3c', '#e08a5a', '#75489a', '#c9a83a', '#3f7a3a', '#d9768c'] as const

/** Una sola serie (barras de un solo color): el oliva de la marca. */
export const UNICO = '#7B7B57'

export const pdfColor = (hex: string) => rgb(hex)
