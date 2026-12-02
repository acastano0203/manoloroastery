import { cx } from '../../../lib/cx'
import { money, usd } from '../../../lib/format'
import type { DesgloseIva } from '../../../../supabase/functions/_shared/siigoVenta'

interface Props {
  iva: DesgloseIva | null
  /** Total en dólares (solo si el lote es en USD). */
  totalUsd?: number | null
  /** Pesos por dólar. */
  tasa?: number | null
  /** En una línea, para la barra fija del formulario. */
  compacto?: boolean
  className?: string
}

/**
 * Subtotal (sin IVA), IVA por tarifa y total, y el total en dólares si el lote es en USD.
 * Los precios traen el IVA incluido: el total no cambia, solo se parte.
 */
export function IvaDesglose({ iva, totalUsd, tasa, compacto, className }: Props) {
  const dolares = totalUsd !== null && totalUsd !== undefined && (
    <span>{usd(totalUsd)}{tasa ? ` · tasa ${money(tasa)}` : ''}</span>
  )
  if (compacto) {
    if (!iva?.tarifas.length && !dolares) return null
    return (
      <div className={cx('flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-pizarra-suave tabular-nums', className)}>
        {iva && iva.tarifas.length > 0 && <span>Subtotal {money(iva.subtotal)}</span>}
        {iva?.tarifas.map((t) => <span key={t.tarifa}>IVA {t.tarifa} % {money(t.iva)}</span>)}
        {dolares}
      </div>
    )
  }

  if (!iva?.tarifas.length && !dolares) return null
  return (
    <dl className={cx('m-0 flex flex-col gap-1 text-[15px] tabular-nums', className)}>
      {iva && iva.tarifas.length > 0 && (
        <>
          <div className="flex justify-between gap-3">
            <dt className="text-pizarra-suave">Subtotal (sin IVA)</dt>
            <dd className="m-0 font-semibold">{money(iva.subtotal)}</dd>
          </div>
          {iva.tarifas.map((t) => (
            <div key={t.tarifa} className="flex justify-between gap-3">
              <dt className="text-pizarra-suave">IVA {t.tarifa} % <span className="text-[13px]">sobre {money(t.base)}</span></dt>
              <dd className="m-0 font-semibold">{money(t.iva)}</dd>
            </div>
          ))}
        </>
      )}
      {dolares && (
        <div className="flex justify-between gap-3">
          <dt className="text-pizarra-suave">Total en dólares</dt>
          <dd className="m-0 font-semibold">{dolares}</dd>
        </div>
      )}
    </dl>
  )
}
