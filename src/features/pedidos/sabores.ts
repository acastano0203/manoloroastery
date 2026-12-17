import type { CategoriaCatalogo, ProductoCatalogo } from './types'

/** Color de fondo de cada café en el carrusel, según a qué sabe. */
const COLORES: Record<string, string> = {
  'colombia-lavado': '#C5E3C4', // fresco y limpio
  'natural': '#F4C0C8', // frutos rojos
  'honey': '#F9D98A', // miel
  'fermentado': '#D9C6EA', // tropical y vino
  'gesha': '#DCEBA0', // bergamota y jazmín
  'caturro': '#F0CDA6', // caramelo
  'bourbon-rosado': '#FCC6AF', // durazno
  'full-city': '#D9C2AF', // chocolate
}
const POR_CATEGORIA: Record<CategoriaCatalogo, string> = {
  'Tradicional': '#C5E3C4', 'Procesos especiales': '#F9D98A', 'Varietales': '#DCEBA0', 'Tostiones': '#D9C2AF',
}

export const colorSabor = (p: ProductoCatalogo) => COLORES[p.slug] ?? POR_CATEGORIA[p.categoria]

/** Foto sin fondo (public/catalogo/recortes). null: ese café aún no la tiene y se usa la foto normal. */
export const recorte = (p: ProductoCatalogo) => (p.slug in COLORES ? `/catalogo/recortes/${p.slug}.webp` : null)
