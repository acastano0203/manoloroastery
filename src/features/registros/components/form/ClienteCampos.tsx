import { useMemo, useState } from 'react'
import { Button } from '../../../../components/ui/Button'
import { CelularInput } from '../../../../components/ui/CelularInput'
import { Field } from '../../../../components/ui/Field'
import { FieldError } from '../../../../components/ui/FieldError'
import { TextInput } from '../../../../components/ui/TextInput'
import { identificacion } from '../../../../../supabase/functions/_shared/siigoVenta'
import { useClientesSiigo } from '../../../configuracion/hooks/useClientesSiigo'
import { clientesDeLotes } from '../../cliente'
import type { RegistroFormApi } from '../../hooks/useRegistroForm'
import { useRegistros } from '../../hooks/useRegistros'
import { ClienteBuscador, Etiqueta, type OpcionCliente } from './ClienteBuscador'

type Origen = 'siigo' | 'lotes' | 'nuevo'

/**
 * Cliente del lote: se busca en Siigo y en los lotes anteriores (o se escribe uno nuevo), y luego nombre y celular
 * quedan editables. Todo se guarda en el lote; el cliente que no está en Siigo se crea allá al enviar la cotización.
 */
export function ClienteCampos({ f }: { f: RegistroFormApi }) {
  const { registros } = useRegistros()
  const deLotes = useMemo(() => clientesDeLotes(registros), [registros])
  const siigo = useClientesSiigo()
  const { form, set, tocar, errores } = f
  const [origen, setOrigen] = useState<Origen | null>(null)
  const elegido = Boolean(form.clienteId || form.clienteNuevo)
  const id = identificacion(form.numDoc)
  const enSiigo = Boolean(id && siigo.clientes?.some((s) => s.identificacion === id))

  // Lo de Siigo manda (nombre y documento); lo que le falte (celular, correo) sale del último lote.
  const elegir = (o: OpcionCliente) => {
    const { lote: l, siigo: s } = o
    setOrigen(s ? 'siigo' : 'lotes')
    set({ clienteId: null, clienteNuevo: true, cliente: o.nombre, celular: o.celular, factura: false,
      tipoDoc: s?.tipoDoc ?? l?.tipoDoc ?? 'CC', numDoc: s?.numDoc || l?.numDoc || '', correo: l?.correo || s?.correo || '' })
    tocar('cliente')
  }
  const crear = (texto: string) => {
    const d = texto.replace(/\D/g, '')
    setOrigen('nuevo')
    set({ clienteId: null, clienteNuevo: true, cliente: d.length >= 7 ? '' : texto, celular: d.length >= 7 ? d : '',
      factura: false, numDoc: '', correo: '' })
  }

  const estado = origen === 'siigo' ? 'Viene de Siigo.'
    : origen === 'lotes' ? 'Datos de su último lote.'
    : origen === 'nuevo' ? 'Cliente nuevo.'
    : 'Cliente del lote.'
  const crearEnSiigo = elegido && !enSiigo && !siigo.cargando && !siigo.error && siigo.clientes
    ? ' Aún no está en Siigo: se crea allá al enviar la cotización.' : ''

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor={elegido ? 'cliente' : 'buscar-cliente'} className="text-[15px] font-semibold">
          {elegido ? 'Nombre del cliente' : 'Buscar cliente'}
        </label>
        {!elegido && (
          <ClienteBuscador deLotes={deLotes} siigo={siigo} error={errores.cliente}
            onElegir={elegir} onCrear={crear} onBlur={() => tocar('cliente')} />
        )}
        {elegido && (
          <div className="flex flex-col gap-2.5 rounded-xl border border-verde-salvia bg-rocio/60 p-3 sm:flex-row sm:items-center">
            <TextInput id="cliente" autoComplete="off" value={form.cliente} error={errores.cliente} className="sm:flex-1"
              onChange={(e) => set({ cliente: e.target.value })} onBlur={() => tocar('cliente')} />
            <Button variant="outline" size="sm" className="self-start sm:self-center"
              onClick={() => { setOrigen(null); set({ clienteId: null, clienteNuevo: false, cliente: '', celular: '' }) }}>
              Cambiar cliente
            </Button>
          </div>
        )}
        {elegido && (
          <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-pizarra-suave">
            {origen === 'nuevo' && <Etiqueta tono="nuevo">Cliente nuevo</Etiqueta>}
            {enSiigo && <Etiqueta tono="siigo">En Siigo</Etiqueta>}
            <span>{estado}{crearEnSiigo}</span>
          </div>
        )}
        {errores.cliente && <FieldError id="cliente-error">{errores.cliente}</FieldError>}
      </div>

      {elegido && (
        <Field label="Celular" htmlFor="celular" error={errores.celular}
          hint="A este número se envía la remisión por WhatsApp. Queda guardado en el lote para la próxima vez.">
          <CelularInput id="celular" value={form.celular} error={errores.celular}
            onChange={(v) => set({ celular: v })} onBlur={() => tocar('celular')} />
        </Field>
      )}
    </div>
  )
}
