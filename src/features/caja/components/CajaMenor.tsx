import { useState } from 'react'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Chip } from '../../../components/ui/Chip'
import { Icon } from '../../../components/ui/Icon'
import { Loading } from '../../../components/ui/Loading'
import { PageHeading } from '../../../components/ui/PageHeading'
import { Paginacion } from '../../../components/ui/Paginacion'
import { SearchInput } from '../../../components/ui/SearchInput'
import { cx } from '../../../lib/cx'
import { hoyISO } from '../../../lib/format'
import { paginar } from '../../registros/historial'
import { enPeriodo, esAutomatico, filtrarMovimientos, PERIODOS, pesos, saldo, sumar, type Periodo } from '../caja'
import { useCaja } from '../hooks/useCaja'
import { crearMovimiento, editarMovimiento, eliminarMovimiento } from '../services/cajaService'
import { METODOS_CAJA, type MetodoCaja, type Movimiento, type TipoMovimiento } from '../types'
import { MovimientoForm } from './MovimientoForm'
import { MovimientosLista } from './MovimientosLista'
import { Ventana } from './Ventana'

const POR_PAGINA = 20
const TIPOS: ReadonlyArray<[TipoMovimiento | null, string]> = [[null, 'Todos'], ['Ingreso', 'Ingresos'], ['Gasto', 'Gastos']]

/** Total con lo que hay en efectivo y en Nequi. */
function Tarjeta({ titulo, valor, partes, principal }: { titulo: string; valor: number; partes: (m: MetodoCaja) => number; principal?: boolean }) {
  return (
    <div className={cx('rounded-xl border p-4', principal ? 'border-esmeralda bg-verde-menta/50' : 'border-linea bg-white')}>
      <div className="text-sm font-medium text-pizarra">{titulo}</div>
      <div className={cx('mt-1 font-display text-[28px] font-bold tabular-nums', valor < 0 && 'text-red-800')}>{pesos(valor)}</div>
      <div className="mt-1 flex flex-wrap gap-x-4 text-[15px] text-pizarra tabular-nums">
        {METODOS_CAJA.map((m) => <span key={m} className="whitespace-nowrap">{m} {pesos(partes(m))}</span>)}
      </div>
    </div>
  )
}

