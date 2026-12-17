import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Chip } from '../../../components/ui/Chip'
import { Icon } from '../../../components/ui/Icon'
import { Loading } from '../../../components/ui/Loading'
import { PageHeading } from '../../../components/ui/PageHeading'
import { cx } from '../../../lib/cx'
import { fecha, hoyISO, money } from '../../../lib/format'
import { pesos } from '../../caja/caja'
import { useCaja } from '../../caja/hooks/useCaja'
import { SERIES } from '../colores'
import { ejePesos } from '../reportes'
import { rangoCaja, RANGOS_CAJA, resumenCaja, type RangoCajaId } from '../reporteCaja'
import { construirReporteCaja } from '../services/reporteCajaPdf'
import { BarrasH, BarrasV, Kpi, Panel } from './Graficas'

/** Reporte de caja menor: cómo empezó el período, qué entró, qué se gastó y cómo quedó. */
export function ReporteCaja() {
  const { movimientos, cargando, error } = useCaja()
  const [rangoId, setRangoId] = useState<RangoCajaId>('mes')
  const [verTabla, setVerTabla] = useState(false)
  const hoy = hoyISO()
  const { rango, d } = useMemo(() => {
    const rango = rangoCaja(rangoId, movimientos, hoy)
    return { rango, d: resumenCaja(movimientos, rango) }
  }, [movimientos, rangoId, hoy])

  if (cargando) return <Loading />

  const nombreRango = RANGOS_CAJA.find((r) => r.id === rangoId)!.nombre
  const cuantos = d.movimientos.length

  function descargarPdf() {
    const url = URL.createObjectURL(new Blob([construirReporteCaja({ ...d, hoy, rango, nombreRango })], { type: 'application/pdf' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `Caja-menor-${rango.desde}-a-${rango.hasta}.pdf`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-6 px-4 pb-12 pt-6 md:px-6">
      <PageHeading title="Reporte de caja menor" hideTitleOnMobile={false}
        subtitle={`${nombreRango}: ${fecha(rango.desde, true)} a ${fecha(rango.hasta, true)}`}
        action={
          <Button variant="secondary" size="lg" onClick={descargarPdf} disabled={Boolean(error)}>
            <Icon name="descargar" size={20} />
            Exportar PDF
          </Button>
        } />
      {error && <Alert kind="error">{error}</Alert>}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Período">
        {RANGOS_CAJA.map((r) => <Chip key={r.id} on={r.id === rangoId} onClick={() => setRangoId(r.id)}>{r.nombre}</Chip>)}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi titulo="Saldo inicial" valor={pesos(d.total.inicial)} detalle={`Antes del ${fecha(rango.desde, true)}`} />
        <Kpi titulo="Ingresos" valor={money(d.total.ingresos)} detalle="Efectivo y Nequi" />
        <Kpi titulo="Gastos" valor={money(d.total.gastos)} detalle="Efectivo y Nequi" />
        <Kpi titulo="Saldo final" valor={pesos(d.total.final)} detalle={`Al ${fecha(rango.hasta, true)}`} destacado />
      </div>

      <Panel titulo="Cuadre de caja" subtitulo="Saldo final = saldo inicial + ingresos − gastos">
        <div className="-mx-4 overflow-x-auto md:mx-0">
          <table className="w-full min-w-[540px] border-collapse text-left text-[15px]">
            <thead>
              <tr className="bg-rocio-claro text-sm text-pizarra">
                <th className="px-4 py-2.5 font-semibold">Medio</th>
                <th className="px-4 py-2.5 text-right font-semibold">Saldo inicial</th>
                <th className="px-4 py-2.5 text-right font-semibold">Ingresos</th>
                <th className="px-4 py-2.5 text-right font-semibold">Gastos</th>
                <th className="px-4 py-2.5 text-right font-semibold">Saldo final</th>
              </tr>
            </thead>
            <tbody>
              {d.cuadre.map((c) => (
                <tr key={c.nombre} className={cx('whitespace-nowrap border-t border-linea tabular-nums', c.nombre === 'Total' && 'bg-rocio font-bold')}>
                  <td className="px-4 py-2.5 font-semibold">{c.nombre}</td>
                  <td className="px-4 py-2.5 text-right">{pesos(c.inicial)}</td>
                  <td className="px-4 py-2.5 text-right">{money(c.ingresos)}</td>
                  <td className="px-4 py-2.5 text-right">{money(c.gastos)}</td>
                  <td className={cx('px-4 py-2.5 text-right font-bold', c.final < 0 && 'text-peligro')}>{pesos(c.final)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel titulo="Ingresos y gastos" subtitulo={`Pesos por ${d.agrupacion === 'dia' ? 'día' : d.agrupacion}`}>
        <BarrasV grupos={d.periodos.map((x) => ({ clave: x.inicio, nombre: x.nombre }))}
          series={[{ clave: 'i', nombre: 'Ingresos', color: SERIES[0] }, { clave: 'g', nombre: 'Gastos', color: SERIES[1] }]}
          valor={(i, s) => (s === 'i' ? d.periodos[i].ingresos : d.periodos[i].gastos)} unidad={money}
          eje={ejePesos} />
        <button type="button" onClick={() => setVerTabla((v) => !v)} aria-expanded={verTabla}
          className="self-start text-[15px] font-semibold text-esmeralda-oscuro hover:underline">
          {verTabla ? 'Ocultar la tabla' : 'Ver como tabla'}
        </button>
        {verTabla && (
          <div className="max-h-[320px] overflow-auto">
            <table className="w-full border-collapse text-left text-[15px]">
              <thead className="sticky top-0 bg-rocio-claro text-sm text-pizarra">
                <tr><th className="px-3 py-2">Período</th><th className="px-3 py-2 text-right">Ingresos</th><th className="px-3 py-2 text-right">Gastos</th><th className="px-3 py-2 text-right">Saldo</th></tr>
              </thead>
              <tbody>
                {d.periodos.map((x) => (
                  <tr key={x.inicio} className="whitespace-nowrap border-t border-linea tabular-nums">
                    <td className="px-3 py-2">{x.nombre}</td>
                    <td className="px-3 py-2 text-right">{money(x.ingresos)}</td>
                    <td className="px-3 py-2 text-right">{money(x.gastos)}</td>
                    <td className="px-3 py-2 text-right">{pesos(x.saldo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel titulo="De dónde vienen los ingresos">
          <BarrasH partes={d.origen} unidad={money} vacio="No hay ingresos en este período." />
        </Panel>
        <Panel titulo="En qué se gastó más" subtitulo="Se suman los gastos con el mismo concepto">
          <BarrasH partes={d.gastos} unidad={money} vacio="No hay gastos en este período." />
        </Panel>
      </div>

      <p className="m-0 text-[15px] text-pizarra">
        {cuantos} {cuantos === 1 ? 'movimiento' : 'movimientos'} en el período. El PDF los trae uno por uno; para corregirlos, entra a{' '}
        <Link to="/caja-menor" className="font-semibold text-esmeralda-oscuro">Caja menor</Link>.
      </p>
    </main>
  )
}
