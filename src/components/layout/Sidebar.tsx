import { Link } from 'react-router-dom'
import { HoyTarjetaLateral } from '../../features/registros/components/HoyTarjetaLateral'
import { InstalarButton } from './InstalarButton'
import { NavMenu } from './NavMenu'
import { SalirButton } from './SalirButton'

/** Menú lateral fijo: angosto en pantallas POS (1024–1359) y completo en escritorio. */
export function Sidebar() {
  return (
    <aside aria-label="Menú principal"
      className="sticky top-0 z-[5] hidden h-screen w-[208px] shrink-0 flex-col gap-5 overflow-y-auto bg-oliva text-white px-3 py-5 lg:flex escritorio:w-[248px] escritorio:gap-6 escritorio:px-4 escritorio:py-6">
      <Link to="/" aria-label="Don Manolo, ir a registros" className="flex flex-col items-center gap-2.5 text-center no-underline">
        <img src="/logo.png" alt="Don Manolo" width={112} height={112} className="block h-20 w-20 rounded-full border-[3px] border-dorado-claro escritorio:h-28 escritorio:w-28" />
        <span className="text-[13px] font-bold tracking-[0.08em] text-crema">REGISTRO DE TOSTIÓN</span>
      </Link>
      <NavMenu />
      <HoyTarjetaLateral />
      <InstalarButton />
      <SalirButton />
    </aside>
  )
}
