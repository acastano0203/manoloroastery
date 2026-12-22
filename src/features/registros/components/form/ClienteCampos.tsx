import { useMemo, useState } from 'react'
import { Button } from '../../../../components/ui/Button'
import { CelularInput } from '../../../../components/ui/CelularInput'
import { Field } from '../../../../components/ui/Field'
import { FieldError } from '../../../../components/ui/FieldError'
import { TextInput } from '../../../../components/ui/TextInput'
import { Icon } from '../../../../components/ui/Icon'
import { identificacion, nombreClienteNuevo, type ClienteNuevo } from '../../../../../supabase/functions/_shared/siigoVenta'
import { useConfig } from '../../../configuracion/hooks/useConfig'
import { useClientesSiigo } from '../../../configuracion/hooks/useClientesSiigo'
import type { ClienteDeSiigo } from '../../../configuracion/services/siigoService'
import { clientesDeLotes } from '../../cliente'
import type { RegistroFormApi } from '../../hooks/useRegistroForm'
import { useRegistros } from '../../hooks/useRegistros'
import { ClienteBuscador, Etiqueta, type OpcionCliente } from './ClienteBuscador'
import { ClienteNuevoForm, clienteNuevoDesde } from './ClienteNuevoForm'

type Origen = 'siigo' | 'lotes' | 'nuevo' | 'creado' | 'yaEstaba'

/**
 * Cliente del lote: se busca en Siigo y en los lotes anteriores (o se escribe uno nuevo), y luego nombre y celular
 * quedan editables. Si no existe, se crea en Siigo con el formulario de cliente nuevo y queda elegido.
 * Si Siigo no responde se puede seguir sin crearlo: entonces se crea allá al enviar la cotización.
 */
export function ClienteCampos({ f }: { f: RegistroFormApi }) {
  const { registros } = useRegistros()
  const deLotes = useMemo(() => clientesDeLotes(registros), [registros])
  const siigo = useClientesSiigo()
  const { config } = useConfig()
  const { form, set, tocar, errores } = f
  const [origen, setOrigen] = useState<Origen | null>(null)
  // Formulario de cliente nuevo abierto, con lo que se escribió en el buscador.
  const [nuevo, setNuevo] = useState<ClienteNuevo | null>(null)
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
  const crear = (texto = '') => setNuevo(clienteNuevoDesde(texto, config?.siigo.departamento, config?.siigo.ciudad))
  // Creado en Siigo (o ya estaba): queda en la búsqueda y elegido en el lote.
  const creado = (c: ClienteDeSiigo, yaExistia: boolean) => {
    siigo.agregarCliente(c)
    elegir({ clave: `s-${c.identificacion}`, nombre: c.nombre, celular: c.celular, doc: `${c.tipoDoc} ${c.numDoc}`, siigo: c })
    setOrigen(yaExistia ? 'yaEstaba' : 'creado')
    setNuevo(null)
  }
  // Siigo no respondió: el cliente queda solo en el lote y se crea allá al enviar la cotización.
  const sinSiigo = (d: ClienteNuevo) => {
    setOrigen('nuevo')
    set({ clienteId: null, clienteNuevo: true, cliente: nombreClienteNuevo(d), celular: d.celular.replace(/\D/g, ''), factura: false,
      tipoDoc: d.tipoDoc, numDoc: d.numDoc.trim(), correo: d.correo.trim() })
    tocar('cliente')
    setNuevo(null)
  }

  const estado = origen === 'creado' ? 'Creado en Siigo.'
    : origen === 'yaEstaba' ? 'Ese documento ya estaba en Siigo: se usó el cliente de allá.'
    : origen === 'siigo' ? 'Viene de Siigo.'
    : origen === 'lotes' ? 'Datos de su último lote.'
    : origen === 'nuevo' ? 'Cliente nuevo.'
    : 'Cliente del lote.'
  const crearEnSiigo = elegido && !enSiigo && origen !== 'creado' && origen !== 'yaEstaba' && !siigo.cargando && !siigo.error && siigo.clientes
    ? ' Aún no está en Siigo: se crea allá al enviar la cotización.' : ''

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor={elegido ? 'cliente' : 'buscar-cliente'} className="text-[15px] font-semibold">
          {elegido ? 'Nombre del cliente' : 'Buscar cliente'}
        </label>
        {!elegido && !nuevo && (
          <>
            <ClienteBuscador deLotes={deLotes} siigo={siigo} error={errores.cliente}
              onElegir={elegir} onCrear={crear} onBlur={() => tocar('cliente')} />
            <Button variant="secondary" size="lg" className="self-start" onClick={() => crear()}>
              <Icon name="mas" size={20} />
              Crear cliente nuevo en Siigo
            </Button>
          </>
        )}
        {!elegido && nuevo && (
          <ClienteNuevoForm inicial={nuevo} onCreado={creado} onCancelar={() => setNuevo(null)} onSinSiigo={sinSiigo} />
        )}
        {elegido && (
          <div className="flex flex-col gap-2.5 rounded-xl border border-arena-oscura bg-marfil/60 p-3 sm:flex-row sm:items-center">
            <TextInput id="cliente" autoComplete="off" value={form.cliente} error={errores.cliente} className="sm:flex-1"
              onChange={(e) => set({ cliente: e.target.value })} onBlur={() => tocar('cliente')} />
            <Button variant="outline" size="sm" className="self-start sm:self-center"
              onClick={() => { setOrigen(null); set({ clienteId: null, clienteNuevo: false, cliente: '', celular: '' }) }}>
              Cambiar cliente
            </Button>
          </div>
        )}
        {elegido && (
          <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-cafe-suave">
            {origen === 'nuevo' && <Etiqueta tono="nuevo">Cliente nuevo</Etiqueta>}
            {origen === 'creado' && <Etiqueta tono="nuevo">Cliente nuevo</Etiqueta>}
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
