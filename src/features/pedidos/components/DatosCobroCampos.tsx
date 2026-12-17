import { Field } from '../../../components/ui/Field'
import { FieldError } from '../../../components/ui/FieldError'
import { Icon } from '../../../components/ui/Icon'
import { TextInput } from '../../../components/ui/TextInput'
import { cx } from '../../../lib/cx'
import type { DatosCobro, TipoFactura } from '../types'
import { PAGOS_PEDIDO, type ErroresCobro } from '../utils'

interface Props {
  /** Prefijo de los ids. */
  id: string
  valor: DatosCobro
  errores: ErroresCobro
  cambiar: (c: Partial<DatosCobro>) => void
}

const FACTURAS: readonly { valor: TipoFactura; titulo: string; detalle: string }[] = [
  { valor: 'Normal', titulo: 'Factura normal', detalle: 'Cuenta de cobro en PDF, sin más datos.' },
  { valor: 'Electrónica', titulo: 'Factura electrónica', detalle: 'A nombre de una persona o empresa, con CC o NIT.' },
]

/** Forma de pago, tipo de factura y correo. Lo usan el link público y la edición del pedido. */
export function DatosCobroCampos({ id, valor: v, errores, cambiar }: Props) {
  const elegirFactura = (factura: TipoFactura) =>
    cambiar(factura === 'Electrónica' ? { factura, docTipo: v.docTipo || 'CC' } : { factura, docTipo: '', docNum: '', razonSocial: '' })

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="m-0 min-w-0 border-0 p-0" aria-describedby={errores.pago ? `${id}-pago-error` : undefined}>
        <legend className="mb-2 p-0 text-[15px] font-semibold">Forma de pago</legend>
        <div className="grid grid-cols-1 gap-2">
          {PAGOS_PEDIDO.map((p) => (
            <Opcion key={p.valor} name={`${id}-pago`} titulo={p.titulo} detalle={p.detalle} elegida={v.pago === p.valor} onElegir={() => cambiar({ pago: p.valor })} />
          ))}
        </div>
        {errores.pago && <div className="mt-2"><FieldError id={`${id}-pago-error`}>{errores.pago}</FieldError></div>}
      </fieldset>

      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-2 p-0 text-[15px] font-semibold">Tipo de factura</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {FACTURAS.map((f) => (
            <Opcion key={f.valor} name={`${id}-factura`} titulo={f.titulo} detalle={f.detalle} elegida={v.factura === f.valor} onElegir={() => elegirFactura(f.valor)} />
          ))}
        </div>
      </fieldset>

      {v.factura === 'Electrónica' && (
        <div className="grid grid-cols-1 gap-4 rounded-xl bg-rocio-claro p-4 motion-safe:animate-aparecer sm:grid-cols-[110px_1fr]">
          <Field label="Documento" htmlFor={`${id}-doc-tipo`} error={errores.docTipo}>
            <select id={`${id}-doc-tipo`} value={v.docTipo} onChange={(e) => cambiar({ docTipo: e.target.value as DatosCobro['docTipo'] })}
              className="h-14 w-full rounded-[10px] border border-verde-salvia bg-white px-3 text-lg font-semibold">
              <option value="CC">CC</option>
              <option value="NIT">NIT</option>
            </select>
          </Field>
          <Field label="Número de documento" htmlFor={`${id}-doc-num`} error={errores.docNum}>
            <TextInput id={`${id}-doc-num`} inputMode="text" autoComplete="off" maxLength={18} value={v.docNum} error={errores.docNum}
              onChange={(e) => cambiar({ docNum: e.target.value.replace(/[^\d.\- ]/g, '') })} />
          </Field>
          <Field label="Nombre o razón social" htmlFor={`${id}-razon`} error={errores.razonSocial} className="sm:col-span-2">
            <TextInput id={`${id}-razon`} autoComplete="organization" maxLength={120} value={v.razonSocial} error={errores.razonSocial}
              onChange={(e) => cambiar({ razonSocial: e.target.value })} />
          </Field>
        </div>
      )}

      <Field label={v.factura === 'Electrónica' ? 'Correo' : 'Correo (opcional)'} htmlFor={`${id}-correo`} error={errores.correo} hint={v.factura === 'Electrónica' ? 'Para enviarte la factura electrónica.' : undefined}>
        <TextInput id={`${id}-correo`} type="email" autoComplete="email" maxLength={120} value={v.correo} error={errores.correo}
          placeholder="nombre@correo.com" onChange={(e) => cambiar({ correo: e.target.value })} />
      </Field>
    </div>
  )
}

/** Radio con forma de tarjeta: título y una línea de explicación. */
function Opcion({ name, titulo, detalle, elegida, onElegir }: { name: string; titulo: string; detalle: string; elegida: boolean; onElegir: () => void }) {
  return (
    <label className={cx('relative flex cursor-pointer items-start gap-3 rounded-xl border-2 px-3.5 py-3 transition-colors focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-esmeralda',
      elegida ? 'border-esmeralda bg-esmeralda/10' : 'border-linea-oscuro bg-white hover:bg-rocio-claro')}>
      <input type="radio" name={name} checked={elegida} onChange={onElegir} aria-label={titulo} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      <span aria-hidden="true" className={cx('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
        elegida ? 'border-esmeralda bg-esmeralda text-white' : 'border-verde-salvia bg-white')}>
        {elegida && <Icon name="check" size={13} />}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-bold leading-tight">{titulo}</span>
        <span className="text-[14px] text-pizarra-suave">{detalle}</span>
      </span>
    </label>
  )
}
