import { Button } from '../../../../components/ui/Button'
import type { RegistroFormApi } from '../../hooks/useRegistroForm'
import { IvaDesglose } from '../IvaDesglose'

/** Barra fija abajo (celular y tableta) con el total a cobrar y el botón de guardar. En escritorio está ResumenLateral. */
export function ResumenCobroBar({ f }: { f: RegistroFormApi }) {
  const { cobro: c, formMsg, guardando, guardar, guardarTxt } = f
  const botones = (
    <Button size="xl" onClick={() => void guardar()} disabled={guardando} className="flex-1 font-bold">
      {guardando ? 'Guardando…' : guardarTxt}
    </Button>
  )
  const mensaje = formMsg && (
    <div role="status" className="rounded-lg bg-red-100 px-3 py-1.5 text-center text-[15px] font-semibold text-red-800">{formMsg}</div>
  )

  // Antes de tostar no hay cobro: se estima con el peso en almendra, que se anota al tostar.
  if (!f.conCobro) {
    return (
      <div className="sticky bottom-0 z-10 border-t border-verde-salvia bg-white shadow-[0_-6px_20px_rgba(18,38,32,0.06)] lg:hidden">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-2.5 px-4 pb-4 pt-3 md:flex-row md:items-center md:gap-6 md:px-6">
          <p className="m-0 flex-1 text-sm text-pizarra-suave">El cobro se estima al tostar y queda con el peso tostado al empacar.</p>
          <div className="flex flex-col gap-2 md:min-w-[300px]">
            <div className="flex gap-2">{botones}</div>
            {mensaje}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="sticky bottom-0 z-10 border-t border-verde-salvia bg-white shadow-[0_-6px_20px_rgba(18,38,32,0.06)] lg:hidden">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-2.5 px-4 pb-4 pt-3 md:px-6">
        <div className="flex items-end justify-between gap-3">
          <div className="flex flex-col">
            <span className="text-[13px] font-semibold text-pizarra-suave">Total a cobrar</span>
            <span className="text-[30px] font-bold leading-[1.1] text-esmeralda-oscuro tabular-nums">{c?.totalTxt ?? '—'}</span>
          </div>
          <div className="text-right text-sm text-pizarra tabular-nums">
            <div>{c?.librasTxt} · {c?.tostionTxt}</div>
            <div>Bolsas y drips {c?.bolsasTxt}</div>
          </div>
        </div>
        <div className="text-[13px] text-pizarra-suave">{c?.fTotal}</div>
        <IvaDesglose iva={f.iva} totalUsd={f.totalUsd} compacto />
        {mensaje}
        <div className="flex gap-2">{botones}</div>
      </div>
    </div>
  )
}
