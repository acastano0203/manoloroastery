import { useMemo, useState, type SelectHTMLAttributes } from 'react'
import { Alert } from '../../../../components/ui/Alert'
import { Button } from '../../../../components/ui/Button'
import { CelularInput } from '../../../../components/ui/CelularInput'
import { Field } from '../../../../components/ui/Field'
import { OptionGroup } from '../../../../components/ui/OptionGroup'
import { TextInput } from '../../../../components/ui/TextInput'
import { cx } from '../../../../lib/cx'
import { mensajeError } from '../../../../lib/errores'
import {
  RESPONSABILIDADES_FISCALES, digitoVerificacion, erroresClienteNuevo, identificacion, partirNombre,
  type ClienteNuevo, type ResponsabilidadFiscal,
} from '../../../../../supabase/functions/_shared/siigoVenta'
import { crearClienteSiigo, type ClienteDeSiigo } from '../../../configuracion/services/siigoService'
import { CIUDADES, DEPARTAMENTOS } from '../../ciudadesSiigo'

const TIPOS = ['CC', 'NIT'] as const
const TIPO_TXT = { CC: 'Persona (cédula)', NIT: 'Empresa (NIT)' } as const
const SI_NO = ['No', 'Sí'] as const

const porNombre = (a: readonly [string, string], b: readonly [string, string]) => a[1].localeCompare(b[1], 'es')
const departamentos = [...DEPARTAMENTOS].sort(porNombre)

/** Lo escrito en el buscador: un celular, un documento o un nombre. */
export function clienteNuevoDesde(texto: string, departamento = '', ciudad = ''): ClienteNuevo {
  const t = texto.trim()
  const d = t.replace(/\D/g, '')
  const esNumero = /^[\d\s.+()-]+$/.test(t)
  const celular = esNumero && /^(57)?3\d{9}$/.test(d) ? d.slice(-10) : ''
  const numDoc = esNumero && !celular ? d : ''
  const [nombres, apellidos] = !esNumero ? partirNombre(t) ?? [t, ''] : ['', '']
  const ciudadOk = /^\d{5}$/.test(ciudad) && ciudad.startsWith(departamento) ? ciudad : ''
  return {
    tipoDoc: 'CC', numDoc, nombres, apellidos, razonSocial: '', direccion: '', departamento: /^\d{2}$/.test(departamento) ? departamento : '',
    ciudad: ciudadOk, celular, correo: '', responsableIva: false, responsabilidad: 'R-99-PN',
  }
}

interface Props {
  inicial: ClienteNuevo
  onCreado: (c: ClienteDeSiigo, yaExistia: boolean) => void
  onCancelar: () => void
  /** Si Siigo falla: seguir con el cliente solo en el lote (se crea allá al enviar la cotización). */
  onSinSiigo?: (d: ClienteNuevo) => void
}

/**
 * Cliente nuevo: se crea en Siigo con lo que Siigo exige (tipo y número de documento, nombre, dirección y ciudad)
 * más el celular de la remisión y el correo de la factura. Al crearlo queda elegido en el lote.
 */
