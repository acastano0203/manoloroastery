import { useId, useState } from 'react'
import { Button } from '../../../../components/ui/Button'
import { FieldError } from '../../../../components/ui/FieldError'
import { Icon } from '../../../../components/ui/Icon'
import { cx } from '../../../../lib/cx'
import { kgDeG, parseKgAG } from '../../../../lib/format'
import { MOLIENDAS, type Molienda, type Presentacion, type Registro } from '../../types'
import { gramosEnGrano } from '../../utils'

const TIPOS: readonly Presentacion[] = ['Molido', 'Grano']
const nombreTipo = (t: string) => (t === 'Grano' ? 'En grano' : t)

export interface PresentacionBorrador {
  /** Gramos ya agregados de cada uno. */
  partes: Record<Presentacion, number>
  molienda: Molienda | null
  /** Lo que se está por agregar: cuál y los kilos, tal cual se escriben. */
  tipo: Presentacion | null
  kilos: string
}

/** Lo que ya tenía el lote (si se devolvió de etapa). */
export function presentacionDe(r: Pick<Registro, 'presentacion' | 'molienda' | 'gramosMolido' | 'gramosTostado' | 'gramosSobrante'>): PresentacionBorrador {
  const empacado = r.presentacion ? gramosEnGrano({ ...r, gramosMolido: 0 }) : 0
  const molido = r.gramosMolido ?? (r.presentacion === 'Molido' ? empacado : 0)
  return { partes: { Molido: molido, Grano: Math.max(0, empacado - molido) }, molienda: r.molienda, tipo: null, kilos: '' }
}

const sumar = (v: PresentacionBorrador) => v.partes.Grano + v.partes.Molido

/** Lo que se guarda. Llamar solo si validarPresentacion no dio error. */
export function datosPresentacion({ partes, molienda }: PresentacionBorrador) {
  return {
    presentacion: (partes.Molido ? 'Molido' : 'Grano') as Presentacion,
    molienda: partes.Molido ? molienda : null,
    // Solo si va de los dos: si todo va igual, basta con «presentacion».
    gramosMolido: partes.Molido && partes.Grano ? partes.Molido : null,
  }
}

/** Error del reparto, o undefined si lo agregado suma justo lo empacado (total, en gramos). */
export function validarPresentacion(v: PresentacionBorrador, total: number | null): string | undefined {
  if (total === null) return 'Primero escribe el peso del café tostado.'
  if (v.kilos.trim()) return 'Toca «Agregar» para sumar los kilos que escribiste, o bórralos.'
  const suma = sumar(v)
  if (!suma) return 'Agrega cuántos kilos van molidos y cuántos en grano.'
  if (suma < total) return `Falta agregar ${kgDeG(total - suma)} kg. Si no cupieron en las bolsas, escríbelos en «Sobrante sin empacar».`
  if (suma > total) return `Agregaste ${kgDeG(suma)} kg y lo empacado son ${kgDeG(total)} kg. Quita uno o corrige los kilos.`
  return undefined
}

interface Props {
  valores: PresentacionBorrador
  cambiar: (v: PresentacionBorrador) => void
  /** Gramos empacados: lo tostado menos el sobrante. null si aún no se ha pesado. */
  total: number | null
  error?: string | false
}

