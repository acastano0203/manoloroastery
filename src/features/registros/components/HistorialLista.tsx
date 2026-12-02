import { Link } from 'react-router-dom'
import { buttonClass } from '../../../components/ui/buttonClass'
import { Icon } from '../../../components/ui/Icon'
import { cx } from '../../../lib/cx'
import { fecha, hoyISO, money } from '../../../lib/format'
import { useFacturasSiigo, type EstadoFactura } from '../hooks/useFacturasSiigo'
import type { Registro } from '../types'
import { calcularCobro } from '../utils'

interface Props {
  grupos: Array<[string, Registro[]]>
  vacioTxt: string
}

/** "Hoy", "Ayer" o "lunes 13 oct 2026". */
function dia(iso: string) {
  if (iso === hoyISO()) return 'Hoy'
  if (iso === hoyISO(-1)) return 'Ayer'
  return fecha(iso, true)
}

const totalDia = (lista: Registro[]) => money(lista.reduce((s, r) => s + calcularCobro(r, r.precios).total, 0))

/** Factura de Siigo del lote: su número, «Pendiente de factura» o si aún se consulta. */
function Factura({ e }: { e: EstadoFactura }) {
  if (e.tipo === 'sin_cotizacion') return <span className="text-pizarra-suave">—</span>
  if (e.tipo === 'consultando') return <span className="text-pizarra-suave">Consultando…</span>
  if (e.tipo === 'sin_consultar') return <span className="text-pizarra-suave" title={e.error}>No se pudo consultar</span>
  return (
    <span className={cx('whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold',
      e.tipo === 'facturado' ? 'bg-verde-menta text-verde-botella' : 'bg-amber-100 text-amber-800')}>
      {e.tipo === 'facturado' ? e.nombre : 'Pendiente de factura'}
    </span>
  )
}

/** Lotes enviados agrupados por día: tabla en escritorio, tarjetas en celular. Muestra si ya se facturó en Siigo. */
export function HistorialLista({ grupos, vacioTxt }: Props) {
  const factura = useFacturasSiigo(grupos.flatMap(([, lista]) => lista))

  if (!grupos.length) {
    return <div className="rounded-xl border border-dashed border-linea-oscuro px-4 py-8 text-center text-pizarra-suave">{vacioTxt}</div>
  }

  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border border-linea bg-white md:block">
        <table className="w-full border-collapse text-left tabular-nums">
          <thead>
            <tr className="bg-rocio-claro text-sm text-pizarra">
              <th className="px-4 py-3 font-semibold">Lote</th>
              <th className="px-4 py-3 font-semibold">Cotización</th>
              <th className="px-4 py-3 font-semibold">Factura</th>
              <th className="px-4 py-3 font-semibold">Cliente</th>
              <th className="px-4 py-3 text-right font-semibold">Libras</th>
              <th className="px-4 py-3 text-right font-semibold">Total</th>
              <th className="px-4 py-3 font-semibold">Pago</th>
              <th className="px-4 py-3 text-right font-semibold"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          {grupos.map(([iso, lista]) => (
            <tbody key={iso}>
              <tr className="border-t border-linea bg-rocio">
                <th colSpan={8} scope="colgroup" className="px-4 py-2 text-left text-sm font-semibold text-pizarra">
                  {dia(iso)} <span className="font-normal text-pizarra-suave">· {lista.length} {lista.length === 1 ? 'lote' : 'lotes'} · {totalDia(lista)}</span>
                </th>
              </tr>
              {lista.map((r) => {
                const c = calcularCobro(r, r.precios)
                return (
                  <tr key={r.id} className="border-t border-linea hover:bg-rocio-claro/60">
                    <td className="px-4 py-3 text-sm font-semibold text-pizarra-suave">{r.codigo}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-pizarra">{r.siigoFactura ?? '—'}</td>
                    <td className="px-4 py-3 text-sm"><Factura e={factura(r)} /></td>
                    <td className="px-4 py-3">
                      <Link to={`/registros/${r.id}`} className="font-semibold text-bosque underline decoration-verde-salvia underline-offset-[3px]">{r.cliente}</Link>
                      {r.almacenamiento && <span className="ml-2 rounded-full bg-verde-menta px-2 py-0.5 text-xs font-semibold text-verde-botella">Almacenado</span>}
                    </td>
                    <td className="px-4 py-3 text-right">{c.librasTxt}</td>
                    <td className="px-4 py-3 text-right font-semibold">{c.totalTxt}</td>
                    <td className="px-4 py-3 text-pizarra">{r.pago ?? '—'}</td>
                    <td className="px-4 py-2">
                      <div className="flex justify-end gap-2">
                        <Link to={`/registros/${r.id}/remision`} className={buttonClass('outline', 'sm')}>
                          <Icon name="compartir" size={18} />
                          Remisión
                        </Link>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          ))}
        </table>
      </div>

      <div className="flex flex-col gap-4 md:hidden">
        {grupos.map(([iso, lista]) => (
          <section key={iso} aria-label={dia(iso)} className="flex flex-col gap-2">
            <h3 className="m-0 text-[15px] font-semibold text-pizarra">
              {dia(iso)} <span className="font-normal text-pizarra-suave">· {lista.length} · {totalDia(lista)}</span>
            </h3>
            {lista.map((r) => {
              const c = calcularCobro(r, r.precios)
              return (
                <div key={r.id} className="flex flex-col gap-2.5 rounded-xl border border-linea bg-white p-3.5">
                  <Link to={`/registros/${r.id}`} className="flex w-full flex-col gap-0.5 text-bosque no-underline">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 text-[17px] font-semibold [overflow-wrap:anywhere]">{r.cliente}</span>
                      <span className="whitespace-nowrap text-[17px] font-bold tabular-nums">{c.totalTxt}</span>
                    </span>
                    <span className="text-[15px] text-pizarra-suave tabular-nums">
                      {r.codigo}{r.siigoFactura && ` · Cotización ${r.siigoFactura}`} · {c.librasTxt} · {r.pago ?? 'Sin dato'}{r.almacenamiento && ' · Almacenado'}
                    </span>
                  </Link>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <Factura e={factura(r)} />
                    <Link to={`/registros/${r.id}/remision`} className={buttonClass('outline', 'md')}>
                      <Icon name="compartir" size={18} />
                      Remisión
                    </Link>
                  </div>
                </div>
              )
            })}
          </section>
        ))}
      </div>

    </>
  )
}
