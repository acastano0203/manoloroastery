import { useEffect, useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { cx } from '../../../lib/cx'
import { money } from '../../../lib/format'
import type { ItemPedido, Presentacion, ProductoCatalogo } from '../types'
import { tamanoTxt, tamanosVenta } from '../utils'

const PRESENTACIONES: readonly Presentacion[] = ['Grano', 'Molido']

interface Props {
  p: ProductoCatalogo
  /** Cuántas bolsas de este café lleva el pedido. */
  enPedido: number
  onAgregar: (i: ItemPedido) => void
}

/** Un café de la vitrina: foto, notas, precio y lo justo para agregarlo. */
export function ProductoTarjeta({ p, enPedido, onAgregar }: Props) {
  const tamanos = tamanosVenta(p)
  const [elegido, setGramos] = useState<number | null>(null)
  const gramos = tamanos.find((g) => g === elegido) ?? tamanos.find((g) => p.precios[String(g)] > 0) ?? tamanos[0]
  const precio = p.precios[String(gramos)]
  const [presentacion, setPresentacion] = useState<Presentacion>('Grano')
  const [agregado, setAgregado] = useState(0)

  useEffect(() => {
    if (!agregado) return
    const t = setTimeout(() => setAgregado(0), 1600)
    return () => clearTimeout(t)
  }, [agregado])

  return (
    <article aria-label={p.nombre}
      className="group flex min-w-0 flex-col overflow-hidden rounded-[18px] border border-linea bg-white shadow-sm transition-shadow duration-300 hover:shadow-xl">
      <div className="relative aspect-[4/5] overflow-hidden bg-rocio-claro">
        <img src={p.imagen} alt={`Café ${p.nombre}`} width={750} height={1000} loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.04]" />
        {enPedido > 0 && (
          <span className="absolute right-2 top-2 sm:right-3 sm:top-3 inline-flex items-center gap-1 rounded-full bg-esmeralda px-3 py-1 text-[13px] font-bold text-white shadow-md motion-safe:animate-aparecer">
            <Icon name="check" size={14} />
            {enPedido}<span className="max-sm:sr-only"> en tu pedido</span>
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3 sm:gap-3 sm:p-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <h3 className="m-0 text-[16px] font-bold leading-tight sm:text-[19px]">{p.nombre}</h3>
          <span className="whitespace-nowrap font-display text-[19px] font-bold leading-tight tabular-nums text-esmeralda-oscuro">
            {precio ? money(precio) : 'Por cotizar'}
          </span>
        </div>
        <p className="m-0 hidden text-[15px] text-pizarra sm:block">{p.descripcion}</p>
        <p className="m-0 text-[13px] text-pizarra-suave sm:text-[14px]"><span className="font-semibold text-verde-olivo">Notas:</span> {p.notas}</p>

        <div className="mt-auto flex flex-col gap-2.5 pt-1">
          {tamanos.length > 1
            ? <Segmentos label={`Tamaño de ${p.nombre}`} opciones={tamanos} valor={gramos} texto={tamanoTxt} onChange={setGramos} />
            : <span className="text-[14px] font-semibold text-pizarra">Bolsa de {tamanoTxt(gramos)}</span>}
          <Segmentos label={`Presentación de ${p.nombre}`} opciones={PRESENTACIONES} valor={presentacion}
            texto={(v) => (v === 'Grano' ? 'En grano' : 'Molido')} onChange={setPresentacion} />
          <Button size="md" aria-label={`Agregar ${p.nombre}`} className="font-bold transition-transform motion-safe:active:scale-[0.98]"
            onClick={() => {
              onAgregar({ tipo: 'Café tostado', producto: p.slug, nombre: p.nombre, gramos, presentacion, cantidad: 1 })
              setAgregado((n) => n + 1)
            }}>
            <Icon name={agregado ? 'check' : 'mas'} size={19} />
            {agregado ? 'Agregado' : 'Agregar'}
          </Button>
        </div>
      </div>
    </article>
  )
}

interface SegmentosProps<T extends string | number> {
  label: string
  opciones: readonly T[]
  valor: T
  texto: (v: T) => string
  onChange: (v: T) => void
}

const COLUMNAS: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' }

/** Dos o más opciones en una sola barra (cuatro: en dos filas en el celular). */
function Segmentos<T extends string | number>({ label, opciones, valor, texto, onChange }: SegmentosProps<T>) {
  return (
    <div role="group" aria-label={label} className={cx('grid rounded-[10px] bg-rocio-claro p-1', COLUMNAS[opciones.length])}>
      {opciones.map((o) => (
        <button key={o} type="button" aria-pressed={o === valor} onClick={() => onChange(o)}
          className={cx('min-h-10 whitespace-nowrap rounded-lg px-0.5 text-[13px] sm:text-[14px] font-semibold transition-colors',
            o === valor ? 'bg-white text-esmeralda-oscuro shadow-sm' : 'text-pizarra hover:text-bosque')}>
          {texto(o)}
        </button>
      ))}
    </div>
  )
}
