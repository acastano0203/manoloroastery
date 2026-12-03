import { useState } from 'react'
import { Alert, type AlertKind } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { Icon } from '../../../components/ui/Icon'
import { mensajeError } from '../../../lib/errores'
import { miles } from '../../../lib/format'
import { PrecioInput } from '../../configuracion/components/PrecioInput'
import { guardarPreciosPedido } from '../../configuracion/services/configService'
import type { Configuracion } from '../../configuracion/types'
import type { PreciosPedido } from '../types'
import { TAMANOS_BOLSA, tamanoTxt } from '../utils'

/** Los precios como se escriben (con puntos de miles). */
interface Textos {
  tostado: Record<string, Record<string, string>>
  almendra: Record<string, string>
  bolsas: Record<string, string>
}

const aTexto = (n: number | undefined) => (n ? miles(n) : '')
const aNumero = (v: string | undefined) => Number((v ?? '').replace(/\D/g, '')) || 0
const porTamano = <A, B>(o: Record<string, A> | undefined, f: (v: A | undefined) => B) =>
  Object.fromEntries(TAMANOS_BOLSA.map((g) => [String(g), f(o?.[String(g)])]))

const MAX_VARIEDAD = 40

/** Configuración › variedades y precios de lo que piden los clientes por el link. */
export function PreciosPedidoCard({ config }: { config: Configuracion }) {
  const p = config.preciosPedido
  const [variedades, setVariedades] = useState<string[]>(config.variedadesPedido)
  const [t, setT] = useState<Textos>(() => ({
    tostado: Object.fromEntries(config.variedadesPedido.map((v) => [v, porTamano(p.tostado[v], aTexto)])),
    almendra: Object.fromEntries(config.variedadesPedido.map((v) => [v, aTexto(p.almendra[v])])),
    bolsas: porTamano(p.bolsas, aTexto),
  }))
  const [nueva, setNueva] = useState('')
  const [msg, setMsg] = useState<{ kind: AlertKind; text: string } | null>(null)
  const [guardando, setGuardando] = useState(false)

  const tocar = () => setMsg(null)

  function agregarVariedad() {
    const v = nueva.trim().replace(/\s+/g, ' ')
    if (!v) return
    if (variedades.some((x) => x.toLowerCase() === v.toLowerCase())) return setMsg({ kind: 'error', text: `${v} ya está en la lista.` })
    if (variedades.length >= 20) return setMsg({ kind: 'error', text: 'Máximo 20 variedades.' })
    setVariedades((l) => [...l, v])
    setNueva('')
    tocar()
  }

  function quitarVariedad(v: string) {
    if (variedades.length <= 1) return setMsg({ kind: 'error', text: 'Debe quedar al menos una variedad.' })
    setVariedades((l) => l.filter((x) => x !== v))
    tocar()
  }

  const fijarTostado = (v: string, g: number, valor: string) => {
    setT((x) => ({ ...x, tostado: { ...x.tostado, [v]: { ...x.tostado[v], [String(g)]: valor } } }))
    tocar()
  }

  async function guardar() {
    const lista: PreciosPedido = {
      tostado: Object.fromEntries(variedades.map((v) => [v, porTamano(t.tostado[v], aNumero)])),
      almendra: Object.fromEntries(variedades.map((v) => [v, aNumero(t.almendra[v])])),
      bolsas: porTamano(t.bolsas, aNumero),
    }
    setGuardando(true)
    try {
      await guardarPreciosPedido(config.id, lista, variedades)
      setMsg({ kind: 'ok', text: 'Guardado. El link de pedidos ya muestra estas variedades y los precios aplican a los pedidos nuevos.' })
    } catch (e) {
      setMsg({ kind: 'error', text: mensajeError(e) })
    } finally {
      setGuardando(false)
    }
  }

  const celda = 'h-12 w-full min-w-[110px] rounded-lg border border-verde-salvia bg-white pl-6 pr-2 text-right tabular-nums focus:border-esmeralda'

  return (
    <Card title="Pedidos: variedades y precios" className="gap-[18px]">
      <p className="m-0 text-sm text-pizarra-suave">
        Precios con IVA incluido. Cada pedido guarda el precio que había cuando llegó; el cliente no ve los precios. Déjalo vacío si no lo vendes.
      </p>

      <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
        <legend className="mb-2 p-0 text-[17px] font-bold">Variedades que se ofrecen</legend>
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {variedades.map((v) => (
            <li key={v} className="inline-flex items-center gap-1 rounded-full bg-esmeralda/10 py-1 pl-3.5 pr-1 font-semibold text-esmeralda-oscuro motion-safe:animate-aparecer">
              {v}
              <button type="button" aria-label={`Quitar ${v}`} onClick={() => quitarVariedad(v)}
                className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-esmeralda/20">
                <Icon name="cerrar" size={16} />
              </button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <label htmlFor="pp-nueva" className="sr-only">Nueva variedad</label>
          <input id="pp-nueva" value={nueva} maxLength={MAX_VARIEDAD} placeholder="Nueva variedad, ej.: Caturra"
            onChange={(e) => setNueva(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregarVariedad() } }}
            className="h-12 min-w-0 flex-1 rounded-[10px] border border-verde-salvia bg-white px-4 text-lg focus:border-esmeralda" />
          <Button variant="secondary" onClick={agregarVariedad} disabled={!nueva.trim()}>
            <Icon name="mas" size={18} />
            Agregar
          </Button>
        </div>
      </fieldset>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 p-0 text-[17px] font-bold">Café tostado (por unidad)</legend>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[15px]">
            <thead>
              <tr className="text-left text-[13px] text-pizarra-suave">
                <th className="py-1.5 pr-2 font-semibold">Tamaño</th>
                {variedades.map((v) => <th key={v} className="px-1 py-1.5 font-semibold">{v}</th>)}
              </tr>
            </thead>
            <tbody>
              {TAMANOS_BOLSA.map((g) => (
                <tr key={g}>
                  <th scope="row" className="whitespace-nowrap py-1 pr-2 text-left font-semibold">{tamanoTxt(g)}</th>
                  {variedades.map((v) => (
                    <td key={v} className="px-1 py-1">
                      <span className="relative flex items-center">
                        <span className="pointer-events-none absolute left-2.5 text-pizarra-suave" aria-hidden="true">$</span>
                        <input inputMode="numeric" aria-label={`Café tostado ${v} de ${tamanoTxt(g)}`} className={celda}
                          value={t.tostado[v]?.[String(g)] ?? ''}
                          onChange={(e) => { const d = e.target.value.replace(/\D/g, ''); fijarTostado(v, g, d ? miles(d) : '') }} />
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </fieldset>

      <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
        <legend className="mb-2 p-0 text-[17px] font-bold">Café en almendra (por kg)</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {variedades.map((v) => (
            <PrecioInput key={v} id={`pp-almendra-${v}`} label={`Almendra ${v}`} value={t.almendra[v] ?? ''}
              onChange={(val) => { setT((x) => ({ ...x, almendra: { ...x.almendra, [v]: val } })); tocar() }} />
          ))}
        </div>
      </fieldset>

      <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
        <legend className="mb-2 p-0 text-[17px] font-bold">Bolsas para empacar (por bolsa)</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {TAMANOS_BOLSA.map((g) => (
            <PrecioInput key={g} id={`pp-bolsas-${g}`} label={`Bolsa de ${tamanoTxt(g)}`} value={t.bolsas[String(g)] ?? ''}
              onChange={(val) => { setT((x) => ({ ...x, bolsas: { ...x.bolsas, [String(g)]: val } })); tocar() }} />
          ))}
        </div>
      </fieldset>

      <Button size="xl" onClick={guardar} disabled={guardando} className="font-bold">
        {guardando ? 'Guardando…' : 'Guardar variedades y precios'}
      </Button>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    </Card>
  )
}
