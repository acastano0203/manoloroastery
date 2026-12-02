import { useEffect, useState } from 'react'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { Loading } from '../../../components/ui/Loading'
import { PageHeading } from '../../../components/ui/PageHeading'
import { cx } from '../../../lib/cx'
import { cel, fecha, fechaHora } from '../../../lib/format'
import { usePedidos } from '../hooks/usePedidos'
import type { Pedido } from '../types'
import { haceCuanto, linkPedir, urgencia } from '../utils'

/** Pedidos que montan los clientes desde el link público: se despachan aquí. */
export function Pedidos() {
  const { pendientes, despachados, cargando, error, setError, enCurso, cambiarEstado, eliminar } = usePedidos()
  const [copiado, setCopiado] = useState(false)
  const [ahora, setAhora] = useState(() => Date.now())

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
          <section aria-labelledby="ped-pendientes" className="flex flex-col gap-3">
            <h2 id="ped-pendientes" className="m-0 text-xl font-bold">
              Por despachar <span className="text-pizarra-suave">({pendientes.length})</span>
            </h2>
            {pendientes.length === 0
              ? <p className="m-0 rounded-[14px] border border-dashed border-linea bg-white p-5 text-[15px] text-pizarra">No hay pedidos pendientes.</p>
              : pendientes.map((p) => (
                <TarjetaPedido key={p.id} p={p} ahora={ahora} ocupado={enCurso.has(p.id)}
                  onDespachar={() => cambiarEstado(p.id, 'Despachado')} onEliminar={() => eliminar(p.id)} />
              ))}
          </section>

          {despachados.length > 0 && (
            <section aria-labelledby="ped-despachados" className="flex flex-col gap-3">
              <h2 id="ped-despachados" className="m-0 text-xl font-bold">Despachados recientes</h2>
              {despachados.map((p) => (
                <TarjetaPedido key={p.id} p={p} ahora={ahora} ocupado={enCurso.has(p.id)}
                  onPendiente={() => cambiarEstado(p.id, 'Pendiente')} />
              ))}
            </section>
          )}
        </>
      )}
    </main>
  )
}

interface TarjetaProps {
  p: Pedido
  ahora: number
  ocupado: boolean
  onDespachar?: () => void
  onPendiente?: () => void
  onEliminar?: () => void
}

function TarjetaPedido({ p, ahora, ocupado, onDespachar, onPendiente, onEliminar }: TarjetaProps) {
  const [confirmar, setConfirmar] = useState(false)
  const pendiente = p.estado === 'Pendiente'
  const urge = pendiente ? urgencia(p.paraCuando) : null

  return (
    <article aria-label={`Pedido ${p.codigo}`}
      className={cx('flex flex-col gap-3 rounded-[14px] border bg-white p-4 sm:p-5', pendiente ? 'border-linea' : 'border-linea opacity-80')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold tabular-nums text-pizarra">{p.codigo}</span>
            <span className="text-lg font-bold">{p.cliente}</span>
          </div>
          <a href={`https://wa.me/57${p.celular}`} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-esmeralda-oscuro">
            <Icon name="whatsapp" size={16} />
            {cel(p.celular)}
          </a>
        </div>
        <div className="flex flex-col items-end gap-1 text-sm text-pizarra">
          <span title={fechaHora(p.creadoAt)}>{haceCuanto(p.creadoAt, ahora)}</span>
          {p.paraCuando && (
            <span className={cx('rounded-full px-2.5 py-0.5 font-semibold',
              urge === 'vencido' ? 'bg-red-100 text-red-800' : urge === 'hoy' ? 'bg-amber-100 text-amber-900' : 'bg-rocio-claro text-bosque')}>
              {urge === 'hoy' ? 'Para hoy' : `Para el ${fecha(p.paraCuando)}`}
            </span>
          )}
          {!pendiente && p.despachadoAt && <span>Despachado {fechaHora(p.despachadoAt)}</span>}
        </div>
      </div>

      <p className="m-0 whitespace-pre-wrap break-words text-[16px]">{p.detalle}</p>

      <div className="flex flex-wrap justify-end gap-2">
        {pendiente && onEliminar && (confirmar ? (
          <>
            <span className="self-center text-[15px] text-pizarra">¿Eliminar este pedido?</span>
            <Button variant="outline" size="sm" onClick={() => setConfirmar(false)}>No</Button>
            <Button variant="danger" size="sm" disabled={ocupado} onClick={onEliminar}>Sí, eliminar</Button>
          </>
        ) : (
          <Button variant="dangerOutline" size="sm" disabled={ocupado} onClick={() => setConfirmar(true)}>Eliminar</Button>
        ))}
        {pendiente && onDespachar && !confirmar && (
          <Button size="sm" disabled={ocupado} onClick={onDespachar} className="font-bold">
            <Icon name="check" size={18} />
            {ocupado ? 'Guardando…' : 'Marcar despachado'}
          </Button>
        )}
        {!pendiente && onPendiente && (
          <Button variant="outline" size="sm" disabled={ocupado} onClick={onPendiente}>Volver a pendiente</Button>
        )}
      </div>
    </article>
  )
}
