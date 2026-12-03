import { useEffect, useState, type FormEvent } from 'react'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { CelularInput } from '../../../components/ui/CelularInput'
import { Field } from '../../../components/ui/Field'
import { Icon } from '../../../components/ui/Icon'
import { FieldError } from '../../../components/ui/FieldError'
import { TextInput } from '../../../components/ui/TextInput'
import { mensajeError } from '../../../lib/errores'
import { hoyISO } from '../../../lib/format'
import { crearPedido, obtenerOpcionesPedido } from '../services/pedidosService'
import type { NuevoPedido } from '../types'
import { DETALLE_MAX, ENTREGA_MAX, VARIEDADES_INICIALES, validarPedido, type ErroresPedido } from '../utils'
import { ListaItems, ProductosPedido } from './ProductosPedido'

/** Formulario vacío: cada pedido empieza de cero (no se recuerda nada del anterior). */
const vacio = (): NuevoPedido => ({ cliente: '', celular: '', entrega: '', items: [], detalle: '', paraCuando: hoyISO() })

// Antes se guardaban nombre, celular y entrega en el navegador: se borra lo que haya quedado.
const GUARDADO_ANTES = 'manolo-pedido-cliente'

/** Formulario público: el cliente monta su pedido sin cuenta. */
export function PedidoPublico() {
  const [form, setForm] = useState<NuevoPedido>(vacio)
  const [errores, setErrores] = useState<ErroresPedido>({})
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [codigo, setCodigo] = useState<string | null>(null)

  // Variedades de Configuración (mientras llegan, o si falla, las de siempre).
  const [variedades, setVariedades] = useState<readonly string[]>(VARIEDADES_INICIALES)

  useEffect(() => {
    try { localStorage.removeItem(GUARDADO_ANTES) } catch { /* sin acceso al almacenamiento */ }
    let vivo = true
    obtenerOpcionesPedido().then((o) => { if (vivo) setVariedades(o.variedades) }).catch(() => {})
    return () => { vivo = false }
  }, [])

  const cambiar = (c: Partial<NuevoPedido>) => {
    setForm((f) => ({ ...f, ...c }))
    setErrores((e) => {
      const n = { ...e }
      // Escribir en «¿Algo más?» también cuenta como pedido: quita el aviso de agregar un producto.
      for (const k of Object.keys(c) as Array<keyof NuevoPedido>) delete n[k === 'detalle' ? 'items' : k]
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
      setForm(vacio())
      setErrores({})
    } catch (err) {
      setError(mensajeError(err))
    } finally {
      setEnviando(false)
    }
  }

  const nuevo = () => { setCodigo(null); setForm(vacio()); setErrores({}); setError(null); window.scrollTo({ top: 0 }) }
  const tarjeta = 'rounded-[16px] border border-linea bg-white p-4 shadow-sm sm:p-6'

  return (
    <main className="min-h-screen bg-rocio px-3 py-6 text-bosque sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-6">
        <header className="flex flex-col items-center gap-3 text-center sm:flex-row sm:gap-4 sm:text-left">
          <img src="/logo.png" alt="Don Manolo" width={96} height={96}
            className="h-20 w-20 shrink-0 rounded-full border-[3px] border-verde-olivo sm:h-24 sm:w-24" />
          <div className="flex flex-col gap-1">
            <h1 className="m-0 text-[26px] font-bold sm:text-[32px]">Haz tu pedido</h1>
            <p className="m-0 text-[15px] text-pizarra sm:text-[16px]">Cuéntanos qué necesitas y te confirmamos por WhatsApp.</p>
          </div>
        </header>

        {codigo ? (
          <section className={`${tarjeta} mx-auto flex w-full max-w-[560px] flex-col items-center gap-4 text-center motion-safe:animate-aparecer`}>
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-esmeralda/15 text-esmeralda-oscuro">
              <Icon name="check" size={34} />
            </span>
            <h2 className="m-0 text-2xl font-bold text-esmeralda-oscuro">¡Recibimos tu pedido!</h2>
            <p className="m-0 text-[17px]">
              Tu número de pedido es <strong className="tabular-nums">{codigo}</strong>. Te escribimos al WhatsApp para confirmarlo.
            </p>
            <Button variant="secondary" size="lg" onClick={nuevo}>Hacer otro pedido</Button>
          </section>
        ) : (
          <form noValidate onSubmit={enviar}
            className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
            {/* Izquierda: datos del cliente y el selector de productos. */}
            <div className="flex min-w-0 flex-col gap-4 sm:gap-6">
              <section aria-labelledby="ped-datos" className={`${tarjeta} flex flex-col gap-4`}>
                <h2 id="ped-datos" className="m-0 flex items-center gap-2 text-lg font-bold">
                  <Icon name="usuario" size={20} className="text-esmeralda-oscuro" />
                  Tus datos
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field label="Tu nombre" htmlFor="ped-nombre" error={errores.cliente}>
                    <TextInput id="ped-nombre" autoComplete="name" maxLength={80} value={form.cliente} error={errores.cliente}
                      onChange={(e) => cambiar({ cliente: e.target.value })} />
                  </Field>
                  <Field label="Tu celular (WhatsApp)" htmlFor="ped-celular" error={errores.celular}>
                    <CelularInput id="ped-celular" value={form.celular} error={errores.celular} onChange={(v) => cambiar({ celular: v })} />
                  </Field>
                </div>
              </section>

              <section aria-labelledby="ped-productos" className={`${tarjeta} flex flex-col gap-4`}>
                <h2 id="ped-productos" className="m-0 flex items-center gap-2 text-lg font-bold">
                  <Icon name="cafe" size={20} className="text-esmeralda-oscuro" />
                  Elige tus productos
                </h2>
                <ProductosPedido variedades={variedades} items={form.items} cambiar={(items) => cambiar({ items })} conLista={false} />
              </section>
            </div>

            {/* Derecha (abajo en celular y tablet): lo que lleva, entrega y enviar. Fija al bajar en pantallas grandes. */}
            <aside className={`${tarjeta} flex min-w-0 flex-col gap-4 lg:sticky lg:top-6`}>
              <ListaItems items={form.items} cambiar={(items) => cambiar({ items })} />
              {errores.items && <FieldError id="ped-items-error">{errores.items}</FieldError>}
              <div className="flex flex-col gap-4 border-t border-linea pt-4">
                <Field label="¿Algo más? (opcional)" htmlFor="ped-detalle" hint="Otro café, el tipo de molienda o cualquier detalle.">
                  <textarea id="ped-detalle" rows={3} maxLength={DETALLE_MAX} value={form.detalle}
                    placeholder="Ej.: molido para prensa francesa"
                    onChange={(e) => cambiar({ detalle: e.target.value })}
                    className="rounded-[10px] border border-verde-salvia bg-white px-4 py-3 text-lg focus:border-esmeralda" />
                </Field>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-1">
                  <Field label="¿Dónde lo entregamos? (opcional)" htmlFor="ped-entrega" hint="Dirección, barrio o sitio. Si lo recoges, déjalo vacío.">
                    <TextInput id="ped-entrega" autoComplete="street-address" maxLength={ENTREGA_MAX} value={form.entrega}
                      placeholder="Ej.: Cra 10 # 20-30, barrio Centro" onChange={(e) => cambiar({ entrega: e.target.value })} />
                  </Field>
                  <Field label="¿Para cuándo lo necesitas? (opcional)" htmlFor="ped-fecha" error={errores.paraCuando}>
                    <TextInput id="ped-fecha" type="date" min={hoyISO()} value={form.paraCuando} error={errores.paraCuando}
                      onChange={(e) => cambiar({ paraCuando: e.target.value })} />
                  </Field>
                </div>
              </div>
              {error && <Alert kind="error">{error}</Alert>}
              <Button type="submit" size="xxl" disabled={enviando} className="font-bold">
                <Icon name="enviar" size={22} />
                {enviando ? 'Enviando…' : 'Enviar pedido'}
              </Button>
            </aside>
          </form>
        )}
      </div>
    </main>
  )
}
