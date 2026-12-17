import { useId } from 'react'
import { FieldError } from '../../../../components/ui/FieldError'
import { cx } from '../../../../lib/cx'
import { kgDeG, parseKgAG } from '../../../../lib/format'
import { MOLIENDAS, type Molienda, type Presentacion, type Registro } from '../../types'

type Opcion = Presentacion | 'Ambos'
const OPCIONES: readonly Opcion[] = ['Grano', 'Molido', 'Ambos']
const NOMBRE: Partial<Record<string, string>> = { Grano: 'En grano', Ambos: 'Grano y molido' }

export interface PresentacionBorrador {
  opcion: Opcion | null
  molienda: Molienda | null
  /** Con «Ambos» se escriben los kilos de uno (tal cual) y el otro es lo que falta para el total. */
  escrito: Presentacion
  kilos: string
}

/** Lo que ya tenía el lote (si se devolvió de etapa). */
export const presentacionDe = (r: Pick<Registro, 'presentacion' | 'molienda' | 'gramosMolido'>): PresentacionBorrador => ({
  opcion: r.gramosMolido ? 'Ambos' : r.presentacion, molienda: r.molienda,
  escrito: 'Molido', kilos: r.gramosMolido ? kgDeG(r.gramosMolido) : '',
})

/** Gramos en grano y molidos. null si falta el total, o si lo escrito no deja algo para cada uno. */
function repartir(v: PresentacionBorrador, total: number | null): Record<Presentacion, number> | null {
  const g = parseKgAG(v.kilos)
  if (total === null || g === null || isNaN(g) || g <= 0 || g >= total) return null
  return v.escrito === 'Molido' ? { Molido: g, Grano: total - g } : { Grano: g, Molido: total - g }
}

/** Lo que se guarda. Llamar solo si validarPresentacion no dio error. */
export function datosPresentacion(v: PresentacionBorrador, total: number | null) {
  const molido = v.opcion !== 'Grano'
  return {
    presentacion: (molido ? 'Molido' : 'Grano') as Presentacion,
    molienda: molido ? v.molienda : null,
    gramosMolido: v.opcion === 'Ambos' ? repartir(v, total)!.Molido : null,
  }
}

/** Error de la presentación, o undefined si está bien. Molido pide la molienda; «Ambos», los kilos de cada uno. */
export function validarPresentacion(v: PresentacionBorrador, total: number | null): string | undefined {
  if (!v.opcion) return 'Pregunta si lo quiere en grano o molido.'
  if (v.opcion === 'Ambos' && !repartir(v, total)) {
    if (total === null) return 'Primero escribe el peso del café tostado.'
    const g = parseKgAG(v.kilos)
    if (g === null) return 'Escribe cuántos kilos van en grano o molidos.'
    if (isNaN(g) || g <= 0) return 'Solo números mayores que 0. Ej: 2,5'
    return `Debe ser menos que el total empacado (${kgDeG(total)} kg). Si todo va igual, elige «En grano» o «Molido».`
  }
  if (v.opcion !== 'Grano' && !v.molienda) return 'Elige la molienda.'
  return undefined
}

interface Props {
  valores: PresentacionBorrador
  cambiar: (v: PresentacionBorrador) => void
  /** Gramos empacados: lo tostado menos el sobrante. null si aún no se ha pesado. */
  total: number | null
  error?: string | false
}

/** ¿En grano, molido o los dos? Con los dos, cuántos kilos de cada uno. Si hay molido, qué tan fino. */
export function PresentacionCampos({ valores: v, cambiar, total, error }: Props) {
  const id = useId()
  const partes = repartir(v, total)
  const kilosDe = (p: Presentacion) => (p === v.escrito ? v.kilos : partes ? kgDeG(partes[p]) : '')
  return (
    <div className="flex flex-col gap-3 rounded-[14px] border-2 border-verde-salvia bg-panel p-4 sm:p-5">
      <span id={`${id}-p`} className="text-lg font-bold text-esmeralda-oscuro">¿El café va en grano o molido?</span>
      <Botones etiqueta={`${id}-p`} opciones={OPCIONES} valor={v.opcion} grande
        onElegir={(o) => cambiar({ ...v, opcion: o, molienda: o === 'Grano' ? null : v.molienda })} />
      {v.opcion === 'Ambos' && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            {(['Grano', 'Molido'] as const).map((p) => (
              <div key={p} className="flex min-w-0 flex-col gap-1.5">
                <label htmlFor={`${id}-${p}`} className="text-[15px] font-semibold">{p === 'Grano' ? 'Kilos en grano' : 'Kilos molidos'}</label>
                <div className="relative">
                  <input id={`${id}-${p}`} inputMode="decimal" autoComplete="off" placeholder="0" value={kilosDe(p)}
                    onChange={(e) => cambiar({ ...v, escrito: p, kilos: e.target.value })}
                    className="h-14 w-full rounded-xl border-2 border-verde-salvia bg-white pl-3.5 pr-11 text-2xl font-bold tabular-nums focus:border-esmeralda" />
                  <span className="pointer-events-none absolute right-3.5 top-3.5 text-lg font-semibold text-pizarra-suave">kg</span>
                </div>
              </div>
            ))}
          </div>
          <p className="m-0 text-[14px] text-pizarra tabular-nums" aria-live="polite">
            {total === null
              ? 'Primero escribe el peso del café tostado, arriba.'
              : partes
                ? <>{kgDeG(partes.Grano)} kg en grano + {kgDeG(partes.Molido)} kg molido = <strong>{kgDeG(total)} kg empacados</strong></>
                : <>Total empacado: <strong>{kgDeG(total)} kg</strong>. Escribe uno y el otro se completa solo.</>}
          </p>
        </>
      )}
      {v.opcion && v.opcion !== 'Grano' && (
        <>
          <span id={`${id}-m`} className="text-[15px] font-semibold">Molienda</span>
          <Botones etiqueta={`${id}-m`} opciones={MOLIENDAS} valor={v.molienda} onElegir={(m) => cambiar({ ...v, molienda: m })} />
        </>
      )}
      {error && <FieldError>{error}</FieldError>}
    </div>
  )
}

interface BotonesProps<T extends string> {
  etiqueta: string
  opciones: readonly T[]
  valor: T | null
  onElegir: (v: T) => void
  grande?: boolean
}

function Botones<T extends string>({ etiqueta, opciones, valor, onElegir, grande }: BotonesProps<T>) {
  return (
    <div role="group" aria-labelledby={etiqueta} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}>
      {opciones.map((o) => (
        <button key={o} type="button" aria-pressed={valor === o} onClick={() => onElegir(o)}
          className={cx('rounded-xl border-2 px-1 font-bold leading-tight', grande ? 'h-16 text-base sm:text-lg' : 'h-12 text-[15px]',
            valor === o ? 'border-esmeralda bg-esmeralda text-white' : 'border-linea-oscuro bg-white text-pizarra hover:bg-rocio-claro')}>
          {NOMBRE[o] ?? o}
        </button>
      ))}
    </div>
  )
}
