import { useEffect, useState } from 'react'
import { Alert, type AlertKind } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { CelularInput } from '../../../components/ui/CelularInput'
import { Field } from '../../../components/ui/Field'
import { TextInput } from '../../../components/ui/TextInput'
import { mensajeError } from '../../../lib/errores'
import { fechaHora } from '../../../lib/format'
import { guardarAvisos, obtenerAvisos, probarAviso, respuestaAviso } from '../services/pedidosService'
import type { AvisosWhatsapp as Avisos } from '../types'
import { celularLimpio } from '../utils'

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Configuración › recordatorio de pedidos por WhatsApp (CallMeBot). */
export function AvisosWhatsapp() {
  const [a, setA] = useState<Avisos | null>(null)
  const [msg, setMsg] = useState<{ kind: AlertKind; text: string } | null>(null)
  const [ocupado, setOcupado] = useState<'guardar' | 'probar' | null>(null)

  useEffect(() => {
    obtenerAvisos().then(setA).catch((e) => setMsg({ kind: 'error', text: mensajeError(e) }))
  }, [])

  if (!a) return msg ? <Alert kind={msg.kind}>{msg.text}</Alert> : null

  const cambiar = (c: Partial<Avisos>) => { setA({ ...a, ...c }); setMsg(null) }
  const completo = /^3\d{9}$/.test(celularLimpio(a.celular)) && a.apikey.trim() !== ''

  async function guardar() {
    if (!a) return
    if (a.activo && !completo) return setMsg({ kind: 'error', text: 'Para encenderlo escribe el celular de Manuel y la llave de CallMeBot.' })
    setOcupado('guardar')
    try {
      await guardarAvisos(a)
      setMsg({ kind: 'ok', text: a.activo ? 'Guardado. Los recordatorios quedan encendidos.' : 'Guardado. Los recordatorios están apagados.' })
    } catch (e) {
      setMsg({ kind: 'error', text: mensajeError(e) })
    } finally {
      setOcupado(null)
    }
  }

  async function probar() {
    if (!a) return
    if (!completo) return setMsg({ kind: 'error', text: 'Escribe el celular y la llave de CallMeBot.' })
    setOcupado('probar')
    try {
      await guardarAvisos(a)
      await probarAviso()
      // CallMeBot responde en unos segundos: se pregunta un par de veces qué dijo.
      let r: Awaited<ReturnType<typeof respuestaAviso>> = null
      for (let i = 0; i < 5 && !r?.codigo; i++) {
        await esperar(2000)
        r = await respuestaAviso()
      }
      if (!r?.codigo) setMsg({ kind: 'neutral', text: 'Mensaje enviado. Revisa el WhatsApp de Manuel en un momento.' })
      else if (r.codigo === 200 && /queued|sent/i.test(r.respuesta ?? '')) setMsg({ kind: 'ok', text: 'Listo: CallMeBot recibió el mensaje. Revisa el WhatsApp de Manuel.' })
      else setMsg({ kind: 'error', text: `CallMeBot respondió: ${r.respuesta || `error ${r.codigo}`}` })
    } catch (e) {
      setMsg({ kind: 'error', text: mensajeError(e) })
    } finally {
      setOcupado(null)
    }
  }

  return (
    <Card title="Recordatorio de pedidos por WhatsApp" className="gap-[18px]">
      <p className="m-0 text-[15px] text-pizarra">
        Mientras haya pedidos sin despachar, le llega a Manuel un WhatsApp con la lista a las 8 a. m., 11 a. m., 2 p. m. y 5 p. m.,
        de lunes a sábado. Deja de llegar cuando todos estén marcados como despachados.
      </p>
      <details className="rounded-[10px] bg-rocio-claro px-4 py-3 text-[15px]">
        <summary className="cursor-pointer font-semibold">Cómo sacar la llave de CallMeBot (una sola vez)</summary>
        <ol className="mb-0 mt-2 flex flex-col gap-1 pl-5">
          <li>
            Abre la página de{' '}
            <a href="https://www.callmebot.com/blog/free-api-whatsapp-messages/" target="_blank" rel="noreferrer" className="font-semibold text-esmeralda-oscuro">
              CallMeBot para WhatsApp
            </a>{' '}
            y guarda en los contactos de Manuel el número que aparece ahí.
          </li>
          <li>Desde el WhatsApp de Manuel, mándale a ese contacto el mensaje que indica la página (<em>I allow callmebot to send me messages</em>).</li>
          <li>El bot le responde con su llave (APIKey): cópiala aquí abajo.</li>
        </ol>
      </details>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Celular de Manuel" htmlFor="aviso-cel">
          <CelularInput id="aviso-cel" value={a.celular} onChange={(v) => cambiar({ celular: v })} />
        </Field>
        <Field label="Llave de CallMeBot (APIKey)" htmlFor="aviso-llave">
          <TextInput id="aviso-llave" autoComplete="off" maxLength={40} value={a.apikey} onChange={(e) => cambiar({ apikey: e.target.value })} />
        </Field>
      </div>
      <label className="flex items-center gap-3 text-[16px] font-semibold">
        <input type="checkbox" className="h-5 w-5 accent-esmeralda" checked={a.activo} onChange={(e) => cambiar({ activo: e.target.checked })} />
        Enviar recordatorios
      </label>
      {a.ultimoEnvio && <p className="m-0 text-sm text-pizarra-suave">Último envío: {fechaHora(a.ultimoEnvio)}</p>}
      <div className="flex flex-wrap gap-3">
        <Button size="xl" onClick={guardar} disabled={ocupado !== null} className="font-bold">
          {ocupado === 'guardar' ? 'Guardando…' : 'Guardar'}
        </Button>
        <Button variant="secondary" size="xl" onClick={probar} disabled={ocupado !== null}>
          {ocupado === 'probar' ? 'Enviando…' : 'Enviar prueba'}
        </Button>
      </div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    </Card>
  )
}
