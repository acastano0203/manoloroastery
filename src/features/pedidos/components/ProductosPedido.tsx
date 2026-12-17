import { useId, useState, type ReactNode } from 'react'
import { Button } from '../../../components/ui/Button'
import { Icon, type IconName } from '../../../components/ui/Icon'
import { OptionGroup } from '../../../components/ui/OptionGroup'
import type { ItemPedido, Presentacion, Proceso, TipoProducto, Variedad } from '../types'
import { PROCESOS, TAMANOS_BOLSA, mismoItem, nombreItem, tamanoTxt, unidadTxt } from '../utils'

const TIPOS: readonly TipoProducto[] = ['Café tostado', 'Café en almendra', 'Bolsas para empacar']
const PRESENTACIONES: readonly Presentacion[] = ['Grano', 'Molido']
const TAMANOS = TAMANOS_BOLSA.map(String)

/** Ícono de cada producto. */
export const iconoItem = (tipo: TipoProducto): IconName => (tipo === 'Bolsas para empacar' ? 'bolsa' : 'cafe')

interface Props<T extends ItemPedido> {
  /** Las de Configuración. */
  variedades: readonly Variedad[]
  items: T[]
  cambiar: (items: T[]) => void
  /** Arma la línea nueva (p. ej. con el precio de la lista). Sin esto se agrega tal cual. */
  crear?: (i: ItemPedido) => T
  /** Algo más por línea (p. ej. el precio, al editar). */
  extra?: (item: T, cambiarItem: (patch: Partial<T>) => void) => ReactNode
  titulo?: string
  pregunta?: string
  /** false: la lista va aparte (con <ListaItems>). */
  conLista?: boolean
  /** Tipo marcado al abrir. */
  inicial?: TipoProducto
}

