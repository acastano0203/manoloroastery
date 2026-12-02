import { Field } from '../../../../components/ui/Field'
import { OptionGroup } from '../../../../components/ui/OptionGroup'
import { TextInput } from '../../../../components/ui/TextInput'
import type { RegistroFormApi } from '../../hooks/useRegistroForm'
import { MONEDAS } from '../../types'

/** Moneda de la cotización en Siigo: pesos o dólares (con la tasa de cambio). */
export function CotizacionCampos({ f }: { f: RegistroFormApi }) {
  const { form, set, tocar, errores } = f
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      <OptionGroup label="Moneda" options={MONEDAS} value={form.moneda}
        optionLabel={(v) => (v === 'COP' ? 'Pesos (COP)' : 'Dólares (USD)')}
        onChange={(v) => set(v === 'COP' ? { moneda: v, tasa: '' } : { moneda: v })} gridClassName="grid-cols-2" />
      {form.moneda === 'USD' && (
        <Field label="Tasa de cambio (pesos por dólar)" htmlFor="tasa" error={errores.tasa}
          hint="Los precios siguen en pesos; la cotización va en USD.">
          <div className="relative">
            <TextInput id="tasa" inputMode="decimal" placeholder="Ej: 4.012,50" value={form.tasa} error={errores.tasa} className="pl-8"
              onChange={(e) => { set({ tasa: e.target.value }); tocar('tasa') }} onBlur={() => tocar('tasa')} />
            <span className="pointer-events-none absolute left-4 top-4 text-[17px] text-pizarra-suave">$</span>
          </div>
        </Field>
      )}
    </div>
  )
}
