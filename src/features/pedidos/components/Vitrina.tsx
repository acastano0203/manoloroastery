import { useState } from 'react'
import { Alert } from '../../../components/ui/Alert'
import { Loading } from '../../../components/ui/Loading'
import { SearchInput } from '../../../components/ui/SearchInput'
import { buscar } from '../../../lib/buscar'
import { cx } from '../../../lib/cx'
import type { CategoriaCatalogo, ItemPedido, ProductoCatalogo } from '../types'
import { tamanosVenta, tamanoTxt } from '../utils'
import { ProductoTarjeta } from './ProductoTarjeta'

const TEXTOS: Record<CategoriaCatalogo, string> = {
  'Tradicional': 'La esencia del café colombiano: consistente, balanceado y de taza limpia.',
  'Procesos especiales': 'Métodos de beneficio que realzan dulzores, acideces y aromas.',
  'Varietales': 'Elegidos por su origen genético: florales, frutales, delicados y muy finos.',
  'Tostiones': 'La intensidad del tueste define el dulzor, el cuerpo y los aromas.',
}
const CATEGORIAS = Object.keys(TEXTOS) as CategoriaCatalogo[]

interface Props {
  /** null: todavía cargando. */
  catalogo: ProductoCatalogo[] | null
  error: boolean
  items: ItemPedido[]
  onAgregar: (i: ItemPedido) => void
}

/** Los cafés del catálogo, por categoría con filtro y buscador. */
export function Vitrina({ catalogo, error, items, onAgregar }: Props) {
  const [filtro, setFiltro] = useState<CategoriaCatalogo | null>(null)
  const [q, setQ] = useState('')
  if (error) return <Alert kind="error">No pudimos cargar los cafés. Revisa tu conexión y recarga la página.</Alert>
  if (!catalogo) return <Loading texto="Cargando los cafés…" />

  const enVenta = catalogo.filter((p) => tamanosVenta(p).length > 0)
  const categorias = CATEGORIAS.filter((c) => enVenta.some((p) => p.categoria === c))
  const visibles = buscar(filtro ? enVenta.filter((p) => p.categoria === filtro) : enVenta, q, (p) => p.nombre,
    (p) => [p.categoria, p.notas, ...tamanosVenta(p).map(tamanoTxt)].join(' '))

  return (
    <div className="flex flex-col gap-5">
      <SearchInput value={q} onChange={setQ} placeholder="Nombre, sabor o tamaño" ariaLabel="Buscar café por nombre, sabor o tamaño" />
      <div role="group" aria-label="Categorías" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {[null, ...categorias].map((c) => (
          <button key={c ?? 'todos'} type="button" aria-pressed={filtro === c} onClick={() => setFiltro(c)}
            className={cx('min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-[15px] font-semibold transition-colors',
              filtro === c ? 'border-bosque bg-bosque text-white' : 'border-linea-oscuro bg-white text-bosque hover:border-esmeralda')}>
            {c ?? 'Todos'}
          </button>
        ))}
      </div>
      {filtro && <p className="m-0 text-[16px] text-pizarra">{TEXTOS[filtro]}</p>}
      {!visibles.length && (
        <p role="status" className="m-0 text-[16px] text-pizarra">No hay cafés con «{q.trim()}»{filtro ? ` en ${filtro}` : ''}.</p>
      )}
      <div className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2 sm:gap-4 md:gap-5 lg:grid-cols-3 xl:grid-cols-4">
        {visibles.map((p) => (
          <ProductoTarjeta key={p.slug} p={p} onAgregar={onAgregar}
            enPedido={items.reduce((s, i) => s + (i.producto === p.slug ? i.cantidad : 0), 0)} />
        ))}
      </div>
    </div>
  )
}
