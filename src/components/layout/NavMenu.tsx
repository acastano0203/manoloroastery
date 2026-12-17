import { Fragment } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { cx } from '../../lib/cx'
import { usePermisos } from '../../features/admin/hooks/usePermisos'
import { Icon, type IconName } from '../ui/Icon'

type Permisos = ReturnType<typeof usePermisos>

interface Item {
  to: string
  label: string
  icon: IconName
  activo: (path: string) => boolean
  ve: (u: Permisos) => boolean
  /** Submenú: cada uno con su permiso. */
  hijos?: Array<{ to: string; label: string; ve: (u: Permisos) => boolean }>
}

const ITEMS: Item[] = [
  { to: '/', label: 'Registros', icon: 'lista', activo: (p) => p === '/' || p === '/nuevo' || p.startsWith('/registros/'), ve: (u) => u.veLotes },
  { to: '/pedidos', label: 'Pedidos', icon: 'pedido', activo: (p) => p.startsWith('/pedidos'), ve: (u) => u.puede('pedidos') },
  { to: '/caja-menor', label: 'Caja menor', icon: 'dinero', activo: (p) => p.startsWith('/caja-menor'), ve: (u) => u.puede('caja') },
  { to: '/reportes', label: 'Reportes', icon: 'grafica', activo: (p) => p.startsWith('/reportes'), ve: (u) => u.puede('reportes') || u.puede('caja'),
    hijos: [
      { to: '/reportes/tostion', label: 'Centro de tostión', ve: (u) => u.puede('reportes') },
      { to: '/reportes/caja-menor', label: 'Caja menor', ve: (u) => u.puede('caja') },
    ] },
  { to: '/configuracion', label: 'Configuración', icon: 'config', activo: (p) => p.startsWith('/configuracion'), ve: (u) => u.puede('configuracion') },
  { to: '/administracion', label: 'Administración', icon: 'escudo', activo: (p) => p.startsWith('/administracion'), ve: (u) => u.puede('administracion') },
]

export function NavMenu({ onNavegar }: { onNavegar?: () => void }) {
  const { pathname } = useLocation()
  const permisos = usePermisos()
  return (
    <nav className="flex flex-col gap-1">
      {ITEMS.filter((it) => it.ve(permisos)).map((it) => {
        const on = it.activo(pathname)
        return (
          <Fragment key={it.to}>
          <Link
            to={it.to}
            onClick={onNavegar}
            aria-current={on && !it.hijos ? 'page' : undefined}
            className={cx(
              'flex h-[52px] w-full items-center gap-3 rounded-[10px] px-3.5 text-base no-underline',
              on ? 'bg-esmeralda/10 font-bold text-esmeralda-oscuro shadow-[inset_0_0_0_1px_var(--color-esmeralda)] [&_svg]:text-esmeralda' : 'font-medium text-pizarra hover:bg-rocio-claro',
            )}
          >
            <Icon name={it.icon} />
            {it.label}
          </Link>
          {it.hijos && (
            <ul aria-label={it.label} className="m-0 ml-6 flex list-none flex-col gap-0.5 border-l-2 border-linea p-0 pl-3">
              {it.hijos.filter((h) => h.ve(permisos)).map((h) => (
                <li key={h.to}>
                  <Link to={h.to} onClick={onNavegar} aria-current={pathname === h.to ? 'page' : undefined}
                    className={cx('flex min-h-11 items-center rounded-lg px-3 text-[15px] no-underline',
                      pathname === h.to ? 'bg-esmeralda/10 font-bold text-esmeralda-oscuro' : 'font-medium text-pizarra hover:bg-rocio-claro')}>
                    {h.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          </Fragment>
        )
      })}
    </nav>
  )
}
