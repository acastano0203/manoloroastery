import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { Loading } from '../../../components/ui/Loading'
import { PageHeading } from '../../../components/ui/PageHeading'
import { SearchInput } from '../../../components/ui/SearchInput'
import { coincide } from '../../../lib/buscar'
import { cx } from '../../../lib/cx'
import { cel, fechaHora, money } from '../../../lib/format'
import { useClientesSiigo } from '../../configuracion/hooks/useClientesSiigo'
import type { ClienteDeSiigo } from '../../configuracion/services/siigoService'
import { usePedidos } from '../hooks/usePedidos'
import type { Pedido } from '../types'
import { haceCuanto, linkPedir, nombreItem, totalPedido } from '../utils'
import { DetallePedido, EstadoPedidoChip, ParaCuandoChip, type EnSiigo } from './DetallePedido'
import { iconoItem } from './ProductosPedido'

/** Pedidos que montan los clientes desde el link público: se despachan aquí. */
export function Pedidos() {
  const { pendientes, despachados, cargando, error, setError, enCurso, cambiarEstado, eliminar, editar } = usePedidos()
  const [q, setQ] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [ahora, setAhora] = useState(() => Date.now())
  const [abierto, setAbierto] = useState<string | null>(null)
  const cerrar = useCallback(() => setAbierto(null), [])
  const siigo = useClientesSiigo()
  // Clientes de Siigo por celular, para saber a quién corresponde cada pedido.
  const porCelular = useMemo(() => {
    const m = new Map<string, ClienteDeSiigo[]>()
    for (const c of siigo.clientes ?? []) if (c.celular) m.set(c.celular, [...(m.get(c.celular) ?? []), c])
    return m
  }, [siigo.clientes])
  const enSiigo = (celular: string): EnSiigo =>
    siigo.clientes ? porCelular.get(celular) ?? [] : siigo.cargando ? 'cargando' : 'error'

  // "hace 3 h" se mantiene al día con la pantalla abierta.
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [])

  async function copiarLink() {
    try {
      await navigator.clipboard.writeText(linkPedir())
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2500)
    } catch {
      setError(`No se pudo copiar. El link es: ${linkPedir()}`)
    }
  }

  // Se busca en las listas para que el detalle abierto se actualice con los cambios en vivo.
  const elegido = abierto ? [...pendientes, ...despachados].find((p) => p.id === abierto) ?? null : null

  const filtrar = (lista: Pedido[]) => lista.filter((p) =>
    coincide(q, p.cliente, p.codigo, p.celular, p.docNum, p.entrega, ...(p.items.length ? p.items.map(nombreItem) : [p.detalle])))
  const porDespachar = filtrar(pendientes)
  const yaDespachados = filtrar(despachados)

  const textoWhatsapp = encodeURIComponent(`Hola, para hacer tu pedido a Don Manolo entra aquí: ${linkPedir()}`)

  return (
    <main className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col gap-6 px-4 pb-12 pt-6 md:px-6">
      <PageHeading
        title="Pedidos"
        subtitle="Los clientes los montan desde el link. Mientras haya pedidos sin despachar, a Manuel le llega un recordatorio por WhatsApp."
      />

      <section className="flex flex-col gap-3 rounded-[14px] border border-linea bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="min-w-0">
          <div className="text-[15px] font-semibold">Link para los clientes</div>
          <div className="truncate text-[15px] text-pizarra">{linkPedir()}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={copiarLink}>
            <Icon name={copiado ? 'check' : 'compartir'} size={18} />
            {copiado ? 'Copiado' : 'Copiar link'}
          </Button>
          <a href={`https://wa.me/?text=${textoWhatsapp}`} target="_blank" rel="noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-verde-salvia bg-white px-3.5 text-[15px] font-semibold text-bosque no-underline hover:border-esmeralda hover:bg-esmeralda/10">
            <Icon name="whatsapp" size={18} />
            Enviar por WhatsApp
          </a>
        </div>
      </section>

      {error && <Alert kind="error" onClose={() => setError(null)}>{error}</Alert>}

      {cargando ? <Loading /> : (
        <>
          {pendientes.length + despachados.length > 0 && (
            <SearchInput value={q} onChange={setQ} placeholder="Cliente, producto o pedido" ariaLabel="Buscar por cliente, producto o código de pedido" />
          )}
          <section aria-labelledby="ped-pendientes" className="flex flex-col gap-3">
            <h2 id="ped-pendientes" className="m-0 flex items-center gap-2 text-xl font-bold">
              <Icon name="reloj" size={22} className="text-amber-600" />
              Por despachar <span className="text-pizarra-suave">({porDespachar.length})</span>
            </h2>
            {porDespachar.length === 0
              ? (
                <p className="m-0 flex items-center gap-2 rounded-[14px] border border-dashed border-linea bg-white p-5 text-[15px] text-pizarra motion-safe:animate-aparecer">
                  <Icon name="check" size={20} className="text-esmeralda" />
                  {q.trim() && pendientes.length ? `No hay pedidos pendientes con «${q.trim()}».` : 'No hay pedidos pendientes.'}
                </p>
              )
              : (
                <div className={GRILLA}>
                  {porDespachar.map((p, n) => <TarjetaPedido key={p.id} p={p} n={n} ahora={ahora} onAbrir={() => setAbierto(p.id)} />)}
                </div>
              )}
          </section>

          {yaDespachados.length > 0 && (
            <section aria-labelledby="ped-despachados" className="flex flex-col gap-3">
              <h2 id="ped-despachados" className="m-0 flex items-center gap-2 text-xl font-bold">
                <Icon name="check" size={22} className="text-esmeralda" />
                Despachados recientes
              </h2>
              <div className={GRILLA}>
                {yaDespachados.map((p, n) => <TarjetaPedido key={p.id} p={p} n={n} ahora={ahora} onAbrir={() => setAbierto(p.id)} />)}
              </div>
            </section>
          )}
        </>
      )}

      {elegido && (
        <DetallePedido p={elegido} ahora={ahora} siigo={enSiigo(elegido.celular)} ocupado={enCurso.has(elegido.id)}
          onCerrar={cerrar} onEstado={(e) => void cambiarEstado(elegido.id, e)} onEliminar={() => eliminar(elegido.id)}
          onEditar={(e) => editar(elegido.id, e)} />
      )}
    </main>
  )
}

