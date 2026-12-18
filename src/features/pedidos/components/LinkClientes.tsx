import { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Icon, type IconName } from '../../../components/ui/Icon'
import { money } from '../../../lib/format'
import { ENVIO, linkSolicitudPedido } from '../utils'

const PASOS: { icono: IconName; titulo: string; texto: string }[] = [
  { icono: 'compartir', titulo: 'Compártelo', texto: 'Mándalo por WhatsApp o ponlo en tu estado o en Instagram.' },
  { icono: 'cafe', titulo: 'El cliente arma su pedido', texto: `Sin crear cuenta: elige cafés y cantidades, la forma de pago y la factura. El envío de ${money(ENVIO)} se suma solo.` },
  { icono: 'pedido', titulo: 'Te llega aquí', texto: 'Aparece en «Por despachar» y a Manuel le llega un aviso por WhatsApp.' },
]

/** Qué es el link de solicitud de pedido, cómo funciona y cómo compartirlo. */
export function LinkClientes({ onError }: { onError: (m: string) => void }) {
  const [copiado, setCopiado] = useState(false)
  const link = linkSolicitudPedido()
  const corto = link.replace(/^https?:\/\//, '')
  const textoWhatsapp = encodeURIComponent(`Hola, para hacer tu pedido de café Don Manolo entra aquí: ${link}`)

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2500)
    } catch {
      onError(`No se pudo copiar. El link es: ${link}`)
    }
  }

  return (
    <section aria-labelledby="link-clientes" className="flex flex-col gap-5 rounded-[18px] border border-crema bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-granate/10 text-granate">
          <Icon name="bolsa" size={26} />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="link-clientes" className="m-0 text-xl font-bold">Solicitud de pedido en línea</h2>
          <p className="m-0 max-w-[62ch] text-[15px] text-cafe">
            Es la página donde tus clientes ven los cafés con foto y precio, y te dejan su pedido sin llamarte ni escribirte.
          </p>
        </div>
      </div>

      <ol className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-3">
        {PASOS.map((p, n) => (
          <li key={p.titulo} className="flex gap-3 rounded-xl bg-marfil px-4 py-3.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-oliva text-[15px] font-bold text-white" aria-hidden="true">{n + 1}</span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="inline-flex items-center gap-1.5 text-[15px] font-bold">
                <Icon name={p.icono} size={17} className="text-oliva-oscuro" />
                {p.titulo}
              </span>
              <span className="text-[14px] leading-snug text-cafe">{p.texto}</span>
            </div>
          </li>
        ))}
      </ol>

      <div className="flex flex-col gap-3 border-t border-crema pt-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">
          <a href={`https://wa.me/?text=${textoWhatsapp}`} target="_blank" rel="noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1FA855] px-4 text-[15px] font-bold text-white no-underline shadow-sm transition hover:bg-[#178A45]">
            <Icon name="whatsapp" size={19} />
            Enviar por WhatsApp
          </a>
          <Button variant="secondary" size="sm" onClick={copiar}>
            <Icon name={copiado ? 'check' : 'compartir'} size={18} />
            {copiado ? 'Link copiado' : 'Copiar link'}
          </Button>
          <a href={link} target="_blank" rel="noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-[15px] font-semibold text-oliva-oscuro underline-offset-4 hover:underline">
            Ver como cliente
            <Icon name="adelante" size={17} />
          </a>
        </div>
        <span className="truncate text-[13px] text-cafe-suave" title={link}>{corto}</span>
      </div>
    </section>
  )
}
