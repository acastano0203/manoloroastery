// Cómo se nombran los productos de un pedido. Lo usan la app y los PDF.

export interface ItemDoc {
  tipo: string
  gramos: number | null
  presentacion: string | null
  variedad?: string | null
  proceso?: string | null
  /** Café de la vitrina: slug y nombre del catálogo. */
  producto?: string | null
  nombre?: string | null
  cantidad: number
  precio?: number | null
}

/** "2,5 kg" o "340 g". */
export const tamanoTxt = (g: number) => (g >= 1000 ? `${String(g / 1000).replace('.', ',')} kg` : `${g} g`)

/** "unidades", "bolsas" o "kg", según el producto. */
export function unidadTxt(tipo: string, n: number) {
  if (tipo === 'Café en almendra') return 'kg'
  if (tipo === 'Bolsas para empacar') return n === 1 ? 'bolsa' : 'bolsas'
  return n === 1 ? 'unidad' : 'unidades'
}

/** "Castillo lavado", "Bourbon honey" o "" (pedidos de antes). */
const variedadProceso = (i: Pick<ItemDoc, 'variedad' | 'proceso'>) =>
  [i.variedad, i.proceso?.toLowerCase()].filter(Boolean).join(' ')

/** "Café Gesha de 340 g, molido" · "Café tostado Castillo lavado de 340 g, molido" · "Bolsa para empacar de 500 g". */
export function nombreItem(i: Omit<ItemDoc, 'cantidad' | 'precio'>) {
  if (i.tipo === 'Bolsas para empacar') return `Bolsa para empacar de ${tamanoTxt(i.gramos ?? 0)}`
  const vp = variedadProceso(i)
  const base = i.nombre ? `Café ${i.nombre}` : vp ? `${i.tipo} ${vp}` : i.tipo
  if (i.tipo === 'Café en almendra') return base
  return `${base} de ${tamanoTxt(i.gramos ?? 0)}, ${(i.presentacion ?? 'Grano') === 'Grano' ? 'en grano' : 'molido'}`
}
