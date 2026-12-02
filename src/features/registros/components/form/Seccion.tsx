import type { ReactNode } from 'react'
import { cx } from '../../../../lib/cx'

interface Props {
  id: string
  n: number
  titulo: string
  descripcion?: string
  /** A la derecha del título (ej. un estado). */
  extra?: ReactNode
  className?: string
  children: ReactNode
}

/** Bloque numerado del formulario del lote. */
export function Seccion({ id, n, titulo, descripcion, extra, className, children }: Props) {
  return (
    <section id={id} aria-labelledby={`${id}-t`}
      className={cx('scroll-mt-6 rounded-2xl border border-linea bg-white shadow-[0_1px_2px_rgba(18,38,32,0.04)]', className)}>
      <header className="flex items-start justify-between gap-3 border-b border-linea px-4 py-3.5 sm:px-6">
        <div className="flex items-start gap-3">
          <span aria-hidden className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-verde-menta text-sm font-bold text-verde-botella">{n}</span>
          <div className="flex flex-col">
            <h2 id={`${id}-t`} className="m-0 text-lg font-bold leading-7">{titulo}</h2>
            {descripcion && <p className="m-0 text-sm text-pizarra-suave">{descripcion}</p>}
          </div>
        </div>
        {extra}
      </header>
      <div className="flex flex-col gap-5 px-4 py-5 sm:px-6">{children}</div>
    </section>
  )
}
