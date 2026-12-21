import { Field } from '../../../../components/ui/Field'
import { FieldError } from '../../../../components/ui/FieldError'
import { OptionGroup } from '../../../../components/ui/OptionGroup'
import { TextInput } from '../../../../components/ui/TextInput'
import type { RegistroFormApi } from '../../hooks/useRegistroForm'
import { PAGOS, PROCESOS } from '../../types'
import { parseG, parseKg, parseKgAG } from '../../../../lib/format'
import { pasaPorTrilla } from '../../etapas'
import { GramosInput } from './GramosInput'
import { Merma } from './Merma'
import { SobranteTrillaInput } from './SobranteTrillaInput'

/** Forma de pago del lote. */
export function PagoCampos({ f }: { f: RegistroFormApi }) {
  const { form, set, errores } = f
  return (
    <div className="flex flex-col gap-2">
      <OptionGroup label="Forma de pago" options={PAGOS} value={form.pago}
        onChange={(v) => set({ pago: v })} gridClassName="grid-cols-2 sm:grid-cols-3" />
      {errores.pago && <FieldError>{errores.pago}</FieldError>}
    </div>
  )
}

const unidad = 'pointer-events-none absolute right-4 top-4 text-[17px] text-cafe-suave'

/** Según la etapa del lote: el café recibido (en Recibido) o el peso en almendra (en Tostado). */
export function CafeCampos({ f }: { f: RegistroFormApi }) {
  const { form, set, tocar, errores, cobro, avisoCantidad, pideGramos } = f
  return (
    <>
      {f.editaRecepcion && (
      <div className="flex flex-col gap-5">
        <OptionGroup label="Proceso" options={PROCESOS} value={form.proceso}
          onChange={(v) => set({ proceso: v })} gridClassName="grid-cols-2 sm:grid-cols-3" />
        <div className="grid items-start gap-4 sm:grid-cols-3">
        <Field label="Kilos recibidos" htmlFor="kilos" error={errores.kilos}>
          <div className="relative">
            <TextInput id="kilos" inputMode="decimal" placeholder="0" value={form.kilos} error={errores.kilos} className="pr-12"
              onChange={(e) => { set({ kilos: e.target.value }); tocar('kilos') }} onBlur={() => tocar('kilos')} />
            <span className={unidad}>kg</span>
          </div>
        </Field>
        <Field label="Humedad (opcional)" htmlFor="humedad" error={errores.humedad}>
          <div className="relative">
            <TextInput id="humedad" inputMode="decimal" placeholder="Ej: 11,5" value={form.humedad} error={errores.humedad} className="pr-12"
              onChange={(e) => { set({ humedad: e.target.value }); tocar('humedad') }} onBlur={() => tocar('humedad')} />
            <span className={unidad}>%</span>
          </div>
        </Field>
        <Field label="Densidad (opcional)" htmlFor="densidad" error={errores.densidad}>
          <div className="relative">
            <TextInput id="densidad" inputMode="decimal" placeholder="Ej: 700" value={form.densidad} error={errores.densidad} className="pr-14"
              onChange={(e) => { set({ densidad: e.target.value }); tocar('densidad') }} onBlur={() => tocar('densidad')} />
            <span className={unidad}>g/L</span>
          </div>
        </Field>
        </div>
      </div>
      )}

      {pideGramos && (
        <GramosInput id="gramos" value={form.gramos} error={errores.gramos} aviso={avisoCantidad} librasTxt={cobro?.librasTxt}
          onChange={(v) => { set({ gramos: v }); tocar('gramos') }} onBlur={() => tocar('gramos')}>
          {pasaPorTrilla({ llegada: f.llegada }) && (
            <SobranteTrillaInput id="gramosSobranteTrilla" value={form.gramosSobranteTrilla} error={errores.gramosSobranteTrilla}
              onChange={(v) => { set({ gramosSobranteTrilla: v }); tocar('gramosSobranteTrilla') }} onBlur={() => tocar('gramosSobranteTrilla')} />
          )}
          <Merma r={{ kilos: parseKg(form.kilos) ?? 0, gramos: parseKgAG(form.gramos), llegada: f.llegada, proceso: form.proceso,
            gramosSobranteTrilla: parseG(form.gramosSobranteTrilla) || null }} />
        </GramosInput>
      )}
    </>
  )
}