/** Cuánto va molido y cuánto en grano: se elige uno, se escriben los kilos y se agrega. Debajo, lo agregado y lo que falta. */
export function PresentacionCampos({ valores: v, cambiar, total, error }: Props) {
  const id = useId()
  const [errorAgregar, setErrorAgregar] = useState<string | null>(null)
  const suma = sumar(v)
  const falta = total === null ? null : total - suma
  const agregados = TIPOS.filter((t) => v.partes[t] > 0)
  const mensaje = errorAgregar ?? error

  const editar = (p: Partial<PresentacionBorrador>) => {
    setErrorAgregar(null)
    cambiar({ ...v, ...p })
  }

  function agregar(g: number | null) {
    if (falta === null) return setErrorAgregar('Primero escribe el peso del café tostado, arriba.')
    if (!v.tipo) return setErrorAgregar('Elige si va molido o en grano.')
    if (v.tipo === 'Molido' && !v.molienda) return setErrorAgregar('Elige la molienda.')
    if (g === null) return setErrorAgregar('Escribe los kilos.')
    if (isNaN(g) || g <= 0) return setErrorAgregar('Solo números mayores que 0. Ej: 2,5')
    if (g > falta) return setErrorAgregar(falta > 0 ? `Solo faltan ${kgDeG(falta)} kg por agregar.` : 'Ya está agregado todo el café empacado.')
    // Si ya había de ese, se suman. Queda marcado el otro, que es lo que sigue.
    editar({ partes: { ...v.partes, [v.tipo]: v.partes[v.tipo] + g }, kilos: '', tipo: v.tipo === 'Molido' ? 'Grano' : 'Molido' })
  }

  return (
    <section aria-label="Molido y en grano" className="flex flex-col gap-3 rounded-[14px] border-2 border-verde-salvia bg-panel p-4 sm:p-5">
      <span id={`${id}-p`} className="text-lg font-bold text-esmeralda-oscuro">¿Cuánto va molido y cuánto en grano?</span>

      {agregados.length > 0 && (
        <ul aria-label="Agregado" className="m-0 flex list-none flex-col gap-2 p-0">
          {agregados.map((t) => (
            <li key={t} className="flex items-center gap-3 rounded-xl border border-linea bg-white py-1.5 pl-4 pr-1.5">
              <span className="min-w-0 flex-1 text-[17px] font-semibold">
                {nombreTipo(t)}{t === 'Molido' && v.molienda && <span className="font-normal text-pizarra-suave"> · {v.molienda}</span>}
              </span>
              <KilosEditables etiqueta={`Editar kilos ${t === 'Grano' ? 'en grano' : 'molidos'}`} gramos={v.partes[t]}
                cambiar={(g) => editar({ partes: { ...v.partes, [t]: g } })} />
              <button type="button" aria-label={`Quitar ${nombreTipo(t).toLowerCase()}`}
                onClick={() => editar({ partes: { ...v.partes, [t]: 0 }, tipo: t })}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-peligro hover:bg-red-50">
                <Icon name="eliminar" size={20} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {total !== null && suma > 0 && (
        <p aria-live="polite" className={cx('m-0 flex items-center gap-1.5 text-[15px] font-semibold tabular-nums', falta === 0 ? 'text-esmeralda-oscuro' : 'text-amber-800')}>
          {falta === 0 && <Icon name="check" size={18} />}
          {kgDeG(suma)} de {kgDeG(total)} kg{falta === 0 ? ': está completo' : falta! > 0 ? ` · faltan ${kgDeG(falta!)} kg` : ` · sobran ${kgDeG(-falta!)} kg`}
        </p>
      )}

      {(falta === null || falta > 0) && (
        <>
          <Botones etiqueta={`${id}-p`} opciones={TIPOS} valor={v.tipo} grande onElegir={(t) => editar({ tipo: t })} />
          {v.tipo === 'Molido' && (
            <>
              <span id={`${id}-m`} className="text-[15px] font-semibold">Molienda</span>
              <Botones etiqueta={`${id}-m`} opciones={MOLIENDAS} valor={v.molienda} onElegir={(m) => editar({ molienda: m })} />
            </>
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-k`} className="text-[15px] font-semibold">
              {v.tipo ? `Kilos ${v.tipo === 'Grano' ? 'en grano' : 'molidos'}` : 'Kilos'}
            </label>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <input id={`${id}-k`} inputMode="decimal" autoComplete="off" placeholder="0" value={v.kilos}
                  onChange={(e) => editar({ kilos: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar(parseKgAG(v.kilos)) } }}
                  className="h-14 w-full rounded-xl border-2 border-verde-salvia bg-white pl-4 pr-12 text-2xl font-bold tabular-nums focus:border-esmeralda" />
                <span className="pointer-events-none absolute right-4 top-3.5 text-lg font-semibold text-pizarra-suave">kg</span>
              </div>
              <Button size="lg" className="shrink-0" onClick={() => agregar(parseKgAG(v.kilos))}>
                <Icon name="mas" size={20} />
                Agregar
              </Button>
            </div>
          </div>
          {falta !== null && v.tipo && !v.kilos.trim() && (
            <button type="button" onClick={() => agregar(falta)}
              className="min-h-11 self-start text-left text-[15px] font-semibold text-esmeralda-oscuro underline underline-offset-2">
              {suma ? `Agregar los ${kgDeG(falta)} kg que faltan` : `Agregar todo (${kgDeG(falta)} kg)`} {v.tipo === 'Grano' ? 'en grano' : 'molido'}
            </button>
          )}
        </>
      )}
      {mensaje && <FieldError>{mensaje}</FieldError>}
    </section>
  )
}

/** Kilos de una línea ya agregada. Vacío o no válido no se guarda: al salir vuelve lo que había. */
function KilosEditables({ etiqueta, gramos, cambiar }: { etiqueta: string; gramos: number; cambiar: (g: number) => void }) {
  const [texto, setTexto] = useState<string | null>(null)
  return (
    <span className="relative w-[116px] shrink-0">
      <input aria-label={etiqueta} inputMode="decimal" autoComplete="off" value={texto ?? kgDeG(gramos)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setTexto(e.target.value)
          const g = parseKgAG(e.target.value)
          if (g !== null && g > 0) cambiar(g)
        }}
        onBlur={() => setTexto(null)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
        className="h-11 w-full rounded-lg border border-verde-salvia bg-white pl-2 pr-9 text-right text-xl font-bold tabular-nums focus:border-esmeralda" />
      <span className="pointer-events-none absolute right-2.5 top-2.5 font-semibold text-pizarra-suave">kg</span>
    </span>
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
          className={cx('rounded-xl border-2 font-bold', grande ? 'h-14 text-lg' : 'h-12 text-[15px]',
            valor === o ? 'border-esmeralda bg-esmeralda text-white' : 'border-linea-oscuro bg-white text-pizarra hover:bg-rocio-claro')}>
          {nombreTipo(o)}
        </button>
      ))}
    </div>
  )
}
