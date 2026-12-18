import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { CelularInput } from '../../../components/ui/CelularInput'
import { Field } from '../../../components/ui/Field'
import { Icon } from '../../../components/ui/Icon'
import { FieldError } from '../../../components/ui/FieldError'
import { TextInput } from '../../../components/ui/TextInput'
import { cx } from '../../../lib/cx'
import { mensajeError } from '../../../lib/errores'
import { hoyISO, money } from '../../../lib/format'
import { crearPedido, listarCatalogo, obtenerOpcionesPedido } from '../services/pedidosService'
import type { ItemPedido, NuevoPedido, ProductoCatalogo } from '../types'
import {
  COBRO_VACIO, DETALLE_MAX, ENTREGA_MAX, ENVIO, VARIEDADES_INICIALES, mismoItem, precioVitrina, totalPedido, validarPedido, type ErroresPedido,
} from '../utils'
import { Carrito } from './Carrito'
import { CarruselSabores } from './CarruselSabores'
import { DatosCobroCampos } from './DatosCobroCampos'
import { ProductosPedido } from './ProductosPedido'
import { Vitrina } from './Vitrina'

/** Formulario vacío: cada pedido empieza de cero (no se recuerda nada del anterior). */
const vacio = (): NuevoPedido => ({ ...COBRO_VACIO, cliente: '', celular: '', entrega: '', items: [], detalle: '', paraCuando: hoyISO() })

// Antes se guardaban nombre, celular y entrega en el navegador: se borra lo que haya quedado.
const GUARDADO_ANTES = 'manolo-pedido-cliente'

const MAX_LINEAS = 30