export function CajaMenor() {
  const { movimientos, cargando, error, ejecutar } = useCaja()
  const [periodo, setPeriodo] = useState<Periodo>('mes')
  const [tipo, setTipo] = useState<TipoMovimiento | null>(null)
  const [metodo, setMetodo] = useState<MetodoCaja | null>(null)
  const [q, setQ] = useState('')
  const [pagina, setPagina] = useState(1)
  const [form, setForm] = useState<{ tipo: TipoMovimiento; m?: Movimiento } | null>(null)
  const [borrar, setBorrar] = useState<Movimiento | null>(null)

  const hoy = hoyISO()
  const delPeriodo = movimientos.filter((m) => enPeriodo(m.fecha, periodo, hoy))
  const lista = filtrarMovimientos(delPeriodo, { tipo, metodo, q })
  const pag = paginar(lista, pagina, POR_PAGINA)
  const nombre = periodo === 'todo' ? 'en total' : PERIODOS.find(([p]) => p === periodo)![1].toLowerCase()
  // Al cambiar un filtro se vuelve a la primera página.
  const filtrar = (cambio: () => void) => { cambio(); setPagina(1) }

  return (
    <main className="mx-auto flex w-full max-w-[1640px] flex-1 flex-col gap-5 px-4 pb-12 pt-6 md:px-6">
      <PageHeading title="Caja menor" subtitle="Efectivo y Nequi. Los lotes entregados y los pedidos despachados entran solos."
        action={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <Button variant="outline" size="lg" onClick={() => setForm({ tipo: 'Ingreso' })}><Icon name="mas" size={20} />Ingreso</Button>
            <Button size="lg" onClick={() => setForm({ tipo: 'Gasto' })}><Icon name="mas" size={20} />Gasto</Button>
          </div>
        } />
      {error && <Alert kind="error">{error}</Alert>}
      {cargando ? <Loading /> : (
        <>
          <section aria-label="Totales" className="grid gap-3 lg:grid-cols-3">
            <Tarjeta principal titulo="Saldo en caja" valor={saldo(movimientos)} partes={(m) => saldo(movimientos, m)} />
            <Tarjeta titulo={`Ingresos · ${nombre}`} valor={sumar(delPeriodo, 'Ingreso')} partes={(m) => sumar(delPeriodo, 'Ingreso', m)} />
            <Tarjeta titulo={`Gastos · ${nombre}`} valor={sumar(delPeriodo, 'Gasto')} partes={(m) => sumar(delPeriodo, 'Gasto', m)} />
          </section>
          <section aria-label="Movimientos" className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <div className="lg:w-[300px]">
                <SearchInput value={q} onChange={(v) => filtrar(() => setQ(v))} placeholder="Buscar por concepto" ariaLabel="Buscar por concepto" />
              </div>
              <div role="group" aria-label="Período" className="flex flex-wrap gap-1.5">
                {PERIODOS.map(([p, n]) => <Chip key={p} on={periodo === p} onClick={() => filtrar(() => setPeriodo(p))}>{n}</Chip>)}
              </div>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <div role="group" aria-label="Tipo" className="flex flex-wrap gap-1.5">
                {TIPOS.map(([t, n]) => <Chip key={n} on={tipo === t} onClick={() => filtrar(() => setTipo(t))}>{n}</Chip>)}
              </div>
              <div role="group" aria-label="Medio de pago" className="flex flex-wrap gap-1.5">
                {METODOS_CAJA.map((m) => <Chip key={m} on={metodo === m} onClick={() => filtrar(() => setMetodo(metodo === m ? null : m))}>{m}</Chip>)}
              </div>
            </div>
            {lista.length ? (
              <MovimientosLista lista={pag.items} onEditar={(m) => setForm({ tipo: m.tipo, m })} onEliminar={setBorrar} />
            ) : (
              <div className="rounded-xl border border-dashed border-linea-oscuro px-4 py-8 text-center text-pizarra-suave">
                {movimientos.length ? 'No hay movimientos con estos filtros.' : 'Aún no hay ingresos ni gastos.'}
              </div>
            )}
            <Paginacion pagina={pag.pagina} paginas={pag.paginas} desde={pag.desde} hasta={pag.hasta} total={lista.length}
              nombre={['movimiento', 'movimientos']} onCambiar={setPagina} />
          </section>
        </>
      )}
      {form && (
        <MovimientoForm tipo={form.tipo} movimiento={form.m} onCerrar={() => setForm(null)}
          onGuardar={(d) => ejecutar(() => (form.m ? editarMovimiento(form.m.id, d) : crearMovimiento(form.tipo, d)))} />
      )}
      {borrar && <Confirmar m={borrar} onCerrar={() => setBorrar(null)} onEliminar={() => ejecutar(() => eliminarMovimiento(borrar))} />}
    </main>
  )
}

function Confirmar({ m, onCerrar, onEliminar }: { m: Movimiento; onCerrar: () => void; onEliminar: () => Promise<string | null> }) {
  const [borrando, setBorrando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function eliminar() {
    setBorrando(true)
    const fallo = await onEliminar()
    setBorrando(false)
    if (fallo) setError(fallo)
    else onCerrar()
  }
  return (
    <Ventana alerta titulo={`¿Eliminar este ${m.tipo.toLowerCase()}?`} onCerrar={onCerrar}>
      <p className="m-0 text-[15px] text-pizarra">
        <strong>{m.concepto}</strong> · {pesos(m.valor)} · {m.metodo}. {esAutomatico(m) && `Sale de la caja menor; el ${m.loteId ? 'lote' : 'pedido'} no se borra. `}No se puede deshacer.
      </p>
      {error && <Alert kind="error">{error}</Alert>}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="lg" autoFocus onClick={onCerrar}>No</Button>
        <Button variant="danger" size="lg" disabled={borrando} onClick={() => void eliminar()}>{borrando ? 'Eliminando…' : 'Sí, eliminar'}</Button>
      </div>
    </Ventana>
  )
}
