import { useState } from 'react'
import { Alert, type AlertKind } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { mensajeError } from '../../../lib/errores'
import { miles } from '../../../lib/format'
import { PrecioInput } from '../../configuracion/components/PrecioInput'
import { guardarPreciosPedido } from '../../configuracion/services/configService'
import type { Configuracion } from '../../configuracion/types'
import type { PreciosPedido } from '../types'
import { TAMANOS_BOLSA, tamanoTxt } from '../utils'

type Textos = { tostado: Record<string, string>; almendra: string; bolsas: Record<string, string> }

const aTexto = (n: number) => (n ? miles(n) : '')
const aNumero = (v: string) => Number(v.replace(/\D/g, '')) || 0
function mapa<A, B>(o: Record<string, A>, f: (v: A) => B): Record<string, B> {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]))
}

/** Configuración › precios de lo que piden los clientes por el link. Con esto se calcula el total de cada pedido. */
export function PreciosPedidoCard({ config }: { config: Configuracion }) {
  const p = config.preciosPedido
  const [t, setT] = useState<Textos>(() => ({
    tostado: mapa(p.tostado, aTexto),
    almendra: aTexto(p.almendra),
    bolsas: mapa(p.bolsas, aTexto),
  }))
  const [msg, setMsg] = useState<{ kind: AlertKind; text: string } | null>(null)
  const [guardando, setGuardando] = useState(false)

  const fijar = (patch: Partial<Textos>) => { setT((x) => ({ ...x, ...patch })); setMsg(null) }

  async function guardar() {
    const lista: PreciosPedido = {
      tostado: mapa(t.tostado, aNumero),
      almendra: aNumero(t.almendra),
      bolsas: mapa(t.bolsas, aNumero),
    }
    setGuardando(true)
    try {
      await guardarPreciosPedido(config.id, lista)
      setMsg({ kind: 'ok', text: 'Precios guardados. Aplican a los pedidos que lleguen desde ahora.' })
    } catch (e) {
      setMsg({ kind: 'error', text: mensajeError(e) })
    } finally {
      setGuardando(false)
    }
  }

  const grupo = (titulo: string, clave: 'tostado' | 'bolsas', etiqueta: (g: number) => string) => (
    <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
      <legend className="mb-2 p-0 text-[17px] font-bold">{titulo}</legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TAMANOS_BOLSA.map((g) => (
          <PrecioInput key={g} id={`pp-${clave}-${g}`} label={etiqueta(g)} value={t[clave][String(g)] ?? ''}
            onChange={(v) => fijar({ [clave]: { ...t[clave], [String(g)]: v } })} />
        ))}
      </div>
    </fieldset>
  )

  return (
    <Card title="Precios de los pedidos" className="gap-[18px]">
      <p className="m-0 text-sm text-pizarra-suave">
        Con IVA incluido. Cada pedido del link guarda el precio que había cuando llegó. El cliente no ve los precios. Déjalo vacío si no lo vendes.
      </p>
      {grupo('Café tostado (por unidad)', 'tostado', (g) => `Café tostado de ${tamanoTxt(g)}`)}
      <div className="max-w-[300px]">
        <PrecioInput id="pp-almendra" label="Café en almendra (por kg)" value={t.almendra} onChange={(v) => fijar({ almendra: v })} />
      </div>
      {grupo('Bolsas para empacar (por bolsa)', 'bolsas', (g) => `Bolsa de ${tamanoTxt(g)}`)}
      <Button size="xl" onClick={guardar} disabled={guardando} className="font-bold">
        {guardando ? 'Guardando…' : 'Guardar precios de los pedidos'}
      </Button>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    </Card>
  )
}
