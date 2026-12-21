import { Field } from '../../../../components/ui/Field'
import { OptionGroup } from '../../../../components/ui/OptionGroup'
import { TextInput } from '../../../../components/ui/TextInput'
import { TIPOS_DOC } from '../../cliente'
import type { RegistroFormApi } from '../../hooks/useRegistroForm'

/**
 * Documento del cliente: siempre se pide, porque la cotización en Siigo va a nombre del cliente (nunca a consumidor
 * final). El correo es opcional.
 */
export function FacturaCampos({ f }: { f: RegistroFormApi }) {
  const { form, set, tocar, errores } = f
  return (
    <div className="grid gap-4 md:grid-cols-[180px_minmax(0,1fr)] app-xl:grid-cols-[180px_minmax(0,1fr)_minmax(0,1fr)]">
      <OptionGroup label="Tipo de documento" options={TIPOS_DOC} value={form.tipoDoc}
        onChange={(v) => set({ tipoDoc: v })} gridClassName="grid-cols-2" />
      <Field label="Número de documento" htmlFor="numdoc" error={errores.numDoc} hint="La cotización en Siigo sale a nombre de este documento.">
        <TextInput id="numdoc" inputMode="numeric" value={form.numDoc} error={errores.numDoc}
          placeholder={form.tipoDoc === 'NIT' ? '900123456-7' : '1020304050'}
          onChange={(e) => set({ numDoc: e.target.value })} onBlur={() => tocar('numDoc')} />
      </Field>
      <Field label="Correo (opcional)" htmlFor="correo" error={errores.correo} className="md:col-span-2 app-xl:col-span-1">
        <TextInput id="correo" type="email" inputMode="email" value={form.correo} error={errores.correo}
          placeholder="nombre@correo.com" onChange={(e) => set({ correo: e.target.value })} onBlur={() => tocar('correo')} />
      </Field>
    </div>
  )
}