export function ClienteNuevoForm({ inicial, onCreado, onCancelar, onSinSiigo }: Props) {
  const [d, setD] = useState<ClienteNuevo>(inicial)
  const [intentado, setIntentado] = useState(false)
  const [creando, setCreando] = useState(false)
  const [falla, setFalla] = useState<string | null>(null)
  const set = (p: Partial<ClienteNuevo>) => { setD((x) => ({ ...x, ...p })); setFalla(null) }

  const errores = useMemo(() => erroresClienteNuevo(d), [d])
  const err = (k: keyof ClienteNuevo) => (intentado ? errores[k] ?? false : false)
  const empresa = d.tipoDoc === 'NIT'
  const ciudades = useMemo(() => CIUDADES.filter(([c]) => c.startsWith(d.departamento)).sort(porNombre), [d.departamento])
  // NIT sin dígito de verificación: se muestra el que calcula Siigo.
  const id = identificacion(d.numDoc)
  const dv = empresa && id.length >= 5 && !d.numDoc.includes('-') ? digitoVerificacion(id) : null

  async function crear() {
    if (Object.keys(errores).length) {
      setIntentado(true)
      return
    }
    setCreando(true)
    setFalla(null)
    try {
      const r = await crearClienteSiigo(d)
      onCreado(r.cliente, r.yaExistia)
    } catch (e) {
      setFalla(mensajeError(e))
    } finally {
      setCreando(false)
    }
  }

  return (
    <section aria-labelledby="cliente-nuevo-titulo" className="flex flex-col gap-4 rounded-[14px] border-2 border-oliva/40 bg-marfil/60 p-4 sm:p-5">
      <div className="flex flex-col gap-0.5">
        <h3 id="cliente-nuevo-titulo" className="m-0 text-xl font-bold">Crear cliente en Siigo</h3>
        <p className="m-0 text-[14px] text-cafe-suave">Con estos datos queda creado en Siigo y elegido en el lote. Los marcados como opcionales se pueden dejar vacíos.</p>
      </div>

      <OptionGroup label="Tipo de cliente" options={TIPOS} value={d.tipoDoc} optionLabel={(t) => TIPO_TXT[t]}
        onChange={(t) => set({ tipoDoc: t })} gridClassName="grid-cols-2 sm:max-w-md" />

      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label={empresa ? 'NIT' : 'Número de cédula'} htmlFor="cn-doc" error={err('numDoc')}
          hint={dv ? `Dígito de verificación: ${dv} (lo calcula Siigo).` : empresa ? 'Con o sin dígito de verificación. Ej: 900123456-7' : undefined}>
          <TextInput id="cn-doc" inputMode={empresa ? 'text' : 'numeric'} autoComplete="off" value={d.numDoc} error={err('numDoc')}
            placeholder={empresa ? '900123456-7' : '1094123456'} onChange={(e) => set({ numDoc: e.target.value })} />
        </Field>
        {empresa ? (
          <Field label="Razón social" htmlFor="cn-razon" error={err('razonSocial')}>
            <TextInput id="cn-razon" autoComplete="off" value={d.razonSocial} error={err('razonSocial')}
              onChange={(e) => set({ razonSocial: e.target.value })} />
          </Field>
        ) : (
          <>
            <Field label="Nombres" htmlFor="cn-nombres" error={err('nombres')}>
              <TextInput id="cn-nombres" autoComplete="off" value={d.nombres} error={err('nombres')}
                onChange={(e) => set({ nombres: e.target.value })} />
            </Field>
            <Field label="Apellidos" htmlFor="cn-apellidos" error={err('apellidos')} className="sm:col-start-2">
              <TextInput id="cn-apellidos" autoComplete="off" value={d.apellidos} error={err('apellidos')}
                onChange={(e) => set({ apellidos: e.target.value })} />
            </Field>
          </>
        )}
      </div>

      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label="Celular" htmlFor="cn-celular" error={err('celular')} hint="A este número se envía la remisión por WhatsApp.">
          <CelularInput id="cn-celular" value={d.celular} error={err('celular')} onChange={(v) => set({ celular: v })} />
        </Field>
        <Field label="Correo (opcional)" htmlFor="cn-correo" error={err('correo')} hint="Para la factura electrónica.">
          <TextInput id="cn-correo" type="email" inputMode="email" autoComplete="off" value={d.correo} error={err('correo')}
            onChange={(e) => set({ correo: e.target.value })} />
        </Field>
      </div>

      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label="Dirección" htmlFor="cn-direccion" error={err('direccion')} className="sm:col-span-2">
          <TextInput id="cn-direccion" autoComplete="off" placeholder="Cra 18 # 79A - 42" value={d.direccion} error={err('direccion')}
            onChange={(e) => set({ direccion: e.target.value })} />
        </Field>
        <Field label="Departamento" htmlFor="cn-departamento" error={err('departamento')}>
          <Selector id="cn-departamento" value={d.departamento} error={err('departamento')}
            onChange={(e) => set({ departamento: e.target.value, ciudad: '' })}>
            <option value="">Elige…</option>
            {departamentos.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </Selector>
        </Field>
        <Field label="Ciudad o municipio" htmlFor="cn-ciudad" error={err('ciudad')}>
          <Selector id="cn-ciudad" value={d.ciudad} error={err('ciudad')} disabled={!d.departamento}
            onChange={(e) => set({ ciudad: e.target.value })}>
            <option value="">{d.departamento ? 'Elige…' : 'Primero el departamento'}</option>
            {ciudades.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </Selector>
        </Field>
      </div>

      <details className="rounded-xl border border-crema bg-white px-4 py-3">
        <summary className="min-h-8 cursor-pointer text-[15px] font-semibold">Datos tributarios <span className="font-normal text-cafe-suave">(si no los sabes, deja los que vienen)</span></summary>
        <div className="mt-3 grid items-start gap-4 sm:grid-cols-2">
          <OptionGroup label="¿Responsable de IVA?" options={SI_NO} value={d.responsableIva ? 'Sí' : 'No'}
            onChange={(v) => set({ responsableIva: v === 'Sí' })} gridClassName="grid-cols-2" />
          <Field label="Responsabilidad fiscal" htmlFor="cn-resp">
            <Selector id="cn-resp" value={d.responsabilidad} onChange={(e) => set({ responsabilidad: e.target.value as ResponsabilidadFiscal })}>
              {RESPONSABILIDADES_FISCALES.map((r) => <option key={r.code} value={r.code}>{r.code} · {r.nombre}</option>)}
            </Selector>
          </Field>
        </div>
      </details>

      {intentado && Object.keys(errores).length > 0 && (
        <p className="m-0 text-[15px] font-semibold text-peligro" role="alert">Revisa los campos marcados.</p>
      )}
      {falla && (
        <Alert kind="error" action={onSinSiigo && (
          <Button variant="outline" size="sm" onClick={() => onSinSiigo(d)}>Seguir sin crearlo en Siigo</Button>
        )}>
          {falla} Puedes intentar de nuevo o seguir sin crearlo: en ese caso se crea en Siigo al enviar la cotización.
        </Alert>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" size="lg" onClick={onCancelar} disabled={creando}>Cancelar</Button>
        <Button size="lg" onClick={crear} disabled={creando} className="font-bold">
          {creando ? 'Creando en Siigo…' : 'Crear cliente en Siigo'}
        </Button>
      </div>
    </section>
  )
}

function Selector({ error, className, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { error?: string | false }) {
  return (
    <select aria-invalid={error ? true : undefined} aria-describedby={error && props.id ? `${props.id}-error` : undefined}
      className={cx('h-14 w-full min-w-0 rounded-[10px] bg-white px-3 text-lg disabled:bg-marfil-oscuro',
        error ? 'border-2 border-peligro' : 'border border-arena-oscura focus:border-oliva', className)}
      {...props} />
  )
}