/** Vitrina pública: el cliente elige sus cafés y deja su pedido, sin cuenta. */
export function PedidoPublico() {
  const [form, setForm] = useState<NuevoPedido>(vacio)
  const [errores, setErrores] = useState<ErroresPedido>({})
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState<string | null>(null)
  const [otros, setOtros] = useState(false)
  const cierre = useRef<HTMLFormElement>(null)
  const [enCierre, setEnCierre] = useState(false)

  const vitrina = useRef<HTMLElement>(null)
  // Arriba del todo la barra es transparente, sobre el color del carrusel.
  const [bajo, setBajo] = useState(false)

  const [catalogo, setCatalogo] = useState<ProductoCatalogo[] | null>(null)
  const [errorCatalogo, setErrorCatalogo] = useState(false)
  // Variedades de Configuración (mientras llegan, o si falla, las de siempre).
  const [variedades, setVariedades] = useState<readonly string[]>(VARIEDADES_INICIALES)

  useEffect(() => {
    try { localStorage.removeItem(GUARDADO_ANTES) } catch { /* sin acceso al almacenamiento */ }
    let vivo = true
    listarCatalogo().then((c) => { if (vivo) setCatalogo(c) }).catch(() => { if (vivo) setErrorCatalogo(true) })
    obtenerOpcionesPedido().then((o) => { if (vivo) setVariedades(o.variedades) }).catch(() => {})
    return () => { vivo = false }
  }, [])

  useEffect(() => {
    const ver = () => setBajo(window.scrollY > 24)
    ver()
    window.addEventListener('scroll', ver, { passive: true })
    return () => window.removeEventListener('scroll', ver)
  }, [])

  // La barra de abajo (celular) se esconde cuando ya se está en la parte de finalizar.
  useEffect(() => {
    if (!cierre.current || typeof IntersectionObserver === 'undefined') return
    const o = new IntersectionObserver(([e]) => setEnCierre(e.isIntersecting), { rootMargin: '0px 0px -25% 0px' })
    o.observe(cierre.current)
    return () => o.disconnect()
  }, [enviado])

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

  function agregar(nuevo: ItemPedido) {
    const ya = form.items.find((i) => mismoItem(i, nuevo))
    if (!ya && form.items.length >= MAX_LINEAS) return setError(`Máximo ${MAX_LINEAS} productos distintos por pedido.`)
    cambiar({ items: ya ? form.items.map((i) => (i === ya ? { ...i, cantidad: Math.min(999, i.cantidad + nuevo.cantidad) } : i)) : [...form.items, nuevo] })
  }

  async function enviar(ev: FormEvent) {
    ev.preventDefault()
    const e = validarPedido(form)
    setErrores(e)
    if (Object.keys(e).length) {
      // Lleva al primer dato que falta.
      setTimeout(() => {
        const campo = cierre.current?.querySelector<HTMLElement>('[aria-invalid="true"], [id$="-error"]')
        campo?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
        if (campo instanceof HTMLInputElement) campo.focus({ preventScroll: true })
      })
      return
    }
    setEnviando(true)
    try {
      setEnviado(await crearPedido(form))
      setForm(vacio())
      setErrores({})
      window.scrollTo({ top: 0 })
    } catch (err) {
      setError(mensajeError(err))
    } finally {
      setEnviando(false)
    }
  }

  const nuevo = () => { setEnviado(null); setForm(vacio()); setErrores({}); setError(null); window.scrollTo({ top: 0 }) }
  const irAlCierre = () => cierre.current?.scrollIntoView?.({ behavior: 'smooth' })

  const unidades = form.items.reduce((s, i) => s + i.cantidad, 0)
  const envio = form.entrega.trim() ? ENVIO : 0
  const { total: productos } = totalPedido(form.items.map((i) => ({ ...i, precio: precioVitrina(catalogo ?? [], i) })))
  const total = productos ? productos + envio : 0
  const ancho = 'mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8'
  const tarjeta = 'rounded-[18px] border border-crema bg-white p-4 shadow-sm sm:p-6'

  return (
    <div className="tienda min-h-screen bg-marfil text-tinta">
      <header className={cx('sticky top-0 z-20 border-b transition-colors duration-300', bajo || enviado ? 'border-crema bg-marfil/95 text-granate backdrop-blur-md' : 'border-transparent text-white')}>
        <div className={`${ancho} flex h-[75px] items-center justify-between gap-3`}>
          <span className="flex items-center gap-2.5">
            <img src="/logo.png" alt="" width={56} height={56} className="h-12 w-12 rounded-full shadow-sm sm:h-14 sm:w-14" />
            <span className="whitespace-nowrap pt-1 font-marca text-[26px] font-bold leading-none sm:text-[38px]">Don Manolo</span>
          </span>
          {!enviado && (
            <Button variant="secondary" size="sm" className="rounded-full! border-transparent! whitespace-nowrap shadow-sm" onClick={irAlCierre} aria-label={`Ver mi pedido, ${unidades} en total`}>
              <Icon name="bolsa" size={20} />
              Mi pedido
              <span aria-live="polite" className="flex h-6 min-w-6 items-center justify-center rounded-full bg-oliva px-1.5 text-[13px] font-bold tabular-nums text-white">{unidades}</span>
            </Button>
          )}
        </div>
      </header>

      {enviado ? (
        <main className={`${ancho} py-10 sm:py-16`}>
          <section className={`${tarjeta} mx-auto flex w-full max-w-[560px] flex-col items-center gap-4 text-center motion-safe:animate-aparecer`}>
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-oliva/15 text-oliva-oscuro">
              <Icon name="check" size={34} />
            </span>
            <h1 className="m-0 text-2xl font-bold text-oliva-oscuro">¡Recibimos tu pedido!</h1>
            <p className="m-0 text-[17px]">
              Tu número de pedido es <strong className="tabular-nums">{enviado}</strong>. Te escribimos al WhatsApp para confirmarlo y coordinar el pago.
            </p>
            <Button variant="secondary" size="lg" onClick={nuevo}>Hacer otro pedido</Button>
          </section>
        </main>
      ) : (
        <main>
          <CarruselSabores catalogo={catalogo} onAgregar={agregar} onVerTodos={() => vitrina.current?.scrollIntoView?.({ behavior: 'smooth' })} />

          <section ref={vitrina} aria-labelledby="ped-vitrina" className={`${ancho} scroll-mt-[76px] flex flex-col gap-5 pb-8 pt-10 sm:pt-14`}>
            <h2 id="ped-vitrina" className="m-0 text-[26px] font-bold sm:text-[30px]">Nuestros cafés</h2>
            <Vitrina catalogo={catalogo} error={errorCatalogo} items={form.items} onAgregar={agregar} />

            <div className={`${tarjeta} mt-2 flex flex-col gap-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 basis-64">
                  <h3 className="m-0 text-[19px] font-bold">Café en almendra, bolsas y otros tamaños</h3>
                  <p className="m-0 mt-1 text-[15px] text-cafe">Para tostadores, tiendas y pedidos grandes. Te cotizamos por WhatsApp.</p>
                </div>
                <Button variant="outline" aria-expanded={otros} onClick={() => setOtros((v) => !v)}>
                  {otros ? 'Ocultar opciones' : 'Ver opciones'}
                  <Icon name={otros ? 'menos' : 'abajo'} size={18} />
                </Button>
              </div>
              {otros && (
                <div className="motion-safe:animate-aparecer">
                  <ProductosPedido variedades={variedades} items={form.items} cambiar={(items) => cambiar({ items })} conLista={false} inicial="Café en almendra" />
                </div>
              )}
            </div>
          </section>

          <form ref={cierre} noValidate onSubmit={enviar} className="scroll-mt-[76px] border-t border-crema bg-panel">
            <div className={`${ancho} flex flex-col gap-5 pb-28 pt-8 sm:pt-10 lg:pb-14`}>
              <h2 className="m-0 text-[26px] font-bold sm:text-[30px]">Finaliza tu pedido</h2>
              <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
                {/* En celular primero se ve lo que lleva; en pantallas grandes queda fijo a la derecha. */}
                <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[88px] lg:order-2">
                  <section aria-labelledby="ped-carrito" className={`${tarjeta} flex flex-col gap-4`}>
                    <h3 id="ped-carrito" className="m-0 text-[19px] font-bold">Tu pedido</h3>
                    <Carrito items={form.items} catalogo={catalogo ?? []} envio={envio} cambiar={(items) => cambiar({ items })} />
                    {errores.items && <FieldError id="ped-items-error">{errores.items}</FieldError>}
                  </section>
                </aside>

                <div className="flex min-w-0 flex-col gap-4 sm:gap-6 lg:order-1">
                  <section aria-labelledby="ped-datos" className={`${tarjeta} flex flex-col gap-4`}>
                    <h3 id="ped-datos" className="m-0 text-[19px] font-bold">Tus datos y la entrega</h3>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <Field label="Tu nombre" htmlFor="ped-nombre" error={errores.cliente}>
                        <TextInput id="ped-nombre" autoComplete="name" maxLength={80} value={form.cliente} error={errores.cliente}
                          onChange={(e) => cambiar({ cliente: e.target.value })} />
                      </Field>
                      <Field label="Tu celular (WhatsApp)" htmlFor="ped-celular" error={errores.celular}>
                        <CelularInput id="ped-celular" value={form.celular} error={errores.celular} onChange={(v) => cambiar({ celular: v })} />
                      </Field>
                      <Field label="¿Dónde lo entregamos? (opcional)" htmlFor="ped-entrega" hint={`El envío cuesta ${money(ENVIO)}. Si lo recoges, déjalo vacío.`}>
                        <TextInput id="ped-entrega" autoComplete="street-address" maxLength={ENTREGA_MAX} value={form.entrega}
                          placeholder="Dirección, barrio o sitio" onChange={(e) => cambiar({ entrega: e.target.value })} />
                      </Field>
                      <Field label="¿Para cuándo lo necesitas? (opcional)" htmlFor="ped-fecha" error={errores.paraCuando}>
                        <TextInput id="ped-fecha" type="date" min={hoyISO()} value={form.paraCuando} error={errores.paraCuando}
                          onChange={(e) => cambiar({ paraCuando: e.target.value })} />
                      </Field>
                    </div>
                    <Field label="¿Algo más? (opcional)" htmlFor="ped-detalle">
                      <textarea id="ped-detalle" rows={2} maxLength={DETALLE_MAX} value={form.detalle}
                        placeholder="Ej.: molido para prensa francesa"
                        onChange={(e) => cambiar({ detalle: e.target.value })}
                        className="rounded-[10px] border border-arena-oscura bg-white px-4 py-3 text-lg focus:border-oliva" />
                    </Field>
                  </section>

                  <section aria-labelledby="ped-pago" className={`${tarjeta} flex flex-col gap-4`}>
                    <h3 id="ped-pago" className="m-0 text-[19px] font-bold">Pago y factura</h3>
                    <DatosCobroCampos id="ped" valor={form} errores={errores} cambiar={cambiar} />
                  </section>

                  {error && <Alert kind="error">{error}</Alert>}
                  <Button type="submit" size="xxl" disabled={enviando} className="font-bold">
                    <Icon name="enviar" size={22} />
                    {enviando ? 'Enviando…' : 'Enviar pedido'}
                  </Button>
                </div>
              </div>
            </div>
          </form>

          {/* Celular y tablet: siempre a mano lo que lleva. */}
          {unidades > 0 && !enCierre && (
            <div className="fixed inset-x-0 bottom-0 z-20 border-t border-crema bg-white p-3 shadow-[0_-6px_20px_rgba(42,31,26,0.12)] motion-safe:animate-subir lg:hidden">
              <Button size="xl" onClick={irAlCierre} className="w-full font-bold">
                <span className="flex w-full items-center justify-between gap-3">
                  <span>Finalizar pedido ({unidades})</span>
                  <span className="tabular-nums">{total ? money(total) : 'Por cotizar'}</span>
                </span>
              </Button>
            </div>
          )}
        </main>
      )}

      <footer className="border-t border-crema bg-white">
        <div className={`${ancho} flex flex-col gap-1 py-6 text-[14px] text-cafe-suave`}>
          <span className="font-bold text-tinta">Café Don Manolo</span>
          <span>Vda. El Estanquillo, Pereira, Risaralda · Tel. +57 6 3321831</span>
        </div>
      </footer>
    </div>
  )
}