const GRILLA = 'grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4'

/** Resumen corto del pedido: "3 productos" o el comienzo del texto (pedidos de antes). */
function resumen(p: Pedido) {
  if (!p.items.length) return p.detalle
  return p.items.length === 1 ? '1 producto' : `${p.items.length} productos`
}

/** Tarjeta compacta: lo justo para ubicar el pedido. Al tocarla se abre el detalle. */
function TarjetaPedido({ p, n, ahora, onAbrir }: { p: Pedido; n: number; ahora: number; onAbrir: () => void }) {
  const { total } = totalPedido(p.items)
  const pendiente = p.estado === 'Pendiente'
  const tipos = [...new Set(p.items.map((i) => iconoItem(i.tipo)))]
  return (
    <article aria-label={`Pedido ${p.codigo}`} style={{ animationDelay: `${Math.min(n, 12) * 35}ms` }} className="motion-safe:animate-aparecer">
      <button type="button" onClick={onAbrir} aria-haspopup="dialog"
        className={cx('group relative flex min-h-[160px] w-full flex-col gap-1.5 overflow-hidden rounded-[16px] border bg-white p-3.5 pt-4 text-left text-bosque shadow-sm',
          'transition duration-200 ease-out hover:border-esmeralda hover:shadow-lg focus-visible:border-esmeralda motion-safe:hover:-translate-y-1 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98]',
          'min-[420px]:min-h-[230px]',
          pendiente ? 'border-linea' : 'border-linea bg-rocio/60 opacity-80 hover:opacity-100')}>
        <span className={cx('absolute inset-x-0 top-0 h-1.5', pendiente ? 'bg-amber-400' : 'bg-esmeralda')} aria-hidden="true" />
        <span className="flex items-center justify-between gap-2">
          <span className="text-[14px] font-bold tabular-nums text-pizarra">{p.codigo}</span>
          <EstadoPedidoChip estado={p.estado} />
        </span>
        <span className="mt-1 flex items-start gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-esmeralda/10 text-esmeralda-oscuro transition-colors group-hover:bg-esmeralda group-hover:text-white">
            <Icon name="usuario" size={17} />
          </span>
          <span className="line-clamp-2 break-words text-[17px] font-bold leading-tight">{p.cliente}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[14px] text-pizarra tabular-nums">
          <Icon name="whatsapp" size={14} />
          {cel(p.celular)}
        </span>
        {p.entrega && (
          <span className="inline-flex min-w-0 items-center gap-1.5 text-[14px] text-pizarra-suave">
            <Icon name="ubicacion" size={15} />
            <span className="line-clamp-1 break-words">{p.entrega}</span>
          </span>
        )}
        <span className="inline-flex min-w-0 items-center gap-1.5 text-[14px] text-pizarra-suave">
          {tipos.length ? tipos.map((t) => <Icon key={t} name={t} size={15} />) : <Icon name="nota" size={15} />}
          <span className="line-clamp-1 break-words">{resumen(p)}</span>
        </span>
        <span className="mt-auto flex flex-col gap-1.5">
          {p.items.length > 0 && <span className="font-display text-xl font-bold tabular-nums text-esmeralda-oscuro">{money(total)}</span>}
          <span className="flex flex-wrap items-center gap-1.5 text-[13px] text-pizarra-suave">
            <ParaCuandoChip p={p} />
            {p.factura === 'Electrónica' && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-rocio-claro px-2.5 py-0.5 font-semibold text-bosque">
                <Icon name="nota" size={14} />
                F. electrónica
              </span>
            )}
            <span className="inline-flex items-center gap-1" title={fechaHora(p.creadoAt)}>
              <Icon name="reloj" size={13} />
              {haceCuanto(p.creadoAt, ahora)}
            </span>
          </span>
        </span>
        <span className="absolute bottom-3 right-3 text-pizarra-suave opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" aria-hidden="true">
          <Icon name="adelante" size={18} />
        </span>
      </button>
    </article>
  )
}
