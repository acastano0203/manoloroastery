import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { CelularInput } from '../../../components/ui/CelularInput'
import { Field } from '../../../components/ui/Field'
import { Icon, type IconName } from '../../../components/ui/Icon'
import { TextInput } from '../../../components/ui/TextInput'
import { cx } from '../../../lib/cx'
import { cel, fecha, fechaHora, miles, money } from '../../../lib/format'
import { useConfigOpcional } from '../../configuracion/hooks/useConfig'
import type { ClienteDeSiigo } from '../../configuracion/services/siigoService'
import type { EdicionPedido, EstadoPedido, ItemConPrecio, Pedido } from '../types'
import { DETALLE_MAX, ENTREGA_MAX, ENVIO, VARIEDADES_INICIALES, haceCuanto, linkConfirmacion, nombreItem, pagoTxt, precioDeLista, totalPedido, unidadTxt, urgencia, validarEdicion, type ErroresEdicion } from '../utils'
import { DatosCobroCampos } from './DatosCobroCampos'
import { DocumentosPedido } from './DocumentosPedido'
import { ProductosPedido, iconoItem } from './ProductosPedido'

/** Clientes de Siigo con el celular del pedido, o si aún no se sabe. */
export type EnSiigo = ClienteDeSiigo[] | 'cargando' | 'error'

/** Pendiente en ámbar, despachado en verde. */
export function EstadoPedidoChip({ estado }: { estado: EstadoPedido }) {
  const pendiente = estado === 'Pendiente'
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-bold',
      pendiente ? 'bg-amber-100 text-amber-900' : 'bg-oliva/15 text-oliva-oscuro')}>
      {pendiente
        ? <span className="h-2 w-2 rounded-full bg-amber-500 motion-safe:animate-pulse" aria-hidden="true" />
        : <Icon name="check" size={14} />}
      {pendiente ? 'Pendiente' : 'Despachado'}
    </span>
  )
}

/** "Para hoy", "Para el 5 dic." (en rojo si ya pasó). */
export function ParaCuandoChip({ p }: { p: Pedido }) {
  if (!p.paraCuando) return null
  const urge = p.estado === 'Pendiente' ? urgencia(p.paraCuando) : null
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-semibold',
      urge === 'vencido' ? 'bg-red-100 text-red-800' : urge === 'hoy' ? 'bg-amber-100 text-amber-900' : 'bg-marfil-oscuro text-tinta')}>
      <Icon name="calendario" size={14} />
      {urge === 'hoy' ? 'Para hoy' : `Para el ${fecha(p.paraCuando)}`}
    </span>
  )
}

interface DetalleProps {
  p: Pedido
  ahora: number
  siigo: EnSiigo
  ocupado: boolean
  onCerrar: () => void
  onEstado: (e: EstadoPedido) => void
  onEliminar: () => void
  /** Devuelve el error, o null si se guardó. */
  onEditar: (e: EdicionPedido) => Promise<string | null>
}