/** Botones para armar el pedido: café tostado, café en almendra o bolsas para empacar, con tamaño y cantidad. Abajo, lo que lleva. */
export function ProductosPedido<T extends ItemPedido>({
  variedades, items, cambiar, crear = (i) => i as T, extra, titulo = 'Tu pedido', pregunta: preguntaTipo = '¿Qué quieres pedir?', conLista = true, inicial = 'Café tostado',
}: Props<T>) {
  const idCantidad = useId()
  const [tipo, setTipo] = useState<TipoProducto>(inicial)
  const [gramos, setGramos] = useState<number>(340)
  const [presentacion, setPresentacion] = useState<Presentacion>('Grano')
  const [elegida, setVariedad] = useState<Variedad | null>(null)
  // Si la lista cambia (o aún no se eligió), queda la primera de Configuración.
  const variedad = elegida && variedades.includes(elegida) ? elegida : variedades[0] ?? null
  const [proceso, setProceso] = useState<Proceso>('Lavado')
  const [cantidad, setCantidad] = useState(1)
  const tostado = tipo === 'Café tostado'
  const conTamano = tipo !== 'Café en almendra'
  const esCafe = tipo !== 'Bolsas para empacar'
  const pregunta = tostado ? '¿Cuántas unidades?' : conTamano ? '¿Cuántas bolsas?' : '¿Cuántos kilos?'

  function agregar() {
    const nuevo = crear({
      tipo, gramos: conTamano ? gramos : null, presentacion: tostado ? presentacion : null,
      variedad: esCafe ? variedad : null, proceso: esCafe ? proceso : null, cantidad,
    })
    const ya = items.find((i) => mismoItem(i, nuevo))
    cambiar(ya ? items.map((i) => (i === ya ? { ...i, cantidad: i.cantidad + cantidad } : i)) : [...items, nuevo])
    setCantidad(1)
  }

  return (
    <section aria-label="Productos" className="flex flex-col gap-4 rounded-xl border border-linea bg-rocio-claro p-4">
      <OptionGroup label={preguntaTipo} options={TIPOS} value={tipo} onChange={setTipo} gridClassName="grid-cols-1 min-[400px]:grid-cols-3" />
      {esCafe && (
        <>
          <OptionGroup label="Variedad" options={variedades} value={variedad} onChange={setVariedad}
            gridClassName={variedades.length > 2 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'} />
          <OptionGroup label="Proceso" options={PROCESOS} value={proceso} onChange={setProceso} gridClassName="grid-cols-3" />
        </>
      )}
      {conTamano && (
        <OptionGroup label={tostado ? 'Tamaño' : 'Tamaño de la bolsa'} options={TAMANOS} value={String(gramos)} onChange={(v) => setGramos(Number(v))}
          gridClassName="grid-cols-3 sm:grid-cols-6" optionLabel={(v) => tamanoTxt(Number(v))} buttonClassName="whitespace-nowrap px-1" />
      )}
      {tostado && <OptionGroup label="¿En grano o molido?" options={PRESENTACIONES} value={presentacion} onChange={setPresentacion} />}
      <div className="flex flex-col gap-2">
        <label htmlFor={idCantidad} className="text-[15px] font-semibold">{pregunta}</label>
        <Cantidad id={idCantidad} valor={cantidad} unidad={unidadTxt(tipo, cantidad)} cambiar={setCantidad} />
      </div>
      <Button variant="secondary" size="lg" onClick={agregar} className="transition-transform motion-safe:active:scale-[0.98]">
        <Icon name="mas" size={20} />
        Agregar al pedido
      </Button>

      {conLista && (
        <div className="border-t border-linea pt-3">
          <ListaItems titulo={titulo} items={items} cambiar={cambiar} extra={extra} />
        </div>
      )}
    </section>
  )
}

interface ListaProps<T extends ItemPedido> {
  items: T[]
  cambiar: (items: T[]) => void
  extra?: (item: T, cambiarItem: (patch: Partial<T>) => void) => ReactNode
  titulo?: string
}

/** Lo que lleva el pedido: cada línea con su cantidad (− +) y el botón de quitar. */
export function ListaItems<T extends ItemPedido>({ items, cambiar, extra, titulo = 'Tu pedido' }: ListaProps<T>) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="m-0 text-[17px] font-bold">{titulo}</h3>
      {items.length ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {items.map((i) => (
            <li key={`${i.producto}-${i.tipo}-${i.gramos}-${i.presentacion}-${i.variedad}-${i.proceso}`}
              className="flex flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-2 shadow-sm motion-safe:animate-aparecer">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-esmeralda/10 text-esmeralda-oscuro">
                <Icon name={iconoItem(i.tipo)} size={20} />
              </span>
              <span className="min-w-0 flex-1 text-[16px]">{nombreItem(i)}</span>
              <Cantidad valor={i.cantidad} unidad={unidadTxt(i.tipo, i.cantidad)} pequeno
                nombre={nombreItem(i)} cambiar={(n) => cambiar(items.map((x) => (x === i ? { ...x, cantidad: n } : x)))} />
              {extra?.(i, (patch) => cambiar(items.map((x) => (x === i ? { ...x, ...patch } : x))))}
              <button type="button" aria-label={`Quitar ${nombreItem(i)}`} onClick={() => cambiar(items.filter((x) => x !== i))}
                className="flex h-11 w-11 items-center justify-center rounded-lg text-peligro transition-colors hover:bg-red-50">
                <Icon name="eliminar" size={22} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[15px] text-pizarra-suave">Aún no has agregado nada.</p>
      )}
    </div>
  )
}

const MAX = 999
const limitar = (n: number) => Math.min(MAX, Math.max(1, Math.round(n) || 1))

interface CantidadProps {
  valor: number
  unidad: string
  cambiar: (n: number) => void
  id?: string
  /** Para los botones de quitar/agregar en la lista ("Más de …"). */
  nombre?: string
  pequeno?: boolean
}

/** − número + : el número también se puede escribir. */
export function Cantidad({ valor, unidad, cambiar, id, nombre, pequeno }: CantidadProps) {
  const [texto, setTexto] = useState<string | null>(null)
  const boton = pequeno ? 'h-10 w-10' : 'h-14 w-14'
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label={nombre ? `Menos de ${nombre}` : 'Menos'} disabled={valor <= 1} onClick={() => cambiar(limitar(valor - 1))}
        className={`flex ${boton} items-center justify-center rounded-xl border border-verde-salvia bg-white disabled:opacity-40`}>
        <Icon name="menos" size={pequeno ? 18 : 24} />
      </button>
      <input id={id} inputMode="numeric" aria-label={id ? undefined : `Cantidad de ${nombre ?? ''}`}
        value={texto ?? String(valor)}
        onChange={(e) => {
          const t = e.target.value.replace(/\D/g, '').slice(0, 3)
          setTexto(t)
          if (t) cambiar(limitar(Number(t)))
        }}
        onBlur={() => setTexto(null)}
        className={`${pequeno ? 'h-10 w-14 text-lg' : 'h-14 w-20 text-2xl'} rounded-xl border border-verde-salvia bg-white text-center font-bold tabular-nums`} />
      {unidad && <span className="min-w-12 text-[15px] text-pizarra">{unidad}</span>}
      <button type="button" aria-label={nombre ? `Más de ${nombre}` : 'Más'} disabled={valor >= MAX} onClick={() => cambiar(limitar(valor + 1))}
        className={`flex ${boton} items-center justify-center rounded-xl bg-esmeralda text-white hover:bg-esmeralda-oscuro disabled:opacity-40`}>
        <Icon name="mas" size={pequeno ? 18 : 24} />
      </button>
    </div>
  )
}
