import { useEffect, useRef, useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { cx } from '../../../lib/cx'
import { money } from '../../../lib/format'
import { colorSabor, recorte } from '../sabores'
import type { ItemPedido, ProductoCatalogo } from '../types'
import { tamanoInicial, tamanoTxt, tamanosVenta } from '../utils'

const FRASE = 'Café de Pereira, listo para tu taza'

interface Props {
  /** null: todavía cargando. */
  catalogo: ProductoCatalogo[] | null
  onAgregar: (i: ItemPedido) => void
  onVerTodos: () => void
}

/** Portada de la vitrina: pasa sola por cada café, con el color de su sabor. */
export function CarruselSabores({ catalogo, onAgregar, onVerTodos }: Props) {
  const cafes = (catalogo ?? []).filter((p) => tamanosVenta(p).length > 0)
  const n = cafes.length
  const [{ actual, anterior }, setPaso] = useState({ actual: 0, anterior: -1 })
  const [pausado, setPausado] = useState(false)
  // Primero carga la foto que se ve; las demás, después.
  const [listo, setListo] = useState(false)
  const [agregado, setAgregado] = useState(0)
  const toque = useRef<{ x: number; y: number } | null>(null)

  const ir = (i: number) => setPaso((s) => (i === s.actual ? s : { actual: i, anterior: s.actual }))
  const mover = (d: number) => setPaso((s) => ({ actual: (s.actual + d + n) % n, anterior: s.actual }))

  useEffect(() => {
    if (!agregado) return
    const t = setTimeout(() => setAgregado(0), 2000)
    return () => clearTimeout(t)
  }, [agregado])

  const p = cafes[actual]
  const gramos = p ? tamanoInicial(p) : 0

  return (
    <section aria-roledescription="carrusel" aria-label="Nuestros sabores"
      style={{ backgroundColor: p ? colorSabor(p) : '#C5E3C4' }}
      className="carrusel relative isolate -mt-[76px] flex flex-col overflow-hidden pt-[76px] transition-[background-color] duration-1000 ease-out md:min-h-[min(780px,94svh)]"
      onTouchStart={(e) => { toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }}
      onTouchEnd={(e) => {
        if (!toque.current || n < 2) return
        const dx = e.changedTouches[0].clientX - toque.current.x, dy = e.changedTouches[0].clientY - toque.current.y
        toque.current = null
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) mover(dx < 0 ? 1 : -1)
      }}>
      {/* Luz de mañana y sombra de hojas de cafeto. */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_68%_42%,rgba(255,255,255,0.85),rgba(255,255,255,0)_58%)]" />
      <Rama className="hojas absolute -right-16 -top-24 -z-10 w-[430px] text-verde-botella/20 md:w-[720px]" />
      <Rama className="hojas hojas-b absolute -bottom-40 -left-40 -z-10 w-[380px] text-verde-botella/[0.13] md:w-[620px]" />

      <div className="mx-auto grid w-full max-w-[1280px] flex-1 items-center px-4 sm:px-6 md:grid-cols-2 md:gap-8 lg:px-8">
        <div className="carrusel-texto flex flex-col gap-4 pb-2 md:gap-6 md:py-10">
          {/* Con cafés, la frase se ve encima de cada nombre. */}
          <h1 className={catalogo && !n ? 'm-0 max-w-[14ch] py-16 text-[44px] font-bold leading-[1.05] text-verde-botella sm:text-[64px]' : 'sr-only'}>{FRASE}</h1>

          {/* Todos los textos ocupan el mismo lugar: la altura no salta al cambiar. */}
          <div className="grid min-h-[130px] md:min-h-[260px]">
            {cafes.map((c, i) => {
              const activo = i === actual
              return (
                <div key={c.slug} role="group" aria-roledescription="café" aria-label={`${i + 1} de ${n}: ${c.nombre}`} aria-hidden={!activo}
                  className={cx('col-start-1 row-start-1 flex flex-col justify-end gap-2 transition-[opacity,visibility]', activo ? 'visible opacity-100 duration-500' : 'invisible opacity-0 duration-200')}>
                  <p aria-hidden="true" className="m-0 font-display text-[16px] font-bold text-verde-botella sm:text-[19px]">{FRASE}</p>
                  <h2 className={cx('m-0 max-w-[11ch] text-[38px] font-bold leading-[0.98] tracking-[-0.02em] text-bosque sm:text-[60px] lg:text-[76px]', activo && 'motion-safe:animate-sabor')}>
                    {c.nombre}
                  </h2>
                  <p className={cx('m-0 max-w-[34ch] text-[17px] leading-snug text-verde-botella sm:text-[21px]', activo && 'motion-safe:animate-sabor [animation-delay:90ms]')}>{c.notas}</p>
                </div>
              )
            })}
          </div>

          {p && (
            <div className="flex flex-col gap-3 md:gap-4">
              <p className="m-0 flex flex-wrap items-baseline gap-x-3 text-verde-botella">
                <span className="font-display text-[28px] font-bold tabular-nums text-bosque">{p.precios[String(gramos)] ? money(p.precios[String(gramos)]) : 'Por cotizar'}</span>
                <span className="text-[16px]">Bolsa de {tamanoTxt(gramos)}, en grano</span>
              </p>
              <div className="flex flex-wrap gap-3">
                <Button size="xl" className="w-full min-[480px]:w-auto min-[480px]:min-w-[210px] rounded-full px-7 font-bold shadow-[0_10px_24px_-8px_rgba(11,94,66,0.55)] motion-safe:active:scale-[0.98]"
                  aria-label={`Agregar una bolsa de ${p.nombre}, ${tamanoTxt(gramos)} en grano`}
                  onClick={() => {
                    onAgregar({ tipo: 'Café tostado', producto: p.slug, nombre: p.nombre, gramos, presentacion: 'Grano', cantidad: 1 })
                    setAgregado((v) => v + 1)
                    setPausado(true)
                  }}>
                  <Icon name={agregado ? 'check' : 'bolsa'} size={21} />
                  {agregado ? 'Agregado' : 'Lo quiero'}
                </Button>
                <button type="button" onClick={onVerTodos}
                  className="hidden min-h-14 md:inline-flex items-center gap-2 rounded-full px-5 text-[17px] font-semibold text-verde-botella transition-colors hover:bg-white/50">
                  Ver todos los cafés
                  <Icon name="abajo" size={19} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* La bolsa */}
        <div aria-hidden="true" className="relative order-first h-[min(300px,35svh)] md:order-none md:h-full md:min-h-[520px]">
          {cafes.map((c, i) => {
            const activo = i === actual
            if (!activo && !listo) return null
            const foto = recorte(c)
            return (
              <div key={c.slug}
                className={cx('absolute inset-0 flex items-center justify-center transition-[opacity,transform] ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transform-none',
                  activo ? 'opacity-100 duration-[900ms]' : 'opacity-0 duration-500',
                  !activo && (i === anterior ? '-translate-x-1/3 -rotate-12' : 'translate-x-1/3 rotate-12'))}>
                <div className="relative flex h-[92%] items-center justify-center md:h-[min(560px,78%)]">
                  <div className="sombra absolute -bottom-2 left-1/2 h-7 w-[80%] -translate-x-1/2 rounded-[50%] bg-bosque/45 blur-xl" />
                  <img src={foto ?? c.imagen} alt="" onLoad={() => setListo(true)} onError={() => setListo(true)}
                    className={cx('flotar relative max-w-[78vw] object-contain md:max-w-[min(440px,40vw)]', foto ? (c.slug === 'caturro' ? 'h-[72%]' : 'h-full') : 'h-full rounded-[28px]')} />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {n > 1 && (
        <div className="mx-auto flex w-full max-w-[1280px] items-center gap-2 px-4 pb-3 sm:px-6 md:pb-6 lg:px-8">
          <button type="button" onClick={() => setPausado((v) => !v)} aria-label={pausado ? 'Reanudar el carrusel' : 'Pausar el carrusel'}
            className="-ml-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-verde-botella hover:bg-white/50 motion-reduce:hidden">
            <Icon name={pausado ? 'reproducir' : 'pausa'} size={20} />
          </button>
          <div className="flex min-w-0 flex-1 gap-1.5 md:gap-3">
            {cafes.map((c, i) => (
              <button key={c.slug} type="button" aria-label={`Ver ${c.nombre}`} aria-current={i === actual} onClick={() => ir(i)}
                className={cx('group flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-2 text-left text-[14px] text-verde-botella transition-opacity', i === actual ? 'font-bold' : 'opacity-80 hover:opacity-100')}>
                <span className="block h-[3px] w-full overflow-hidden rounded-full bg-verde-botella/25 group-hover:bg-verde-botella/40">
                  {i === actual && (
                    <span key={actual} className={cx('avance block h-full w-full origin-left rounded-full bg-verde-botella', pausado && 'avance-quieto')}
                      onAnimationEnd={() => mover(1)} />
                  )}
                </span>
                <span className="hidden truncate lg:block">{c.nombre}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

const HOJA = 'M0 0C18 -34 62 -44 118 -12C70 8 26 22 0 0Z'
/** Una rama de cafeto: hojas en pares, desenfocada para que se lea como sombra. */
function Rama({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 520 420" fill="currentColor" className={className}>
      <path d="M500 20C390 90 250 170 40 330" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
      {[[440, 60, 1.25], [350, 116, 1.4], [255, 178, 1.3], [165, 240, 1.1], [90, 294, 0.85]].map(([x, y, e]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${e})`}>
          <path d={HOJA} transform="rotate(95)" />
          <path d={HOJA} transform="rotate(-160)" />
        </g>
      ))}
      <path d={HOJA} transform="translate(44 328) rotate(150)" />
    </svg>
  )
}
