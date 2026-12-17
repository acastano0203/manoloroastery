import { Button } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { cel } from '../../../lib/format'
import { pdfCuentaCobro, pdfRemisionPedido, puedeCobrar, type PedidoDoc } from '../../../../supabase/functions/_shared/pedidoDocs'
import type { Pedido } from '../types'

const aDoc = (p: Pedido): PedidoDoc => ({ ...p, celular: cel(p.celular), fecha: p.despachadoAt ?? new Date().toISOString() })

function descargar(pdf: Uint8Array<ArrayBuffer>, nombre: string) {
  const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Remisión y cuenta de cobro del pedido: se descargan en PDF. */
export function DocumentosPedido({ p }: { p: Pedido }) {
  const cobrable = puedeCobrar(p.items)

  return (
    <section aria-label="Documentos" className="flex flex-col gap-2.5 rounded-xl border border-linea px-3.5 py-3">
      <h3 className="m-0 inline-flex items-center gap-1.5 text-[15px] font-bold text-pizarra">
        <Icon name="nota" size={17} />
        Documentos
      </h3>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" disabled={!cobrable} onClick={() => descargar(pdfCuentaCobro(aDoc(p)), `Cuenta-de-cobro-${p.codigo}.pdf`)}>
          <Icon name="descargar" size={18} />
          Cuenta de cobro
        </Button>
        <Button variant="outline" size="sm" onClick={() => descargar(pdfRemisionPedido(aDoc(p)), `Remision-${p.codigo}.pdf`)}>
          <Icon name="descargar" size={18} />
          Remisión
        </Button>
      </div>
      {!cobrable && <p className="m-0 text-[13px] text-amber-800">Para generar la cuenta de cobro, ponle precio a todos los productos con «Editar».</p>}
      {p.factura === 'Electrónica' && (
        <p className="m-0 text-[13px] text-amber-800">El cliente pidió factura electrónica: emítela en Siigo con los datos de arriba.</p>
      )}
    </section>
  )
}
