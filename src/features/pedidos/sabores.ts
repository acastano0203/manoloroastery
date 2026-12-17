import type { CategoriaCatalogo, ProductoCatalogo } from './types'

/** Color de fondo de cada café en el carrusel: gama del catálogo, según a qué sabe. Encima va texto blanco. */
const COLORES: Record<string, string> = {
  'colombia-lavado': '#62633F', // el oliva del catálogo
  'natural': '#7A1F2B', // frutos rojos
  'honey': '#8A6420', // miel
  'fermentado': '#572337', // vino tinto
  'gesha': '#4F5F3A', // jazmín y bergamota
  'caturro': '#7D4A26', // caramelo
  'bourbon-rosado': '#96503F', // durazno
  'full-city': '#46291D', // chocolate amargo
}
const POR_CATEGORIA: Record<CategoriaCatalogo, string> = {
  'Tradicional': '#62633F', 'Procesos especiales': '#8A6420', 'Varietales': '#4F5F3A', 'Tostiones': '#46291D',
}

export const colorSabor = (p: ProductoCatalogo) => COLORES[p.slug] ?? POR_CATEGORIA[p.categoria]

/** Foto sin fondo (public/catalogo/recortes). null: ese café aún no la tiene y se usa la foto normal. */
export const recorte = (p: ProductoCatalogo) => (p.slug in COLORES ? `/catalogo/recortes/${p.slug}.webp` : null)
