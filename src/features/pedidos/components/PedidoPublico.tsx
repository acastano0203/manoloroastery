import { useState, type FormEvent } from 'react'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { CelularInput } from '../../../components/ui/CelularInput'
import { Field } from '../../../components/ui/Field'
import { TextInput } from '../../../components/ui/TextInput'
import { cx } from '../../../lib/cx'
import { mensajeError } from '../../../lib/errores'
import { hoyISO } from '../../../lib/format'
import { crearPedido } from '../services/pedidosService'
import type { NuevoPedido } from '../types'
import { DETALLE_MAX, ENTREGA_MAX, validarPedido, type ErroresPedido } from '../utils'
import { ProductosPedido } from './ProductosPedido'

const GUARDADO = 'manolo-pedido-cliente'

/** Nombre, celular y sitio de entrega de la vez pasada, para no volver a escribirlos. */
function datosGuardados(): Pick<NuevoPedido, 'cliente' | 'celular' | 'entrega'> {
  try {
    const d = JSON.parse(localStorage.getItem(GUARDADO) ?? '{}') as Partial<NuevoPedido>
    return { cliente: d.cliente ?? '', celular: d.celular ?? '', entrega: d.entrega ?? '' }
  } catch {
    return { cliente: '', celular: '', entrega: '' }
  }
}

/** Formulario público: el cliente monta su pedido sin cuenta. */
export function PedidoPublico() {
  const [form, setForm] = useState<NuevoPedido>(() => ({ ...datosGuardados(), items: [], detalle: '', paraCuando: hoyISO() }))
  const [errores, setErrores] = useState<ErroresPedido>({})
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [codigo, setCodigo] = useState<string | null>(null)

  const cambiar = (c: Partial<NuevoPedido>) => {
    setForm((f) => ({ ...f, ...c }))
    setErrores((e) => {
      const n = { ...e }
      for (const k of Object.keys(c) as Array<keyof NuevoPedido>) delete n[k === 'items' ? 'detalle' : k]
      return n
    })
    setError(null)
  }

  async function enviar(ev: FormEvent) {
    ev.preventDefault()
    const e = validarPedido(form)
    setErrores(e)
    if (Object.keys(e).length) return
    setEnviando(true)
    try {
      setCodigo(await crearPedido(form))
      localStorage.setItem(GUARDADO, JSON.stringify({ cliente: form.cliente.trim(), celular: form.celular, entrega: form.entrega.trim() }))
    } catch (err) {
      setError(mensajeError(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="flex min-h-screen justify-center bg-rocio px-4 py-8 text-bosque">
      <div className="flex w-full max-w-[520px] flex-col gap-6">
        <header className="flex flex-col items-center gap-3 text-center">
          <img src="/logo.png" alt="Don Manolo" width={96} height={96} className="h-24 w-24 rounded-full border-[3px] border-verde-olivo" />
          <h1 className="m-0 text-[28px] font-bold">Haz tu pedido</h1>
          <p className="m-0 text-[15px] text-pizarra">Cuéntanos qué necesitas y te confirmamos por WhatsApp.</p>
        </header>

        {codigo ? (
          <section className="flex flex-col items-center gap-4 rounded-[14px] border border-linea bg-white p-6 text-center">
            <h2 className="m-0 text-2xl font-bold text-esmeralda-oscuro">¡Recibimos tu pedido!</h2>
            <p className="m-0 text-[17px]">
              Tu número de pedido es <strong className="tabular-nums">{codigo}</strong>. Te escribimos al WhatsApp para confirmarlo.
            </p>
            <Button variant="secondary" size="lg" onClick={() => { setCodigo(null); cambiar({ items: [], detalle: '', paraCuando: hoyISO() }) }}>
              Hacer otro pedido
            </Button>
          </section>
        ) : (
          <form noValidate onSubmit={enviar} className="flex flex-col gap-5 rounded-[14px] border border-linea bg-white p-5 sm:p-6">
            <Field label="Tu nombre" htmlFor="ped-nombre" error={errores.cliente}>
              <TextInput id="ped-nombre" autoComplete="name" maxLength={80} value={form.cliente} error={errores.cliente}
                onChange={(e) => cambiar({ cliente: e.target.value })} />
            </Field>
            <Field label="Tu celular (WhatsApp)" htmlFor="ped-celular" error={errores.celular}>
              <CelularInput id="ped-celular" value={form.celular} error={errores.celular} onChange={(v) => cambiar({ celular: v })} />
            </Field>
            <ProductosPedido items={form.items} cambiar={(items) => cambiar({ items })} />
            <Field label="¿Algo más? (opcional)" htmlFor="ped-detalle" error={errores.detalle}
              hint="Otro café, el tipo de molienda o cualquier detalle.">
              <textarea id="ped-detalle" rows={3} maxLength={DETALLE_MAX} value={form.detalle}
                placeholder="Ej.: molido para prensa francesa"
                aria-invalid={errores.detalle ? true : undefined}
                aria-describedby={errores.detalle ? 'ped-detalle-error' : undefined}
                onChange={(e) => cambiar({ detalle: e.target.value })}
                className={cx('rounded-[10px] bg-white px-4 py-3 text-lg',
                  errores.detalle ? 'border-2 border-peligro' : 'border border-verde-salvia focus:border-esmeralda')} />
            </Field>
            <Field label="¿Dónde lo entregamos? (opcional)" htmlFor="ped-entrega" hint="Dirección, barrio o sitio. Si lo recoges, déjalo vacío.">
              <TextInput id="ped-entrega" autoComplete="street-address" maxLength={ENTREGA_MAX} value={form.entrega}
                placeholder="Ej.: Cra 10 # 20-30, barrio Centro" onChange={(e) => cambiar({ entrega: e.target.value })} />
            </Field>
            <Field label="¿Para cuándo lo necesitas? (opcional)" htmlFor="ped-fecha" error={errores.paraCuando}>
              <TextInput id="ped-fecha" type="date" min={hoyISO()} value={form.paraCuando} error={errores.paraCuando}
                onChange={(e) => cambiar({ paraCuando: e.target.value })} className="max-w-[260px]" />
            </Field>
            {error && <Alert kind="error">{error}</Alert>}
            <Button type="submit" size="xxl" disabled={enviando} className="font-bold">
              {enviando ? 'Enviando…' : 'Enviar pedido'}
            </Button>
          </form>
        )}
      </div>
    </main>
  )
}
