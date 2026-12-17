import { useEffect, useState } from 'react'
import { Alert, type AlertKind } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { mensajeError } from '../../../lib/errores'
import { miles } from '../../../lib/format'
import { guardarProductoCatalogo, listarCatalogo } from '../services/pedidosService'
import type { ProductoCatalogo } from '../types'
import { tamanoTxt } from '../utils'

/** Los tamaños en que se empacan los cafés del catálogo. */
const TAMANOS = [125, 340, 454, 2500] as const

/** Configuración › precios de la vitrina y qué cafés se muestran en el link público. */
export function CatalogoCard() {
  const [lista, setLista] = useState<ProductoCatalogo[] | null>(null)
  const [cambiados, setCambiados] = useState<ReadonlySet<string>>(new Set())
  const [msg, setMsg] = useState<{ kind: AlertKind; text: string } | null>(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    listarCatalogo(true).then(setLista).catch((e) => setMsg({ kind: 'error', text: mensajeError(e) }))
  }, [])

  if (!lista) return msg ? <Alert kind={msg.kind}>{msg.text}</Alert> : null

  function cambiar(slug: string, c: (p: ProductoCatalogo) => Partial<ProductoCatalogo>) {
    setLista((l) => l!.map((p) => (p.slug === slug ? { ...p, ...c(p) } : p)))
    setCambiados((s) => new Set(s).add(slug))
    setMsg(null)
  }

  const fijarPrecio = (slug: string, g: number, texto: string) => {
    const n = Number(texto.replace(/\D/g, '').slice(0, 8))
    cambiar(slug, (p) => {
      return { precios: { ...p.precios, [String(g)]: n } }
    })
  }

  const vender = (slug: string, g: number, si: boolean) =>
    cambiar(slug, (p) => {
      const { [String(g)]: _, ...otros } = p.precios
      return { precios: si ? { ...otros, [String(g)]: 0 } : otros }
    })

  async function guardar() {
    setGuardando(true)
    try {
      for (const p of lista!.filter((x) => cambiados.has(x.slug))) await guardarProductoCatalogo(p)
      setCambiados(new Set())
      setMsg({ kind: 'ok', text: 'Guardado. La vitrina ya muestra estos precios.' })
    } catch (e) {
      setMsg({ kind: 'error', text: mensajeError(e) })
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Card title="Vitrina: cafés del catálogo" className="gap-[18px]">
      <p className="m-0 text-sm text-pizarra-suave">
        Es lo que ven los clientes en el link de pedidos, con precios por bolsa. Marca los tamaños que vendes; si dejas el precio vacío, sale «Por cotizar».
      </p>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {lista.map((p) => (
          <li key={p.slug} className="flex flex-wrap items-center gap-3 rounded-xl border border-linea p-3">
            <img src={p.imagen} alt="" width={48} height={64} loading="lazy" className="h-16 w-12 shrink-0 rounded-lg object-cover" />
            <span className="flex min-w-[140px] flex-1 flex-col">
              <span className="font-bold leading-tight">{p.nombre}</span>
              <span className="text-[13px] text-pizarra-suave">{p.categoria}</span>
              <label className="mt-1 inline-flex min-h-8 items-center gap-2 self-start text-[14px]">
                <input type="checkbox" className="h-5 w-5 accent-esmeralda" checked={p.activo} aria-label={`Mostrar ${p.nombre}`}
                  onChange={(e) => cambiar(p.slug, () => ({ activo: e.target.checked }))} />
                Se muestra
              </label>
            </span>
            <span className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
              {TAMANOS.map((g) => (
                <span key={g} className="flex flex-col gap-1 text-[14px] font-semibold text-pizarra">
                  <label className="inline-flex min-h-8 items-center gap-2">
                    <input type="checkbox" className="h-5 w-5 accent-esmeralda" checked={p.precios[String(g)] != null}
                      aria-label={`Vender ${p.nombre} de ${tamanoTxt(g)}`} onChange={(e) => vender(p.slug, g, e.target.checked)} />
                    {tamanoTxt(g)}
                  </label>
                  <span className="relative flex items-center text-bosque">
                    <span className="pointer-events-none absolute left-2.5 text-pizarra-suave" aria-hidden="true">$</span>
                    <input inputMode="numeric" disabled={p.precios[String(g)] == null} placeholder={p.precios[String(g)] == null ? 'No se vende' : 'Por cotizar'} aria-label={`Precio de ${p.nombre} de ${tamanoTxt(g)}`} value={p.precios[String(g)] ? miles(p.precios[String(g)]) : ''}
                      onChange={(e) => fijarPrecio(p.slug, g, e.target.value)}
                      className="h-12 w-full rounded-lg border border-verde-salvia bg-white pl-6 pr-2 text-right text-[15px] tabular-nums focus:border-esmeralda disabled:bg-rocio-claro" />
                  </span>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <Button size="xl" onClick={guardar} disabled={guardando || !cambiados.size} className="font-bold">
        {guardando ? 'Guardando…' : 'Guardar vitrina'}
      </Button>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    </Card>
  )
}
