import { Link } from 'react-router-dom'
import { Button } from '../../../../components/ui/Button'
import { Icon } from '../../../../components/ui/Icon'
import type { CampoForm } from '../../formulario'
import type { RegistroFormApi } from '../../hooks/useRegistroForm'
import { IvaDesglose } from '../IvaDesglose'

const NOMBRE: Record<CampoForm, string> = {
  codigo: 'Nombre del lote', cliente: 'Cliente', celular: 'Celular', numDoc: 'Documento', correo: 'Correo', pago: 'Forma de pago',
  tasa: 'Tasa de cambio', kilos: 'Kilos recibidos', humedad: 'Humedad', densidad: 'Densidad', gramos: 'Peso en almendra', gramosSobranteTrilla: 'Sobrante de trilla',
  gramosTostado: 'Peso tostado', gramosSobrante: 'Café sobrante',
}
const SECCION: Record<CampoForm, string> = {
  codigo: 'sec-lote', cliente: 'sec-cliente', celular: 'sec-cliente', numDoc: 'sec-cliente', correo: 'sec-cliente',
  pago: 'sec-cobro', tasa: 'sec-cobro', kilos: 'sec-cafe', humedad: 'sec-cafe', densidad: 'sec-cafe', gramos: 'sec-cafe', gramosSobranteTrilla: 'sec-cafe',
  gramosTostado: 'sec-bolsas', gramosSobrante: 'sec-bolsas',
}
const CAMPO: Partial<Record<CampoForm, string>> = { numDoc: 'numdoc' }

/** Lleva al campo pendiente (o a su sección) y lo marca para que se vea el error. */
function irA(k: CampoForm, tocar: (k: CampoForm) => void) {
  tocar(k)
  const campo = document.getElementById(CAMPO[k] ?? k) ?? (k === 'cliente' ? document.getElementById('buscar-cliente') : null)
  const destino = campo ?? document.getElementById(SECCION[k])
  destino?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  if (campo instanceof HTMLElement) campo.focus({ preventScroll: true })
}

function Fila({ label, valor, formula }: { label: string; valor: string; formula?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <div className="flex min-w-0 flex-col">
        <span className="text-sm text-cafe-suave">{label}</span>
        {formula && <span className="truncate text-[12px] text-cafe-suave/80">{formula}</span>}
      </div>
      <span className="shrink-0 font-semibold tabular-nums">{valor}</span>
    </div>
  )
}

/** Columna derecha en escritorio: resumen del lote, lo que falta y el botón de guardar. Siempre a la vista. */
export function ResumenLateral({ f }: { f: RegistroFormApi }) {
  const { form, cobro: c, faltan, formMsg, guardando, guardar, guardarTxt, tocar } = f
  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Resumen del lote" className="flex flex-col gap-4 rounded-2xl border border-crema bg-white p-5 shadow-[0_1px_2px_rgba(42,31,26,0.04)]">
        <h2 className="m-0 text-[15px] font-bold uppercase tracking-wide text-cafe-suave">Resumen</h2>
        <div className="flex flex-col gap-2.5">
          <Fila label="Cliente" valor={form.cliente.trim() || '—'} />
          <Fila label="Lote" valor={form.codigo.trim() || (f.existente?.codigo ?? 'Consecutivo')} />
          <Fila label="Forma de pago" valor={form.pago ?? '—'} />
          {f.editaRecepcion && <Fila label={form.proceso} valor={form.kilos.trim() ? `${form.kilos.trim()} kg` : '—'} />}
        </div>

        {f.conCobro ? (
          <div className="flex flex-col gap-2.5 border-t border-crema pt-4">
            <Fila label="Libras" valor={c?.librasTxt ?? '—'} formula={c?.fLibras} />
            <Fila label="Tostión" valor={c?.tostionTxt ?? '—'} formula={c?.fTostion} />
            <Fila label="Bolsas y drips" valor={c?.bolsasTxt ?? '—'} formula={c?.fBolsas} />
            <div className="mt-1 flex flex-col rounded-xl bg-panel px-4 py-3">
              <span className="text-sm font-semibold text-cafe-suave">Total a cobrar</span>
              <span className="text-[34px] font-bold leading-tight text-oliva-oscuro tabular-nums">{c?.totalTxt ?? '—'}</span>
              <IvaDesglose iva={f.iva} totalUsd={f.totalUsd} compacto />
            </div>
          </div>
        ) : (
          <p className="m-0 border-t border-crema pt-4 text-sm text-cafe-suave">
            El cobro se estima al tostar con el peso en almendra y queda con el peso tostado al empacar, más las bolsas y drips.
          </p>
        )}
      </section>

      <div className="flex flex-col gap-3 rounded-2xl border border-crema bg-white p-5">
        {faltan.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-cafe">Para guardar falta:</span>
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {faltan.map((k) => (
                <li key={k}>
                  <button type="button" onClick={() => irA(k, tocar)}
                    className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[13px] font-semibold text-amber-900 hover:bg-amber-100">
                    {NOMBRE[k]}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="m-0 flex items-center gap-1.5 text-sm font-semibold text-oliva-oscuro"><Icon name="check" size={18} />Todo listo para guardar</p>
        )}
        {formMsg && <div role="status" className="rounded-lg bg-red-100 px-3 py-2 text-center text-[15px] font-semibold text-red-800">{formMsg}</div>}
        <Button size="xl" onClick={() => void guardar()} disabled={guardando} className="w-full font-bold">
          {guardando ? 'Guardando…' : guardarTxt}
        </Button>
        <Link to={f.existente ? `/registros/${f.existente.id}` : '/'}
          className="text-center text-[15px] font-semibold text-cafe-suave no-underline hover:text-tinta">
          Cancelar
        </Link>
      </div>
    </div>
  )
}
