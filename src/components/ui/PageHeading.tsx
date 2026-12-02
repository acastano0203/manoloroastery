import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { buttonClass } from './buttonClass'
import { Icon } from './Icon'

interface Props {
  title: ReactNode
  /** Botón «volver» (texto completo, p. ej. «Volver a Registros»). Solo en escritorio: en celular está en la barra superior. */
  back?: { to: string; label: string }
  subtitle?: ReactNode
  action?: ReactNode
  /** En celular el título ya está en la barra superior. */
  hideTitleOnMobile?: boolean
}

export function PageHeading({ title, back, subtitle, action, hideTitleOnMobile = true }: Props) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-col items-start gap-1">
        {back && (
          <Link to={back.to} className={buttonClass('secondary', 'sm', 'mb-2 hidden gap-1.5 pl-2.5 pr-4 shadow-sm md:inline-flex')}>
            <Icon name="atras" size={20} />
            {back.label}
          </Link>
        )}
        <h1 className={hideTitleOnMobile ? 'm-0 hidden text-3xl font-bold md:block' : 'm-0 text-[28px] font-bold'}>
          {title}
        </h1>
        {subtitle && <div className="text-[15px] text-pizarra-suave">{subtitle}</div>}
      </div>
      {action}
    </div>
  )
}
