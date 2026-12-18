import { Icon } from '../../../components/ui/Icon'
import { money } from '../../../lib/format'
import type { ItemPedido, ProductoCatalogo } from '../types'
import { mismoItem, nombreItem, precioVitrina, totalPedido, unidadTxt } from '../utils'
import { Cantidad, iconoItem } from './ProductosPedido'

interface Props {
  items: ItemPedido[]
  catalogo: readonly ProductoCatalogo[]
  cambiar: (items: ItemPedido[]) => void
  /** Valor del envío que se suma al total (0: lo recoge). */
  envio?: number
}

/** Lo que lleva el cliente, con fotos, cantidades y el total. Lo que no tiene precio de vitrina se cotiza aparte. */
export function Carrito({ items, catalogo, cambiar, envio = 0 }: Props) {
  const { total: productos, sinPrecio } = totalPedido(items.map((i) => ({ ...i, precio: precioVitrina(catalogo, i) })))
  const total = productos ? productos + envio : 0
  if (!items.length) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-arena px-4 py-7 text-center text-cafe-suave">
        <Icon name="bolsa" size={30} />
        <p className="m-0 text-[15px]">Aún no has agregado nada.</p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="m-0 flex list-none flex-col divide-y divide-crema p-0">
        {items.map((i) => {
          const nombre = nombreItem(i)
          const precio = precioVitrina(catalogo, i)
          const foto = catalogo.find((p) => p.slug === i.producto)?.imagen
          return (
            <li key={nombre} className="flex gap-3 py-3 first:pt-0">
              {foto
                ? <img src={foto} alt="" width={56} height={72} className="h-[72px] w-14 shrink-0 rounded-lg object-cover" />
                : (
                  <span className="flex h-[72px] w-14 shrink-0 items-center justify-center rounded-lg bg-oliva/10 text-oliva-oscuro">
                    <Icon name={iconoItem(i.tipo)} size={24} />
                  </span>
                )}
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[15px] font-semibold leading-snug">{nombre}</span>
                  <button type="button" aria-label={`Quitar ${nombre}`} onClick={() => cambiar(items.filter((x) => x !== i))}
                    className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-cafe-suave transition-colors hover:bg-red-50 hover:text-peligro">
                    <Icon name="eliminar" size={19} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <Cantidad pequeno valor={i.cantidad} unidad={i.producto ? '' : unidadTxt(i.tipo, i.cantidad)} nombre={nombre}
                    cambiar={(n) => cambiar(items.map((x) => (mismoItem(x, i) ? { ...x, cantidad: n } : x)))} />
                  <span className="ml-auto whitespace-nowrap font-bold tabular-nums">{precio ? money(precio * i.cantidad) : 'Por cotizar'}</span>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      {envio > 0 && (
        <div className="flex items-baseline justify-between border-t border-crema pt-3 text-[15px]">
          <span className="flex items-center gap-2 font-semibold"><Icon name="enviar" size={18} />Envío</span>
          <span className="font-bold tabular-nums">{money(envio)}</span>
        </div>
      )}
      <div className="flex items-baseline justify-between border-t-2 border-tinta pt-3">
        <span className="text-[17px] font-bold">Total</span>
        <span className="font-display text-2xl font-bold tabular-nums text-oliva-oscuro">{total ? money(total) : 'Por cotizar'}</span>
      </div>
      {total > 0 && sinPrecio > 0 && (
        <p className="m-0 text-[14px] text-cafe-suave">No incluye lo que está por cotizar: te confirmamos ese valor por WhatsApp.</p>
      )}
    </div>
  )
}
