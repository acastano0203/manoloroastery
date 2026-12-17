import { Link } from 'react-router-dom'
import { Button } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { cx } from '../../../lib/cx'
import { fecha, money } from '../../../lib/format'
import { usePermisos } from '../../admin/hooks/usePermisos'
import type { Movimiento } from '../types'

interface Props {
  lista: Movimiento[]
  onEditar: (m: Movimiento) => void
  onEliminar: (m: Movimiento) => void
}

const Valor = ({ m }: { m: Movimiento }) => (
  <span className={cx('whitespace-nowrap font-bold tabular-nums', m.tipo === 'Gasto' ? 'text-red-800' : 'text-verde-botella')}>
    {m.tipo === 'Gasto' ? '−' : '+'}{money(m.valor)}
  </span>
)

const Tipo = ({ m }: { m: Movimiento }) => (
  <span className={cx('whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold',
    m.tipo === 'Gasto' ? 'bg-red-100 text-red-800' : 'bg-verde-menta text-verde-botella')}>{m.tipo}</span>
)

/** Ingresos y gastos: tabla en escritorio, tarjetas en celular. Cada uno se edita o se elimina. */
export function MovimientosLista({ lista, onEditar, onEliminar }: Props) {
  const { veLotes } = usePermisos()
  const concepto = (m: Movimiento) => m.loteId && veLotes
    ? <Link to={`/registros/${m.loteId}`} className="text-bosque underline decoration-verde-salvia underline-offset-[3px]">{m.concepto}</Link>
    : m.concepto
  const acciones = (m: Movimiento) => (
    <span className="flex shrink-0 justify-end gap-2">
      <Button variant="outline" size="sm" aria-label={`Editar ${m.concepto}`} title="Editar" onClick={() => onEditar(m)}><Icon name="editar" size={18} /></Button>
      <Button variant="dangerOutline" size="sm" aria-label={`Eliminar ${m.concepto}`} title="Eliminar" onClick={() => onEliminar(m)}><Icon name="eliminar" size={18} /></Button>
    </span>
  )
  return (
    <>
      <div className="relative hidden overflow-x-auto rounded-xl border border-linea bg-white lg:block">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-rocio-claro text-sm text-pizarra">
              <th className="px-4 py-3 font-semibold">Fecha</th>
              <th className="px-4 py-3 font-semibold">Tipo</th>
              <th className="w-full px-4 py-3 font-semibold">Concepto</th>
              <th className="px-4 py-3 font-semibold">Medio</th>
              <th className="px-4 py-3 text-right font-semibold">Valor</th>
              <th className="px-4 py-3"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {lista.map((m) => (
              <tr key={m.id} className="border-t border-linea hover:bg-rocio-claro/60">
                <td className="whitespace-nowrap px-4 py-3 text-sm text-pizarra tabular-nums">{fecha(m.fecha, true)}</td>
                <td className="px-4 py-3"><Tipo m={m} /></td>
                <td className="px-4 py-3 font-semibold [overflow-wrap:anywhere]">{concepto(m)}</td>
                <td className="px-4 py-3 text-pizarra">{m.metodo}</td>
                <td className="px-4 py-3 text-right"><Valor m={m} /></td>
                <td className="px-4 py-2">{acciones(m)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 lg:hidden">
        {lista.map((m) => (
          <li key={m.id} className="flex flex-col gap-2 rounded-xl border border-linea bg-white p-3.5">
            <span className="flex items-baseline justify-between gap-3 text-[17px]">
              <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{concepto(m)}</span>
              <Valor m={m} />
            </span>
            <span className="flex items-center justify-between gap-2">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-pizarra-suave"><Tipo m={m} />{m.metodo} · {fecha(m.fecha)}</span>
              {acciones(m)}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}