/** Ventana con todo el pedido: cliente, Siigo, productos con precios y total, notas y acciones. También se edita aquí. */
export function DetallePedido({ p, ahora, siigo, ocupado, onCerrar, onEstado, onEliminar, onEditar }: DetalleProps) {
  const [confirmar, setConfirmar] = useState(false)
  const [editando, setEditando] = useState(false)
  const idTitulo = useId()
  const caja = useRef<HTMLDivElement>(null)
  const pendiente = p.estado === 'Pendiente'

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    caja.current?.focus()
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('keydown', tecla); antes?.focus?.() }
  }, [onCerrar])

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-[rgba(42,31,26,0.45)] backdrop-blur-[2px] motion-safe:animate-fondo sm:items-center sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar() }}>
      <div ref={caja} role="dialog" aria-modal="true" aria-labelledby={idTitulo} tabIndex={-1}
        className="flex max-h-[92vh] w-full max-w-[600px] flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl outline-none motion-safe:animate-subir sm:rounded-2xl">
        <div className={cx('h-1.5 shrink-0', pendiente ? 'bg-amber-400' : 'bg-oliva')} aria-hidden="true" />
        <div className="flex flex-col gap-4 overflow-y-auto p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-oliva/10 text-oliva-oscuro">
              <Icon name={editando ? 'editar' : 'pedido'} size={24} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold tabular-nums text-cafe">{p.codigo}</span>
                <EstadoPedidoChip estado={p.estado} />
                {!editando && <ParaCuandoChip p={p} />}
              </div>
              <h2 id={idTitulo} className="m-0 break-words text-2xl font-bold">{editando ? 'Editar pedido' : p.cliente}</h2>
              {!editando && (
                <>
                  <a href={`https://wa.me/57${p.celular}`} target="_blank" rel="noreferrer"
                    className="inline-flex items-center gap-1.5 self-start text-[15px] font-semibold text-oliva-oscuro hover:underline">
                    <Icon name="whatsapp" size={16} />
                    {cel(p.celular)}
                  </a>
                  <span className="inline-flex flex-wrap items-center gap-1.5 text-sm text-cafe">
                    <Icon name="reloj" size={15} />
                    Llegó {haceCuanto(p.creadoAt, ahora)} · {fechaHora(p.creadoAt)}
                    {!pendiente && p.despachadoAt && <> · Despachado {fechaHora(p.despachadoAt)}</>}
                  </span>
                </>
              )}
            </div>
            <button type="button" onClick={onCerrar} aria-label="Cerrar"
              className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-marfil-oscuro">
              <Icon name="cerrar" size={22} />
            </button>
          </div>

          {editando ? (
            <EditarPedido p={p} ocupado={ocupado} onCancelar={() => setEditando(false)}
              onGuardar={async (e) => {
                const error = await onEditar(e)
                if (!error) setEditando(false)
                return error
              }} />
          ) : (
            <div key="ver" className="flex flex-col gap-4 motion-safe:animate-aparecer">
              <a href={linkConfirmacion(p)} target="_blank" rel="noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#1FA855] px-4 text-[16px] font-bold text-white no-underline shadow-sm transition hover:bg-[#178A45] hover:shadow-md motion-safe:active:scale-[0.98]">
                <Icon name="whatsapp" size={20} />
                {pendiente ? 'Confirmar por WhatsApp' : 'Avisar despacho por WhatsApp'}
              </a>
              {!pendiente && (
                <p className="-mt-2 m-0 text-center text-[13px] text-cafe-suave">
                  Adjunta en el chat la factura y la remisión antes de enviar.
                </p>
              )}

              <ClienteSiigo siigo={siigo} />

              <Bloque icono="ubicacion" titulo="Entrega">
                {p.entrega
                  ? <p className="m-0 break-words text-[16px]">{p.entrega}</p>
                  : <p className="m-0 text-[15px] text-cafe-suave">A la dirección que ya tenemos del cliente.</p>}
              </Bloque>

              {p.items.length ? <Productos items={p.items} envio={p.envio} /> : (
                <Bloque icono="nota" titulo="Pedido">
                  <p className="m-0 whitespace-pre-wrap break-words text-[16px]">{p.detalle}</p>
                </Bloque>
              )}
              {p.items.length > 0 && p.notas && (
                <Bloque icono="nota" titulo="Notas">
                  <p className="m-0 whitespace-pre-wrap break-words text-[15px]">{p.notas}</p>
                </Bloque>
              )}

              <Bloque icono="dinero" titulo="Pago y factura">
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[15px]">
                  <dt className="text-cafe-suave">Pago</dt>
                  <dd className="font-semibold">{pagoTxt(p.pago)}</dd>
                  <dt className="text-cafe-suave">Factura</dt>
                  <dd className="font-semibold">{p.factura}</dd>
                  {p.factura === 'Electrónica' && (
                    <>
                      <dt className="text-cafe-suave">A nombre de</dt>
                      <dd className="break-words">{p.razonSocial} · {p.docTipo} {p.docNum}</dd>
                    </>
                  )}
                  <dt className="text-cafe-suave">Correo</dt>
                  <dd className="break-all">{p.correo || 'No lo dijo'}</dd>
                </dl>
              </Bloque>
              <DocumentosPedido p={p} />

              <div className="flex flex-wrap justify-end gap-2 border-t border-crema pt-4">
                {confirmar ? (
                  <>
                    <span className="self-center text-[15px] text-cafe">
                      ¿Eliminar este pedido?{!pendiente && ' Si entró a la caja menor, también se borra ese ingreso.'}
                    </span>
                    <Button variant="outline" size="sm" onClick={() => setConfirmar(false)}>No</Button>
                    <Button variant="danger" size="sm" disabled={ocupado} onClick={onEliminar}>Sí, eliminar</Button>
                  </>
                ) : (
                  <>
                    <Button variant="dangerOutline" size="sm" disabled={ocupado} onClick={() => setConfirmar(true)}>
                      <Icon name="eliminar" size={18} />
                      Eliminar
                    </Button>
                    <Button variant="outline" size="sm" disabled={ocupado} onClick={() => setEditando(true)}>
                      <Icon name="editar" size={18} />
                      Editar
                    </Button>
                    {pendiente ? (
                      <Button size="sm" disabled={ocupado} onClick={() => onEstado('Despachado')} className="font-bold">
                        <Icon name="check" size={18} />
                        {ocupado ? 'Guardando…' : 'Marcar despachado'}
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" disabled={ocupado} onClick={() => onEstado('Pendiente')}>
                        <Icon name="atras" size={18} />
                        Volver a pendiente
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** Título con ícono y contenido. */
function Bloque({ icono, titulo, children }: { icono: IconName; titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 rounded-xl bg-marfil-oscuro px-3.5 py-3">
      <h3 className="m-0 inline-flex items-center gap-1.5 text-[15px] font-bold text-cafe">
        <Icon name={icono} size={17} />
        {titulo}
      </h3>
      {children}
    </section>
  )
}

/** A qué cliente de Siigo corresponde el celular del pedido. */
function ClienteSiigo({ siigo }: { siigo: EnSiigo }) {
  if (siigo === 'cargando') {
    return <p className="m-0 inline-flex items-center gap-1.5 text-sm text-cafe-suave"><Icon name="buscar" size={15} />Buscando el cliente en Siigo…</p>
  }
  if (siigo === 'error') return <p className="m-0 text-sm text-cafe-suave">No se pudo revisar Siigo.</p>
  if (!siigo.length) {
    return (
      <p className="m-0 inline-flex items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
        <Icon name="aviso" size={17} />
        No hay un cliente en Siigo con este celular.
      </p>
    )
  }
  return (
    <div className="flex items-start gap-2.5 rounded-xl bg-oliva/10 px-3.5 py-2.5 text-sm">
      <Icon name="usuario" size={18} className="mt-0.5 text-oliva-oscuro" />
      <div className="flex flex-col gap-0.5">
        <span className="font-semibold text-oliva-oscuro">{siigo.length > 1 ? 'En Siigo (varios con este celular)' : 'En Siigo'}</span>
        {siigo.map((c) => <span key={c.identificacion}>{c.nombre} · {c.tipoDoc} {c.numDoc}</span>)}
      </div>
    </div>
  )
}

/** Lista de productos con precio, el envío y el total. */
function Productos({ items, envio }: { items: ItemConPrecio[]; envio: number }) {
  const { total, sinPrecio } = totalPedido(items, envio)
  return (
    <section aria-label="Productos" className="flex flex-col gap-2">
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {items.map((i, n) => (
          <li key={n} style={{ animationDelay: `${n * 40}ms` }}
            className="flex items-center gap-3 rounded-xl border border-crema px-3 py-2.5 motion-safe:animate-aparecer">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-oliva/10 text-oliva-oscuro">
              <Icon name={iconoItem(i.tipo)} size={20} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold leading-tight">{nombreItem(i)}</span>
              <span className="text-[14px] text-cafe tabular-nums">
                {i.cantidad} {unidadTxt(i.tipo, i.cantidad)} × {i.precio == null ? 'sin precio' : money(i.precio)}
              </span>
            </span>
            <span className="whitespace-nowrap text-right font-bold tabular-nums">{i.precio == null ? '—' : money(i.precio * i.cantidad)}</span>
          </li>
        ))}
        {envio > 0 && (
          <li className="flex items-center gap-3 rounded-xl border border-crema px-3 py-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-oliva/10 text-oliva-oscuro">
              <Icon name="enviar" size={20} />
            </span>
            <span className="flex-1 font-semibold">Envío</span>
            <span className="whitespace-nowrap text-right font-bold tabular-nums">{money(envio)}</span>
          </li>
        )}
      </ul>
      <div className="flex items-center justify-between rounded-xl bg-oliva px-4 py-3 text-white">
        <span className="inline-flex items-center gap-2 text-[16px] font-bold"><Icon name="dinero" size={20} />Total</span>
        <span className="text-xl font-bold tabular-nums">{money(total)}</span>
      </div>
      {sinPrecio > 0 && (
        <p className="m-0 inline-flex items-center gap-1.5 text-[13px] text-amber-800">
          <Icon name="aviso" size={15} />
          {sinPrecio === 1 ? '1 producto no tiene precio' : `${sinPrecio} productos no tienen precio`}: no suma al total. Ponlo con «Editar».
        </p>
      )}
    </section>
  )
}

interface EditarProps {
  p: Pedido
  ocupado: boolean
  onCancelar: () => void
  onGuardar: (e: EdicionPedido) => Promise<string | null>
}

/** Formulario para corregir el pedido. Las líneas nuevas toman el precio de la lista de Configuración. */
function EditarPedido({ p, ocupado, onCancelar, onGuardar }: EditarProps) {
  const config = useConfigOpcional()?.config
  const lista = config?.preciosPedido
  const variedades = config?.variedadesPedido ?? VARIEDADES_INICIALES
  const id = useId()
  const [f, setF] = useState<EdicionPedido>({ cliente: p.cliente, celular: p.celular, paraCuando: p.paraCuando ?? '', items: p.items, notas: p.notas, entrega: p.entrega, envio: p.envio,
    correo: p.correo, pago: p.pago, factura: p.factura, docTipo: p.docTipo, docNum: p.docNum, razonSocial: p.razonSocial })
  const [errores, setErrores] = useState<ErroresEdicion>({})
  const [error, setError] = useState<string | null>(null)
  // El centro de tostión decide si cobra el envío; el valor se puede ajustar.
  const [cobraEnvio, setCobraEnvio] = useState(p.envio > 0)
  const envio = cobraEnvio ? f.envio : 0
  const { total } = totalPedido(f.items, envio)

  const cambiar = (c: Partial<EdicionPedido>) => {
    setF((x) => ({ ...x, ...c }))
    setErrores((e) => {
      const n = { ...e }
      for (const k of Object.keys(c)) delete n[(k === 'items' ? 'notas' : k) as keyof ErroresEdicion]
      return n
    })
    setError(null)
  }

  async function guardar(ev: FormEvent) {
    ev.preventDefault()
    const e = validarEdicion(f)
    setErrores(e)
    if (Object.keys(e).length) return
    setError(await onGuardar({ ...f, envio }))
  }

  return (
    <form noValidate onSubmit={guardar} className="flex flex-col gap-4 motion-safe:animate-aparecer">
      <Field label="Cliente" htmlFor={`${id}-cliente`} error={errores.cliente}>
        <TextInput id={`${id}-cliente`} maxLength={80} value={f.cliente} error={errores.cliente} onChange={(e) => cambiar({ cliente: e.target.value })} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Celular" htmlFor={`${id}-celular`} error={errores.celular}>
          <CelularInput id={`${id}-celular`} value={f.celular} error={errores.celular} onChange={(v) => cambiar({ celular: v })} />
        </Field>
        <Field label="Para cuándo (opcional)" htmlFor={`${id}-fecha`}>
          <TextInput id={`${id}-fecha`} type="date" value={f.paraCuando} onChange={(e) => cambiar({ paraCuando: e.target.value })} />
        </Field>
      </div>

      <Field label="Sitio de entrega (opcional)" htmlFor={`${id}-entrega`}>
        <TextInput id={`${id}-entrega`} maxLength={ENTREGA_MAX} value={f.entrega} placeholder="Dirección, barrio o sitio"
          onChange={(e) => cambiar({ entrega: e.target.value })} />
      </Field>

      <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 rounded-xl border border-crema px-3.5 py-2">
        <label className="inline-flex cursor-pointer items-center gap-2.5 text-[16px] font-semibold">
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-oliva" checked={cobraEnvio}
            onChange={(e) => {
              setCobraEnvio(e.target.checked)
              if (e.target.checked && !f.envio) cambiar({ envio: ENVIO })
            }} />
          Cobrar envío
        </label>
        {cobraEnvio ? (
          <span className="relative flex items-center">
            <span className="pointer-events-none absolute left-2.5 text-cafe-suave" aria-hidden="true">$</span>
            <input inputMode="numeric" aria-label="Valor del envío" value={f.envio ? miles(f.envio) : ''}
              onChange={(e) => cambiar({ envio: Number(e.target.value.replace(/\D/g, '').slice(0, 7)) || 0 })}
              className="h-10 w-32 rounded-lg border border-arena-oscura bg-white pl-6 pr-2 text-right tabular-nums focus:border-oliva" />
          </span>
        ) : <span className="text-[15px] text-cafe-suave">Sin cobro de envío</span>}
      </div>

      <ProductosPedido variedades={variedades} items={f.items} cambiar={(items) => cambiar({ items })} titulo="Productos del pedido" pregunta="Agregar un producto"
        crear={(i) => ({ ...i, precio: precioDeLista(lista, i) })}
        extra={(i, cambiarItem) => <PrecioLinea item={i} cambiar={(precio) => cambiarItem({ precio })} />} />

      <Field label="Notas" htmlFor={`${id}-notas`} error={errores.notas}>
        <textarea id={`${id}-notas`} rows={3} maxLength={DETALLE_MAX} value={f.notas}
          aria-invalid={errores.notas ? true : undefined} aria-describedby={errores.notas ? `${id}-notas-error` : undefined}
          onChange={(e) => cambiar({ notas: e.target.value })}
          className={cx('rounded-[10px] bg-white px-4 py-3 text-lg',
            errores.notas ? 'border-2 border-peligro' : 'border border-arena-oscura focus:border-oliva')} />
      </Field>

      <DatosCobroCampos id={id} valor={f} errores={errores} cambiar={cambiar} />

      <div className="flex items-center justify-between rounded-xl bg-marfil-oscuro px-4 py-3">
        <span className="inline-flex items-center gap-2 font-bold"><Icon name="dinero" size={20} />Nuevo total</span>
        <span className="text-xl font-bold tabular-nums">{money(total)}</span>
      </div>

      {error && <Alert kind="error">{error}</Alert>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-crema pt-4">
        <Button variant="outline" size="sm" onClick={onCancelar} disabled={ocupado}>Cancelar</Button>
        <Button type="submit" size="sm" disabled={ocupado} className="font-bold">
          <Icon name="check" size={18} />
          {ocupado ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </div>
    </form>
  )
}

/** Precio por unidad de la línea (con puntos de miles). Vacío = sin precio. */
function PrecioLinea({ item, cambiar }: { item: ItemConPrecio; cambiar: (precio: number | null) => void }) {
  return (
    <span className="relative flex items-center">
      <span className="pointer-events-none absolute left-2.5 text-cafe-suave" aria-hidden="true">$</span>
      <input inputMode="numeric" placeholder="Precio" aria-label={`Precio de ${nombreItem(item)}`} value={item.precio ? miles(item.precio) : ''}
        onChange={(e) => cambiar(Number(e.target.value.replace(/\D/g, '').slice(0, 9)) || null)}
        className="h-10 w-32 rounded-lg border border-arena-oscura bg-white pl-6 pr-2 text-right tabular-nums focus:border-oliva" />
    </span>
  )
}
