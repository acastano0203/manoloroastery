import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../../../components/ui/Icon'
import { dec } from '../../../lib/format'
import { COLORES } from '../colores'
import { mmss } from '../utils'
import { DibujoCurva, escalaCurva, Leyendas, VW, type DatosCurva } from './CurvaGrafica'

const ZOOMS = [1, 1.5, 2, 2.5, 3]
const boton = 'inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-arena-oscura bg-white text-cafe disabled:opacity-40'

/** La curva a pantalla completa: se acerca con los botones, se mueve con el dedo y sigue la última lectura mientras se tuesta. */
export function GraficaAmpliada({ onCerrar, ...datos }: DatosCurva & { onCerrar: () => void }) {
  const { lecturas, minutos } = datos
  const id = useId()
  const [zoom, setZoom] = useState(1)
  const [tocada, setTocada] = useState<string | null>(null)
  const marco = useRef<HTMLDivElement>(null)

  const ultima = lecturas[lecturas.length - 1]
  const foco = lecturas.find((l) => l.id === tocada) ?? null
  const vista = foco ?? ultima

  const cerrar = useRef(onCerrar)
  useEffect(() => { cerrar.current = onCerrar })
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar.current() }
    document.addEventListener('keydown', tecla)
    // La página de atrás no se mueve mientras la gráfica está abierta.
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', tecla)
      document.body.style.overflow = antes
    }
  }, [])

  function centrar(l: typeof vista | undefined) {
    const m = marco.current
    if (!m || !l) return
    const { X, Y, alto } = escalaCurva(lecturas, minutos)
    m.scrollLeft = (X(l.segundo) / VW) * m.scrollWidth - m.clientWidth / 2
    if (l.tempGrano !== null) m.scrollTop = (Y(l.tempGrano) / alto) * m.scrollHeight - m.clientHeight / 2
  }
  // Al acercar o alejar se queda en el minuto que se está viendo.
  useLayoutEffect(() => centrar(vista), [zoom])
  // Con cada lectura nueva vuelve al final de la curva.
  useLayoutEffect(() => { setTocada(null); centrar(ultima) }, [ultima?.id])

  const paso = ZOOMS.indexOf(zoom)
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby={id} className="fixed inset-0 z-40 flex flex-col bg-white">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-crema px-3 py-2">
        <h2 id={id} className="m-0 text-lg font-bold">Curva de temperatura</h2>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Alejar" disabled={paso === 0} onClick={() => setZoom(ZOOMS[paso - 1])} className={boton}><Icon name="menos" /></button>
          <button type="button" aria-label="Acercar" disabled={paso === ZOOMS.length - 1} onClick={() => setZoom(ZOOMS[paso + 1])} className={boton}><Icon name="mas" /></button>
          <button type="button" aria-label="Cerrar" autoFocus onClick={onCerrar} className={boton}><Icon name="cerrar" /></button>
        </div>
        <Leyendas />
      </div>

      <div ref={marco} className="min-h-0 flex-1 overflow-auto overscroll-contain">
        <div data-testid="lienzo" className="mx-auto" style={{ width: `${zoom * 900}px` }}>
          <DibujoCurva {...datos} foco={foco} onFoco={(l) => setTocada(l?.id ?? null)} ampliada />
        </div>
      </div>

      {vista && (
        <div role="status" className="grid grid-cols-4 gap-2 border-t border-crema px-3 py-2 tabular-nums">
          <Dato k={foco ? 'Minuto' : 'Última'} v={mmss(vista.segundo)} />
          <Dato k="Grano" color={COLORES.grano.hex} v={vista.tempGrano === null ? '—' : `${dec(vista.tempGrano, 1)} °C`} />
          <Dato k="Aire" color={COLORES.aire.hex} v={vista.aire === null ? '—' : `${vista.aire} %`} />
          <Dato k="Llama" color={COLORES.llama.hex} v={vista.llama === null ? '—' : `${vista.llama} %`} />
        </div>
      )}
    </div>, document.body)
}

function Dato({ k, v, color }: { k: string; v: string; color?: string }) {
  return (
    <div className="flex flex-col">
      <span className="flex items-center gap-1.5 text-sm text-cafe-suave">
        {color && <span className="h-2 w-2 rounded-full" style={{ background: color }} />}{k}
      </span>
      <span className="whitespace-nowrap text-lg font-bold">{v}</span>
    </div>
  )
}
